[CmdletBinding()]
param(
  [string]$ApiBaseUrl = "https://ang1236qo1.execute-api.ap-south-1.amazonaws.com",
  [string]$Region = "ap-south-1",
  [string]$TripsTableName = "fog-mode-dev-trips",
  [string]$AlertsTableName = "fog-mode-dev-alerts",
  [string]$AlertsTripIndexName = "TripAlertsByTripIndex"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ApiBaseUrl = $ApiBaseUrl.TrimEnd("/")
$passedCount = 0
$failedCount = 0
$runUtc = (Get-Date).ToUniversalTime()
$runStamp = $runUtc.ToString("yyyyMMddTHHmmssZ")
$runGuid = [guid]::NewGuid().ToString("N").Substring(0, 6)
$runId = "e2e-$runStamp-$runGuid"
$runScenarioId = "aws-$runId"
$tempFiles = New-Object System.Collections.Generic.List[string]

function Record-Pass {
  param([string]$StepName, [string]$Detail)
  $script:passedCount += 1
  Write-Host "[PASS] $StepName - $Detail" -ForegroundColor Green
}

function Assert-Condition {
  param(
    [bool]$Condition,
    [string]$StepName,
    [string]$FailureMessage
  )
  if (-not $Condition) {
    $script:failedCount += 1
    Write-Host "[FAIL] $StepName - $FailureMessage" -ForegroundColor Red
    throw "Acceptance check failed at '$StepName': $FailureMessage"
  }
}

function Resolve-AwsCliPath {
  $cmd = Get-Command aws -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) {
    return $cmd.Source
  }

  $candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\Amazon\AWSCLIV2\aws.exe"),
    "C:\Program Files\Amazon\AWSCLIV2\aws.exe"
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path $candidate)) {
      return $candidate
    }
  }

  throw "AWS CLI ('aws') was not found on PATH or standard Windows install locations. Configure AWS CLI before running this script."
}

function Invoke-ApiJson {
  param(
    [ValidateSet("GET", "POST")]
    [string]$Method,
    [string]$Path,
    [object]$Body = $null
  )

  $uri = "$ApiBaseUrl$Path"
  $params = @{
    Uri             = $uri
    Method          = $Method
    UseBasicParsing = $true
    TimeoutSec      = 30
  }

  if ($null -ne $Body) {
    $params["ContentType"] = "application/json; charset=utf-8"
    $params["Body"] = ($Body | ConvertTo-Json -Depth 10 -Compress)
  }

  try {
    $response = Invoke-WebRequest @params
    $statusCode = [int]$response.StatusCode
    if ($statusCode -lt 200 -or $statusCode -ge 300) {
      throw "HTTP $Method $uri returned unexpected status ${statusCode}: $($response.Content)"
    }

    $parsed = if ([string]::IsNullOrWhiteSpace($response.Content)) {
      $null
    } else {
      $response.Content | ConvertFrom-Json
    }

    return [pscustomobject]@{
      StatusCode = $statusCode
      Body       = $parsed
      RawBody    = $response.Content
    }
  } catch {
    $errorRecord = $_
    $exception = $errorRecord.Exception
    $statusCode = $null
    $errorBody = $exception.Message

    $responseProp = $exception.PSObject.Properties["Response"]
    if ($null -ne $responseProp -and $null -ne $responseProp.Value) {
      $resp = $responseProp.Value
      $statusProp = $resp.PSObject.Properties["StatusCode"]
      if ($null -ne $statusProp -and $null -ne $statusProp.Value) {
        $statusCode = [int]$statusProp.Value
      }

      if ($resp -is [System.Net.HttpWebResponse]) {
        $stream = $null
        $reader = $null
        try {
          $stream = $resp.GetResponseStream()
          if ($null -ne $stream) {
            $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::UTF8)
            $rawError = $reader.ReadToEnd()
            if (-not [string]::IsNullOrWhiteSpace($rawError)) {
              $errorBody = $rawError
            }
          }
        } catch {
          # Preserve ErrorDetails / outer exception message if stream cannot be read.
        } finally {
          if ($null -ne $reader) { $reader.Dispose() }
          if ($null -ne $stream) { $stream.Dispose() }
        }
      } else {
        $contentProp = $resp.PSObject.Properties["Content"]
        if ($null -ne $contentProp -and $null -ne $contentProp.Value) {
          try {
            $rawError = $contentProp.Value.ReadAsStringAsync().GetAwaiter().GetResult()
            if (-not [string]::IsNullOrWhiteSpace($rawError)) {
              $errorBody = $rawError
            }
          } catch {
            # Preserve ErrorDetails / outer exception message if content cannot be read.
          }
        }
      }
    }

    if (
      ($null -eq $errorBody -or $errorBody -eq $exception.Message) -and
      $null -ne $errorRecord.ErrorDetails -and
      -not [string]::IsNullOrWhiteSpace($errorRecord.ErrorDetails.Message)
    ) {
      $errorBody = $errorRecord.ErrorDetails.Message
    }

    if ($null -ne $statusCode) {
      throw "HTTP $Method $uri failed (status=$statusCode): $errorBody"
    }
    throw "HTTP $Method $uri failed (no HTTP response): $errorBody"
  }
}

function New-TempJsonFile {
  param([string]$JsonContent)
  $filePath = Join-Path $env:TEMP ("fog-mode-e2e-" + [guid]::NewGuid().ToString("N") + ".json")
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($filePath, $JsonContent, $utf8NoBom)
  $script:tempFiles.Add($filePath) | Out-Null
  return $filePath
}

function Assert-DynamoTripRecord {
  param(
    [string]$AwsExe,
    [string]$StepName,
    [string]$TripId,
    [string]$ExpectedScenarioId,
    [string]$ExpectedState,
    [int]$ExpectedEpoch,
    [double]$ExpectedDelayMin
  )

  $tripKeyFile = New-TempJsonFile -JsonContent "{`"tripId`":{`"S`":`"$TripId`"}}"
  $ddbTripRaw = & $AwsExe dynamodb get-item --table-name $TripsTableName --key "file://$tripKeyFile" --region $Region --consistent-read --output json
  if ($LASTEXITCODE -ne 0) {
    throw "aws dynamodb get-item failed with exit code $LASTEXITCODE."
  }

  $ddbTrip = $ddbTripRaw | ConvertFrom-Json
  Assert-Condition -Condition ($null -ne $ddbTrip.PSObject.Properties["Item"] -and $null -ne $ddbTrip.Item) -StepName $StepName -FailureMessage "Trip '$TripId' not found in table '$TripsTableName'."
  Assert-Condition -Condition ($ddbTrip.Item.tripId.S -eq $TripId) -StepName $StepName -FailureMessage "DynamoDB tripId mismatch."
  Assert-Condition -Condition ($ddbTrip.Item.scenarioId.S -eq $ExpectedScenarioId) -StepName $StepName -FailureMessage "DynamoDB scenarioId mismatch."
  Assert-Condition -Condition ($ddbTrip.Item.active.BOOL -eq $true) -StepName $StepName -FailureMessage "Expected active=true in DynamoDB."
  Assert-Condition -Condition ([int]$ddbTrip.Item.stateEpoch.N -eq $ExpectedEpoch) -StepName $StepName -FailureMessage "Expected stateEpoch=$ExpectedEpoch in DynamoDB, got $($ddbTrip.Item.stateEpoch.N)."
  Assert-Condition -Condition ([double]$ddbTrip.Item.currentDelayMin.N -eq $ExpectedDelayMin) -StepName $StepName -FailureMessage "Expected currentDelayMin=$ExpectedDelayMin in DynamoDB, got $($ddbTrip.Item.currentDelayMin.N)."
  Assert-Condition -Condition ($ddbTrip.Item.assessment.M.state.S -eq $ExpectedState) -StepName $StepName -FailureMessage "Expected assessment.state=$ExpectedState in DynamoDB, got $($ddbTrip.Item.assessment.M.state.S)."
  Assert-Condition -Condition ($ddbTrip.Item.assessment.M.dataSource.M.mode.S -eq "DEMO_SIMULATED") -StepName $StepName -FailureMessage "Expected DEMO_SIMULATED mode in DynamoDB trip record."

  Record-Pass -StepName $StepName -Detail "Verified Item tripId=$TripId, active=true, stateEpoch=$ExpectedEpoch, delay=${ExpectedDelayMin}m, state=$ExpectedState, dataSource=DEMO_SIMULATED."
}

function Assert-DynamoAlertRecords {
  param(
    [string]$AwsExe,
    [string]$StepName,
    [string]$TripId,
    [string[]]$ExpectedKeys,
    [string[]]$ExpectedTransitions
  )

  $alertValFile = New-TempJsonFile -JsonContent "{`":tripId`":{`"S`":`"$TripId`"}}"
  $ddbAlertsRaw = & $AwsExe dynamodb query --table-name $AlertsTableName --index-name $AlertsTripIndexName --key-condition-expression "tripId = :tripId" --expression-attribute-values "file://$alertValFile" --region $Region --output json
  if ($LASTEXITCODE -ne 0) {
    throw "aws dynamodb query failed with exit code $LASTEXITCODE."
  }

  $ddbAlerts = $ddbAlertsRaw | ConvertFrom-Json
  $items = @($ddbAlerts.Items)
  $expectedCount = $ExpectedKeys.Count
  Assert-Condition -Condition ([int]$ddbAlerts.Count -eq $expectedCount -and $items.Count -eq $expectedCount) -StepName $StepName -FailureMessage "Expected $expectedCount DynamoDB alert records for '$TripId', found Count=$($ddbAlerts.Count)."

  $storedKeys = @($items | ForEach-Object { $_.idempotencyKey.S })
  $storedTransitions = @($items | ForEach-Object { $_.transitionType.S })

  foreach ($expectedKey in $ExpectedKeys) {
    Assert-Condition -Condition ($storedKeys -contains $expectedKey) -StepName $StepName -FailureMessage "Missing expected idempotencyKey '$expectedKey'."
  }
  foreach ($expectedTransition in $ExpectedTransitions) {
    Assert-Condition -Condition ($storedTransitions -contains $expectedTransition) -StepName $StepName -FailureMessage "Missing expected transitionType '$expectedTransition'."
  }
  foreach ($item in $items) {
    Assert-Condition -Condition ($item.dataSourceMode.S -eq "DEMO_SIMULATED") -StepName "$StepName DEMO_SIMULATED" -FailureMessage "Alert '$($item.idempotencyKey.S)' missing DEMO_SIMULATED tag."
  }

  $statuses = ($items | ForEach-Object { "$($_.transitionType.S)=$($_.notificationStatus.S)" }) -join ", "
  Record-Pass -StepName $StepName -Detail "Verified $expectedCount unique alert records via $AlertsTripIndexName ($statuses), all DEMO_SIMULATED."
}

Write-Host "============================================================"
Write-Host "Fog Mode AWS End-to-End Acceptance Verification (DEMO_SIMULATED)"
Write-Host "API Endpoint : $ApiBaseUrl"
Write-Host "AWS Region   : $Region"
Write-Host "Trips Table  : $TripsTableName"
Write-Host "Alerts Table : $AlertsTableName (GSI: $AlertsTripIndexName)"
Write-Host "Run ID       : $runId"
Write-Host "============================================================"

try {
  $awsExe = Resolve-AwsCliPath

  # Verify AWS CLI session cleanly without accessing or logging credentials.
  $callerRaw = & $awsExe sts get-caller-identity --region $Region --output json
  if ($LASTEXITCODE -ne 0) {
    throw "aws sts get-caller-identity failed with exit code $LASTEXITCODE."
  }
  $caller = $callerRaw | ConvertFrom-Json
  Assert-Condition -Condition ([bool]$caller.Account) -StepName "AWS Identity" -FailureMessage "Caller account missing from sts get-caller-identity."
  Record-Pass -StepName "AWS Identity" -Detail "Authenticated session in account $($caller.Account) ($($caller.Arn))."

  # 1. GET /health
  $healthRes = Invoke-ApiJson -Method GET -Path "/health"
  Assert-Condition -Condition ($healthRes.StatusCode -eq 200) -StepName "GET /health" -FailureMessage "Expected HTTP 200, got $($healthRes.StatusCode)."
  Assert-Condition -Condition ($healthRes.Body.status -eq "ok") -StepName "GET /health" -FailureMessage "Expected status='ok', got '$($healthRes.Body.status)'."
  Assert-Condition -Condition ($healthRes.Body.service -eq "fog-mode-backend") -StepName "GET /health" -FailureMessage "Unexpected service '$($healthRes.Body.service)'."
  Assert-Condition -Condition ($healthRes.Body.dataMode -eq "DEMO_SIMULATED") -StepName "GET /health" -FailureMessage "Expected dataMode='DEMO_SIMULATED', got '$($healthRes.Body.dataMode)'."
  Record-Pass -StepName "GET /health" -Detail "HTTP 200, status=ok, dataMode=DEMO_SIMULATED, timestamp=$($healthRes.Body.timestamp)."

  # 2. GET /scenarios
  $scenariosRes = Invoke-ApiJson -Method GET -Path "/scenarios"
  Assert-Condition -Condition ($scenariosRes.StatusCode -eq 200) -StepName "GET /scenarios" -FailureMessage "Expected HTTP 200, got $($scenariosRes.StatusCode)."
  Assert-Condition -Condition ($scenariosRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "GET /scenarios" -FailureMessage "Expected dataSource.mode='DEMO_SIMULATED'."
  $presets = @($scenariosRes.Body.scenarios)
  $clearMorning = $presets | Where-Object { $_.id -eq "clear-morning" } | Select-Object -First 1
  Assert-Condition -Condition ($null -ne $clearMorning) -StepName "GET /scenarios" -FailureMessage "Baseline preset 'clear-morning' missing from /scenarios."
  Record-Pass -StepName "GET /scenarios" -Detail "Found $($presets.Count) presets including 'clear-morning' (dataSource.mode=DEMO_SIMULATED)."

  # 3. POST /trips (initial SAFE connection based on clear-morning margins, anchored to current UTC so /monitor/run evaluates it cleanly)
  $anchorUtc = (Get-Date).ToUniversalTime()
  $lastUpdateIso = $anchorUtc.AddMinutes(-1).ToString("yyyy-MM-ddTHH:mm:ssZ")
  $leg1ArrivalIso = $anchorUtc.AddMinutes(30).ToString("yyyy-MM-ddTHH:mm:ssZ")
  $leg2DepartureIso = $anchorUtc.AddMinutes(50).ToString("yyyy-MM-ddTHH:mm:ssZ")

  $createPayload = @{
    scenarioId   = $runScenarioId
    lastUpdateAt = $lastUpdateIso
    journey      = @{
      userBufferMin = [int]$clearMorning.journey.userBufferMin
      leg1          = @{
        serviceId         = "FM-E2E-1-$runGuid"
        lineName          = "Kaveri Express (E2E Demo $runGuid)"
        origin            = "Bengaluru City"
        destination       = "Mysuru Junction"
        scheduledTime     = $leg1ArrivalIso
        estimatedDelayMin = 2
        platform          = "2"
      }
      leg2          = @{
        serviceId         = "FM-E2E-2-$runGuid"
        lineName          = "Western Ghats Express (E2E Demo $runGuid)"
        origin            = "Mysuru Junction"
        destination       = "Mangaluru Central"
        scheduledTime     = $leg2DepartureIso
        estimatedDelayMin = 0
        platform          = "2"
      }
    }
  }

  $createRes = Invoke-ApiJson -Method POST -Path "/trips" -Body $createPayload
  Assert-Condition -Condition ($createRes.StatusCode -eq 201) -StepName "POST /trips" -FailureMessage "Expected HTTP 201, got $($createRes.StatusCode)."
  $tripId = $createRes.Body.trip.tripId
  Assert-Condition -Condition (-not [string]::IsNullOrWhiteSpace($tripId)) -StepName "POST /trips" -FailureMessage "Created trip missing tripId."
  Assert-Condition -Condition ($createRes.Body.trip.active -eq $true) -StepName "POST /trips" -FailureMessage "Expected trip.active=true."
  Assert-Condition -Condition ([int]$createRes.Body.trip.stateEpoch -eq 0) -StepName "POST /trips" -FailureMessage "Expected initial stateEpoch=0."
  Assert-Condition -Condition ($createRes.Body.trip.assessment.state -eq "SAFE") -StepName "POST /trips" -FailureMessage "Expected initial state SAFE, got $($createRes.Body.trip.assessment.state)."
  Assert-Condition -Condition ($createRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "POST /trips" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "POST /trips" -Detail "Created unique tripId=$tripId (scenarioId=$runScenarioId), state=SAFE, slack=$($createRes.Body.trip.assessment.margins.slackMin)m, worstCaseSlack=$($createRes.Body.trip.assessment.margins.worstCaseSlackMin)m, dataSource=DEMO_SIMULATED."

  # 4. GET /trips/{tripId}
  $getInitialRes = Invoke-ApiJson -Method GET -Path "/trips/$tripId"
  Assert-Condition -Condition ($getInitialRes.StatusCode -eq 200) -StepName "GET /trips/:tripId (initial)" -FailureMessage "Expected HTTP 200, got $($getInitialRes.StatusCode)."
  Assert-Condition -Condition ($getInitialRes.Body.trip.tripId -eq $tripId) -StepName "GET /trips/:tripId (initial)" -FailureMessage "Returned tripId mismatch."
  Assert-Condition -Condition ($getInitialRes.Body.trip.assessment.state -eq "SAFE") -StepName "GET /trips/:tripId (initial)" -FailureMessage "Expected SAFE state on retrieval."
  Assert-Condition -Condition (@($getInitialRes.Body.alerts).Count -eq 0) -StepName "GET /trips/:tripId (initial)" -FailureMessage "Expected 0 initial alerts."
  Assert-Condition -Condition ($getInitialRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "GET /trips/:tripId (initial)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "GET /trips/:tripId (initial)" -Detail "Retrieved tripId=$tripId, state=SAFE, alerts=0, dataSource=DEMO_SIMULATED."

  # 5. Simulate delay causing SAFE -> AT_RISK
  # +20m scheduled gap - 7m transfer = +13m at delay=0; delayMin=12 => slack=+1m, uncertainty=2m => worstCase=-1m (AT_RISK)
  $simAtRiskRes = Invoke-ApiJson -Method POST -Path "/trips/$tripId/simulate" -Body @{ delayMin = 12; feedAgeMin = 1 }
  Assert-Condition -Condition ($simAtRiskRes.StatusCode -eq 200) -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected HTTP 200, got $($simAtRiskRes.StatusCode)."
  Assert-Condition -Condition ($simAtRiskRes.Body.trip.assessment.state -eq "AT_RISK") -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected AT_RISK, got $($simAtRiskRes.Body.trip.assessment.state)."
  Assert-Condition -Condition ([int]$simAtRiskRes.Body.trip.stateEpoch -eq 1) -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected stateEpoch=1, got $($simAtRiskRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition ($null -ne $simAtRiskRes.Body.alertEmitted) -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected alertEmitted for SAFE -> AT_RISK transition."
  Assert-Condition -Condition ($simAtRiskRes.Body.alertEmitted.previousState -eq "SAFE" -and $simAtRiskRes.Body.alertEmitted.currentState -eq "AT_RISK") -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected SAFE -> AT_RISK alert states."
  Assert-Condition -Condition ($simAtRiskRes.Body.alertEmitted.transitionType -eq "ESCALATION_TO_AT_RISK") -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Unexpected transitionType '$($simAtRiskRes.Body.alertEmitted.transitionType)'."
  Assert-Condition -Condition ($simAtRiskRes.Body.alertEmitted.dataSourceMode -eq "DEMO_SIMULATED") -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Alert missing DEMO_SIMULATED mode."
  Assert-Condition -Condition ($simAtRiskRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "POST /trips/:tripId/simulate (AT_RISK)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  $alert1Key = $simAtRiskRes.Body.alertEmitted.idempotencyKey
  Record-Pass -StepName "Simulate SAFE -> AT_RISK" -Detail "state=AT_RISK, stateEpoch=1, slack=$($simAtRiskRes.Body.trip.assessment.margins.slackMin)m, worstCaseSlack=$($simAtRiskRes.Body.trip.assessment.margins.worstCaseSlackMin)m, alertKey=$alert1Key, notificationStatus=$($simAtRiskRes.Body.alertEmitted.notificationStatus)."

  # 6. Simulate larger delay causing AT_RISK -> MISSED
  # delayMin=25 => slack=-12m, uncertainty=2m => bestCase=-10m (MISSED)
  $simMissedRes = Invoke-ApiJson -Method POST -Path "/trips/$tripId/simulate" -Body @{ delayMin = 25; feedAgeMin = 1 }
  Assert-Condition -Condition ($simMissedRes.StatusCode -eq 200) -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected HTTP 200, got $($simMissedRes.StatusCode)."
  Assert-Condition -Condition ($simMissedRes.Body.trip.assessment.state -eq "MISSED") -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected MISSED, got $($simMissedRes.Body.trip.assessment.state)."
  Assert-Condition -Condition ([int]$simMissedRes.Body.trip.stateEpoch -eq 2) -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected stateEpoch=2, got $($simMissedRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition ($null -ne $simMissedRes.Body.alertEmitted) -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected alertEmitted for AT_RISK -> MISSED transition."
  Assert-Condition -Condition ($simMissedRes.Body.alertEmitted.previousState -eq "AT_RISK" -and $simMissedRes.Body.alertEmitted.currentState -eq "MISSED") -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected AT_RISK -> MISSED alert states."
  Assert-Condition -Condition ($simMissedRes.Body.alertEmitted.transitionType -eq "ESCALATION_TO_MISSED") -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Unexpected transitionType '$($simMissedRes.Body.alertEmitted.transitionType)'."
  Assert-Condition -Condition ($simMissedRes.Body.alertEmitted.dataSourceMode -eq "DEMO_SIMULATED") -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Alert missing DEMO_SIMULATED mode."
  Assert-Condition -Condition ($simMissedRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "POST /trips/:tripId/simulate (MISSED)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  $alert2Key = $simMissedRes.Body.alertEmitted.idempotencyKey
  Record-Pass -StepName "Simulate AT_RISK -> MISSED" -Detail "state=MISSED, stateEpoch=2, slack=$($simMissedRes.Body.trip.assessment.margins.slackMin)m, bestCaseSlack=$($simMissedRes.Body.trip.assessment.margins.bestCaseSlackMin)m, alertKey=$alert2Key, notificationStatus=$($simMissedRes.Body.alertEmitted.notificationStatus)."

  # 7. Duplicate alert suppression on identical repeated escalation simulation
  $simRepeatMissedRes = Invoke-ApiJson -Method POST -Path "/trips/$tripId/simulate" -Body @{ delayMin = 25; feedAgeMin = 1 }
  Assert-Condition -Condition ($simRepeatMissedRes.StatusCode -eq 200) -StepName "Repeat Simulate Suppression (MISSED)" -FailureMessage "Expected HTTP 200, got $($simRepeatMissedRes.StatusCode)."
  Assert-Condition -Condition ($simRepeatMissedRes.Body.trip.assessment.state -eq "MISSED") -StepName "Repeat Simulate Suppression (MISSED)" -FailureMessage "Expected MISSED state after repeat simulate."
  Assert-Condition -Condition ([int]$simRepeatMissedRes.Body.trip.stateEpoch -eq 2) -StepName "Repeat Simulate Suppression (MISSED)" -FailureMessage "stateEpoch should remain 2, got $($simRepeatMissedRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition ($null -eq $simRepeatMissedRes.Body.alertEmitted) -StepName "Repeat Simulate Suppression (MISSED)" -FailureMessage "Repeated identical state must not emit a new alert."
  Assert-Condition -Condition ($simRepeatMissedRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "Repeat Simulate Suppression (MISSED)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "Repeat Simulate Suppression (MISSED)" -Detail "Identical delayMin=25 simulation emitted alertEmitted=null and preserved stateEpoch=2."

  # 8. GET /trips/{tripId} after escalation
  $getAfterMissedRes = Invoke-ApiJson -Method GET -Path "/trips/$tripId"
  Assert-Condition -Condition ($getAfterMissedRes.StatusCode -eq 200) -StepName "GET /trips/:tripId (post-MISSED)" -FailureMessage "Expected HTTP 200, got $($getAfterMissedRes.StatusCode)."
  Assert-Condition -Condition ($getAfterMissedRes.Body.trip.assessment.state -eq "MISSED") -StepName "GET /trips/:tripId (post-MISSED)" -FailureMessage "Expected MISSED."
  Assert-Condition -Condition (@($getAfterMissedRes.Body.alerts).Count -eq 2) -StepName "GET /trips/:tripId (post-MISSED)" -FailureMessage "Expected 2 alerts, got $(@($getAfterMissedRes.Body.alerts).Count)."
  Assert-Condition -Condition ($getAfterMissedRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "GET /trips/:tripId (post-MISSED)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "GET /trips/:tripId (post-MISSED)" -Detail "Verified state=MISSED, stateEpoch=2, and 2 alerts via API."

  # 9. POST /monitor/run twice (explicitly distinguish global monitor counts from target trip verification)
  $monitorRun1 = Invoke-ApiJson -Method POST -Path "/monitor/run"
  Assert-Condition -Condition ($monitorRun1.StatusCode -eq 200) -StepName "POST /monitor/run (run 1)" -FailureMessage "Expected HTTP 200, got $($monitorRun1.StatusCode)."
  Assert-Condition -Condition ([int]$monitorRun1.Body.evaluatedCount -ge 1) -StepName "POST /monitor/run (run 1)" -FailureMessage "Expected global evaluatedCount >= 1 (includes active target trip), got $($monitorRun1.Body.evaluatedCount)."
  Assert-Condition -Condition ($monitorRun1.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "POST /monitor/run (run 1)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."

  $monitorRun2 = Invoke-ApiJson -Method POST -Path "/monitor/run"
  Assert-Condition -Condition ($monitorRun2.StatusCode -eq 200) -StepName "POST /monitor/run (run 2)" -FailureMessage "Expected HTTP 200, got $($monitorRun2.StatusCode)."
  Assert-Condition -Condition ([int]$monitorRun2.Body.evaluatedCount -ge 1) -StepName "POST /monitor/run (run 2)" -FailureMessage "Expected global evaluatedCount >= 1 on repeat monitor run, got $($monitorRun2.Body.evaluatedCount)."
  Assert-Condition -Condition ($monitorRun2.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "POST /monitor/run (run 2)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."

  $getPostMonitorRes = Invoke-ApiJson -Method GET -Path "/trips/$tripId"
  Assert-Condition -Condition ($getPostMonitorRes.Body.trip.active -eq $true) -StepName "Post-Monitor Target Trip ($tripId)" -FailureMessage "Expected target trip active=true after monitor runs."
  Assert-Condition -Condition ($getPostMonitorRes.Body.trip.assessment.state -eq "MISSED") -StepName "Post-Monitor Target Trip ($tripId)" -FailureMessage "Expected target trip state=MISSED after monitor runs, got $($getPostMonitorRes.Body.trip.assessment.state)."
  Assert-Condition -Condition ([int]$getPostMonitorRes.Body.trip.stateEpoch -eq 2) -StepName "Post-Monitor Target Trip ($tripId)" -FailureMessage "Expected target trip stateEpoch=2 after monitor runs, got $($getPostMonitorRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition (@($getPostMonitorRes.Body.alerts).Count -eq 2) -StepName "Post-Monitor Target Trip ($tripId)" -FailureMessage "Expected exactly 2 alerts for target trip after monitor runs, got $(@($getPostMonitorRes.Body.alerts).Count)."
  Record-Pass -StepName "POST /monitor/run x2 & Target Trip Check" -Detail "Global monitor evaluatedCount=$($monitorRun1.Body.evaluatedCount)/$($monitorRun2.Body.evaluatedCount) across active trips (transitions=$($monitorRun1.Body.transitionsDetected)/$($monitorRun2.Body.transitionsDetected)); target tripId=$tripId remained active=true, state=MISSED, stateEpoch=2, alerts=2."

  # 10. DynamoDB persistence check before recovery (MISSED, stateEpoch=2, 2 alerts)
  Assert-DynamoTripRecord -AwsExe $awsExe -StepName "DynamoDB Trips (pre-recovery MISSED)" -TripId $tripId -ExpectedScenarioId $runScenarioId -ExpectedState "MISSED" -ExpectedEpoch 2 -ExpectedDelayMin 25
  Assert-DynamoAlertRecords -AwsExe $awsExe -StepName "DynamoDB Alerts (pre-recovery)" -TripId $tripId -ExpectedKeys @($alert1Key, $alert2Key) -ExpectedTransitions @("ESCALATION_TO_AT_RISK", "ESCALATION_TO_MISSED")

  # 11. Simulate recovery causing MISSED -> SAFE
  # delayMin=2, feedAgeMin=1 => slack=+11m, uncertainty=2m => worstCase=+9m (>0) => SAFE
  $simRecoveryRes = Invoke-ApiJson -Method POST -Path "/trips/$tripId/simulate" -Body @{ delayMin = 2; feedAgeMin = 1 }
  Assert-Condition -Condition ($simRecoveryRes.StatusCode -eq 200) -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected HTTP 200, got $($simRecoveryRes.StatusCode)."
  Assert-Condition -Condition ($simRecoveryRes.Body.trip.assessment.state -eq "SAFE") -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected SAFE after recovery delayMin=2, got $($simRecoveryRes.Body.trip.assessment.state)."
  Assert-Condition -Condition ([int]$simRecoveryRes.Body.trip.stateEpoch -eq 3) -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected stateEpoch=3 after MISSED -> SAFE transition, got $($simRecoveryRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition ($null -ne $simRecoveryRes.Body.alertEmitted) -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected RECOVERY_TO_SAFE alertEmitted on MISSED -> SAFE transition."
  Assert-Condition -Condition ($simRecoveryRes.Body.alertEmitted.previousState -eq "MISSED" -and $simRecoveryRes.Body.alertEmitted.currentState -eq "SAFE") -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected MISSED -> SAFE alert states."
  Assert-Condition -Condition ($simRecoveryRes.Body.alertEmitted.transitionType -eq "RECOVERY_TO_SAFE") -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected transitionType='RECOVERY_TO_SAFE', got '$($simRecoveryRes.Body.alertEmitted.transitionType)'."
  Assert-Condition -Condition ($simRecoveryRes.Body.alertEmitted.dataSourceMode -eq "DEMO_SIMULATED") -StepName "Simulate MISSED -> SAFE" -FailureMessage "Recovery alert missing DEMO_SIMULATED mode."
  Assert-Condition -Condition ($simRecoveryRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "Simulate MISSED -> SAFE" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  $alert3Key = $simRecoveryRes.Body.alertEmitted.idempotencyKey
  Record-Pass -StepName "Simulate MISSED -> SAFE" -Detail "state=SAFE, stateEpoch=3, slack=$($simRecoveryRes.Body.trip.assessment.margins.slackMin)m, worstCaseSlack=$($simRecoveryRes.Body.trip.assessment.margins.worstCaseSlackMin)m, alertKey=$alert3Key, notificationStatus=$($simRecoveryRes.Body.alertEmitted.notificationStatus)."

  # 12. Duplicate alert suppression on identical repeated recovery simulation
  $simRepeatRecoveryRes = Invoke-ApiJson -Method POST -Path "/trips/$tripId/simulate" -Body @{ delayMin = 2; feedAgeMin = 1 }
  Assert-Condition -Condition ($simRepeatRecoveryRes.StatusCode -eq 200) -StepName "Repeat Simulate Suppression (SAFE)" -FailureMessage "Expected HTTP 200, got $($simRepeatRecoveryRes.StatusCode)."
  Assert-Condition -Condition ($simRepeatRecoveryRes.Body.trip.assessment.state -eq "SAFE") -StepName "Repeat Simulate Suppression (SAFE)" -FailureMessage "Expected SAFE state after repeat recovery simulation."
  Assert-Condition -Condition ([int]$simRepeatRecoveryRes.Body.trip.stateEpoch -eq 3) -StepName "Repeat Simulate Suppression (SAFE)" -FailureMessage "stateEpoch should remain 3, got $($simRepeatRecoveryRes.Body.trip.stateEpoch)."
  Assert-Condition -Condition ($null -eq $simRepeatRecoveryRes.Body.alertEmitted) -StepName "Repeat Simulate Suppression (SAFE)" -FailureMessage "Repeated identical recovery simulation must not emit a duplicate alert."
  Assert-Condition -Condition ($simRepeatRecoveryRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "Repeat Simulate Suppression (SAFE)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "Repeat Simulate Suppression (SAFE)" -Detail "Identical delayMin=2 recovery simulation emitted alertEmitted=null and preserved stateEpoch=3."

  # 13. GET /trips/{tripId} after recovery
  $getAfterRecoveryRes = Invoke-ApiJson -Method GET -Path "/trips/$tripId"
  Assert-Condition -Condition ($getAfterRecoveryRes.StatusCode -eq 200) -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected HTTP 200, got $($getAfterRecoveryRes.StatusCode)."
  Assert-Condition -Condition ($getAfterRecoveryRes.Body.trip.active -eq $true) -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected active=true after recovery."
  Assert-Condition -Condition ($getAfterRecoveryRes.Body.trip.assessment.state -eq "SAFE") -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected SAFE after recovery."
  Assert-Condition -Condition ([int]$getAfterRecoveryRes.Body.trip.stateEpoch -eq 3) -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected stateEpoch=3 after recovery."
  Assert-Condition -Condition (@($getAfterRecoveryRes.Body.alerts).Count -eq 3) -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected 3 alerts after recovery, got $(@($getAfterRecoveryRes.Body.alerts).Count)."
  Assert-Condition -Condition ($getAfterRecoveryRes.Body.dataSource.mode -eq "DEMO_SIMULATED") -StepName "GET /trips/:tripId (post-recovery)" -FailureMessage "Expected dataSource.mode=DEMO_SIMULATED."
  Record-Pass -StepName "GET /trips/:tripId (post-recovery)" -Detail "Verified state=SAFE, stateEpoch=3, and 3 alerts (including RECOVERY_TO_SAFE) via API."

  # 14. Recheck DynamoDB persistence and alert counts post-recovery
  Assert-DynamoTripRecord -AwsExe $awsExe -StepName "DynamoDB Trips (post-recovery SAFE)" -TripId $tripId -ExpectedScenarioId $runScenarioId -ExpectedState "SAFE" -ExpectedEpoch 3 -ExpectedDelayMin 2
  Assert-DynamoAlertRecords -AwsExe $awsExe -StepName "DynamoDB Alerts (post-recovery)" -TripId $tripId -ExpectedKeys @($alert1Key, $alert2Key, $alert3Key) -ExpectedTransitions @("ESCALATION_TO_AT_RISK", "ESCALATION_TO_MISSED", "RECOVERY_TO_SAFE")

  Write-Host "============================================================"
  Write-Host "SUMMARY: $passedCount checks PASSED, $failedCount checks FAILED (tripId=$tripId, runId=$runId)" -ForegroundColor Green
  Write-Host "Note: Test trip and alert records were preserved in DynamoDB (no AWS resources modified or deleted)."
  exit 0
}
finally {
  foreach ($f in $tempFiles) {
    Remove-Item -Path $f -ErrorAction SilentlyContinue
  }
}
