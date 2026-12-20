# Fog Mode — Multi-Language Glossary (`docs/i18n-glossary.md`)

> **Status:** Draft for native-speaker review before translating any UI strings.
> **Scope:** Core terminology for all 8 target Indian languages (`hi`, `kn`, `ta`, `te`, `ml`, `mr`, `bn`, `gu`). Optional stretch languages (`pa`, `or`) are noted at the end.
> **Register:** Polite, neutral, public-transport UI style matching everyday Indian Railways / IRCTC terminology. Avoid overly formal, archaic, or heavily Sanskritized words when a familiar term exists.

---

## 1. Risk State Semantics (Strict Requirement)

These meanings **must** be preserved verbatim in every language:

| Key | English | Required Semantic Meaning |
| :--- | :--- | :--- |
| `SAFE` | Safe | Reachable even under the worst-case uncertainty bound. |
| `AT_RISK` | At Risk | **Might miss, not certain.** Do NOT soften to "safe" or intensify to "missed". |
| `MISSED` | Missed | **Already not possible** even under the best-case bound. |

---

## 2. Language Switcher Labels (Native Script)

| Code | Script | Switcher Label | Notes |
| :--- | :--- | :--- | :--- |
| `en` | Latin | English | Source of truth & fallback |
| `hi` | Devanagari | हिन्दी | First review wave |
| `kn` | Kannada | ಕನ್ನಡ | First review wave |
| `ta` | Tamil | தமிழ் | Second wave |
| `te` | Telugu | తెలుగు | Second wave |
| `ml` | Malayalam | മലയാളം | Second wave |
| `mr` | Devanagari | मराठी | Second wave |
| `bn` | Bengali | বাংলা | Second wave |
| `gu` | Gujarati | ગુજરાતી | Second wave |

---

## 3. Core Terms — Wave 1 (`hi`, `kn`) & Wave 2 (`ta`, `te`, `ml`, `mr`, `bn`, `gu`)

### 3.1 Core Railway & Risk Terms (Part A: `en`, `hi`, `kn`, `ta`, `te`)

| Term | English | Hindi (`hi`) | Kannada (`kn`) | Tamil (`ta`) | Telugu (`te`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **connection** | connection | कनेक्शन (कनेक्टिंग ट्रेन) | ಕನೆಕ್ಷನ್ (ಸಂಪರ್ಕ ರೈಲು) | இணைப்பு ரயில் (கனெக்ஷன்) | కనెక్షన్ (అనుసంధాన రైలు) |
| **transfer** | transfer | बदलना / ट्रांसफ़र | ಬದಲಾವಣೆ / ಟ್ರಾನ್ಸ್‌ಫರ್ | மாறுதல் / டிரான்ஸ்ஃபர் | మార్పు / ట్రాన్స్‌ఫర్ |
| **platform** | platform | प्लेटफ़ॉर्म | ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ | பிளாட்ஃபார்ம் (நடைமேடை) | ప్లాట్‌ఫారమ్ |
| **delay** | delay | देरी | ವಿಳಂಬ | தாமதம் | ఆలస్యం |
| **slack / margin** | slack | अतिरिक्त समय | ಹೆಚ್ಚುವರಿ ಸಮಯ | கூடுதல் நேரம் | అదనపు సమయం |
| **buffer** | buffer | बफ़र समय | ಬಫರ್ ಸಮಯ | பஃபர் நேரம் | బఫర్ సమయం |
| **backup service** | backup service | अगली उपलब्ध ट्रेन | ಮುಂದಿನ ಲಭ್ಯವಿರುವ ರೈಲು | அடுத்த கிடைக்கும் ரயில் | తదుపరి అందుబాటులో ఉన్న రైలు |
| **stale data** | stale data | पुराना डेटा | ಹಳೆಯ ಡೇಟಾ | பழைய தரவு | పాత డేటా |
| **uncertainty** | uncertainty | अनिश्चितता | ಅನಿಶ್ಚಿತತೆ | நிச்சயமற்ற தன்மை | అనిశ్చితి |
| **telemetry / feed** | telemetry / feed | ट्रैकिंग अपडेट (फ़ीड) | ಟ್ರ್ಯಾಕಿಂಗ್ ಅಪ್‌ಡೇಟ್ (ಫೀಡ್) | கண்காணிப்பு புதுப்பிப்பு (ஃபீட்) | ట్రాకింగ్ అప్‌డేట్ (ఫీడ్) |
| **Safe** | Safe | सुरक्षित | ಸುರಕ್ಷಿತ | பாதுகாப்பானது | సురక్షితం |
| **At Risk** | At Risk | जोखिम में (छूट सकती है) | ಅಪಾಯದಲ್ಲಿದೆ (ತಪ್ಪಬಹುದು) | ஆபத்தில் (தவறலாம்) | ప్రమాదంలో ఉంది (తప్పవచ్చు) |
| **Missed** | Missed | छूट गई | ತಪ್ಪಿದೆ | தவறிவிட்டது | తప్పిపోయింది |
| **alert** | alert | अलर्ट | ಅಲರ್ಟ್ | எச்சரிக்கை | అలర్ట్ |
| **simulation** | simulation | सिमुलेशन | ಸಿಮ್ಯುಲೇಶನ್ | சிமுலேஷன் (மாதிரி) | సిమ్యులేషన్ |
| **demo data** | demo data | डेमो / सिमुलेटेड डेटा | ಡೆಮೊ / ಸಿಮ್ಯುಲೇಟೆಡ್ ಡೇಟಾ | டெமோ / சிமுலேட் செய்த தரவு | డెమో / సిమ్యులేటెడ్ డేటా |

> **Short badge note for `AT_RISK`:** In compact badges/chips where space is tight, use the concise headword:
> - `hi`: **जोखिम में** (body copy clarifies *छूट सकती है*)
> - `kn`: **ಅಪಾಯದಲ್ಲಿದೆ** (body copy clarifies *ತಪ್ಪಬಹುದು*)
> - `ta`: **ஆபத்தில்** (body copy clarifies *தவறலாம்*)
> - `te`: **ప్రమాదంలో** (body copy clarifies *తప్పవచ్చు*)

### 3.2 Core Railway & Risk Terms (Part B: `ml`, `mr`, `bn`, `gu`)

| Term | Malayalam (`ml`) | Marathi (`mr`) | Bengali (`bn`) | Gujarati (`gu`) |
| :--- | :--- | :--- | :--- | :--- |
| **connection** | കണക്ഷൻ (കണക്റ്റിംഗ് ട്രെയിൻ) | कनेक्शन (जोडगाडी) | কানেকশন (সংযোগকারী ট্রেন) | કનેક્શન (જોડાણ ટ્રેન) |
| **transfer** | മാറ്റം / ട്രാൻസ്ഫർ | बदल / ट्रान्सफर | পরিবর্তন / ট্রান্সফার | ફેરબદલ / ટ્રાન્સફર |
| **platform** | പ്ലാറ്റ്‌ഫോം | प्लॅटफॉर्म | প্ল্যাটফর্ম | પ્લેટફોર્મ |
| **delay** | വൈകൽ / താമസം | विलंब / उशीर | বিলম্ব / দেরি | વિલંબ / મોડું |
| **slack / margin** | അധിക സമയം | अतिरिक्त वेळ | অতিরিক্ত সময় | વધારાનો સમય |
| **buffer** | ബഫർ സമയം | बफर वेळ | বাফার সময় | બફર સમય |
| **backup service** | അടുത്ത ലഭ്യമായ ട്രെയിൻ | पुढील उपलब्ध गाडी | পরবর্তী উপলব্ধ ট্রেন | આગામી ઉપલબ્ધ ટ્રેન |
| **stale data** | പഴയ ഡേറ്റ | जुना डेटा | পুরোনো ডেটা | જૂનો ડેટા |
| **uncertainty** | അനിശ്ചിതത്വം | अनिश्चितता | অনিশ্চয়তা | અનિશ્ચિતતા |
| **telemetry / feed** | ട്രാക്കിംഗ് അപ്‌ഡേറ്റ് (ഫീഡ്) | ट्रॅकिंग अपडेट (फीड) | ট্র্যাকিং আপডেট (ফিড) | ટ્રેકિંગ અપડેટ (ફીડ) |
| **Safe** | സുരക്ഷിതം | सुरक्षित | নিরাপদ | સુરક્ષિત |
| **At Risk** | അപകടസാധ്യതയിൽ (നഷ്ടപ്പെടാം) | धोक्यात (चुकू शकते) | ঝুঁকিপূর্ণ (মিস হতে পারে) | જોખમમાં (ચૂકી શકે છે) |
| **Missed** | നഷ്ടപ്പെട്ടു | चुकली | মিস হয়েছে | ચૂકી ગયા |
| **alert** | അലർട്ട് | अलर्ट | অ্যালার্ট | એલર્ટ |
| **simulation** | സിമുലേഷൻ | सिम्युलेशन | সিমুলেশন | સિમ્યુલેશન |
| **demo data** | ഡെമോ / സിമുലേറ്റഡ് ഡേറ്റ | डेमो / सिम्युलेटेड डेटा | ডেমো / সিমুলেটেড ডেটা | ડેમો / સિમ્યુલેટેડ ડેટા |

> **Short badge note for `AT_RISK`:**
> - `ml`: **അപകടസാധ്യത** (clarify *നഷ്ടപ്പെടാം* in copy) — *flag for native review: confirm whether `സാധ്യത` vs `അപകടസാധ്യത` vs `നഷ്ടപ്പെടാൻ സാധ്യത` sounds more natural for a train connection.*
> - `mr`: **धोक्यात** (clarify *चुकू शकते* in copy)
> - `bn`: **ঝুঁকিপূর্ণ** (clarify *মিস হতে পারে* in copy)
> - `gu`: **જોખમમાં** (clarify *ચૂકી શકે છે* in copy)

---

## 4. Supporting UI Terms

| Term | `en` | `hi` | `kn` | `ta` | `te` | `ml` | `mr` | `bn` | `gu` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **fresh data** | Fresh | ताज़ा | ತಾಜಾ | புதிய | తాజా | പുതിയ | ताजे | নতুন | તાજો |
| **scheduled** | Scheduled | निर्धारित | ನಿಗದಿತ | நிர்ணயிக்கப்பட்ட | షెడ్యూల్డ్ | നിശ്ചിത | नियोजित | নির্ধারিত | નિર્ધારિત |
| **departure** | Departure | प्रस्थान | ನಿರ್ಗಮನ | புறப்பாடு | బయలుదేరే సమయం | പുറപ്പെടൽ | प्रस्थान | প্রস্থান | પ્રસ્થાન |
| **arrival** | Arrival | आगमन | ಆಗಮನ | வருகை | చేరుకునే సమయం | എത്തിച്ചേരൽ | आगमन | আগমন | આગમન |
| **same platform** | Same platform | एक ही प्लेटफ़ॉर्म | ಅದೇ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ | ஒரே பிளாட்ஃபார்ம் | అదే ప్లాట్‌ఫారమ్ | അതേ പ്ലാറ്റ്‌ഫോം | एकच प्लॅटफॉर्म | একই প্ল্যাটফর্ম | એક જ પ્લેટફોર્મ |
| **different platforms** | Different platforms | अलग प्लेटफ़ॉर्म | ಬೇರೆ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್‌ಗಳು | வேறு பிளாட்ஃபார்ம்கள் | వేరు ప్లాట్‌ఫారమ్‌లు | വ്യത്യസ്ത പ്ലാറ്റ്‌ഫോമുകൾ | वेगवेगळे प्लॅटफॉर्म | ভিন্ন প্ল্যাটফর্ম | અલગ પ્લેટફોર્મ |
| **unknown platform** | Unknown platform | अज्ञात प्लेटफ़ॉर्म | ತಿಳಿಯದ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ | தெரியாத பிளாட்ஃபார்ம் | తెలియని ప్లాట్‌ఫారమ్ | അജ്ഞാത പ്ലാറ്റ്‌ഫോം | अज्ञात प्लॅटफॉर्म | অজানা প্ল্যাটফর্ম | અજાણ્યું પ્લેટફોર્મ |
| **tentative** | Tentative | संभावित | ತಾತ್ಕಾಲಿಕ / ಸಂಭಾವ್ಯ | தற்காலிகமானது | తాత్కాలికం | താൽക്കാലികം | तात्पुरता | সম্ভাব্য | સંભવિત |
| **recovery** | Recovery | फिर सुरक्षित | ಮತ್ತೆ ಸುರಕ್ಷಿತ | மீண்டும் பாதுகாப்பு | తిరిగి సురక్షితం | വീണ്ടും സുരക്ഷിതം | पुन्हा सुरक्षित | পুনরায় নিরাপদ | ફરી સુરક્ષિત |
| **duplicate suppressed** | Duplicate suppressed | डुप्लिकेट अलर्ट रोका गया | ನಕಲಿ ಅಲರ್ಟ್ ತಡೆಯಲಾಗಿದೆ | நகல் எச்சரிக்கை தடுக்கப்பட்டது | నకిలీ అలర్ట్ నివారించబడింది | ആവർത്തിച്ചുള്ള അലർട്ട് തടഞ്ഞു | डुप्लिकेट अलर्ट थांबवला | ডুপ্লিকেট অ্যালার্ট আটকানো হয়েছে | ડુપ્લિકેટ એલર્ટ રોકાયું |
| **origin** | Origin | प्रस्थान स्टेशन | ಆರಂಭಿಕ ನಿಲ್ದಾಣ | புறப்படும் நிலையம் | ప్రారంభ స్టేషన్ | പുറപ്പെടുന്ന സ്റ്റേഷൻ | सुरू होणारे स्थानक | প্রারম্ভিক স্টেশন | પ્રસ્થાન સ્ટેશન |
| **destination** | Destination | गंतव्य | ಗಮ್ಯಸ್ಥಾನ | சேருமிடம் | గమ్యస్థానం | ലക്ഷ്യസ്ഥാനം | गंतव्य | গন্তব্য | ગંતવ્ય |
| **transfer hub** | Transfer hub | जंक्शन / ट्रांसफ़र स्टेशन | ಟ್ರಾನ್ಸ್‌ಫರ್ ನಿಲ್ದಾಣ | மாறும் நிலையம் | ట్రాన్స్‌ఫర్ స్టేషన్ | ട്രാൻസ്ഫർ സ്റ്റേഷൻ | बदल स्थानक | ট্রান্সফার স্টেশন | ટ્રાન્સફર સ્ટેશન |
| **offline** | Offline | ऑफ़लाइन | ಆಫ್‌ಲೈನ್ | ஆஃப்லைன் | ఆఫ్‌లైన్ | ഓഫ്‌ലൈൻ | ऑफलाइन | অফলাইন | ઓફલાઇન |

---

## 5. Do-Not-Translate & Station Name Policy

### Strictly Untranslated
- Brand & event: `Fog Mode`, `WeMakeDevs`, `AWS Winter Hacks`
- Service IDs: `FM-101`, `FM-103`, `FM-105`, `FM-107`, `FM-165`, `FM-199`, `FM-204`–`FM-218`, `FM-268`, `FM-272`, `FM-274`, `FM-276`, `FM-299`
- Platform numbers (`1`–`5`), route paths, env var names, CSS tokens, hex colors, HTTP codes, idempotency keys
- Raw enum/tag code strings: `DEMO_SIMULATED`, `LIVE`, `SAFE`, `AT_RISK`, `MISSED`, `TRIP_NOT_FOUND`, `CONCURRENT_MODIFICATION`
  - **Rule:** Whenever `DEMO_SIMULATED` appears, its human-readable explanation (*Demo / simulated data*) **must** also be shown in the active language.

### Station Names (Lookup vs Transliteration)

| Fixture Name | Real or Fictional | `hi` | `kn` | `ta` | `te` | `ml` | `mr` | `bn` | `gu` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `Bengaluru City` | Real | बेंगलुरु सिटी | ಬೆಂಗಳೂರು ಸಿಟಿ | பெங்களூரு சிட்டி | బెంగళూరు సిటీ | ബെംഗളൂരു സിറ്റി | बेंगळुरू सिटी | বেঙ্গালুরু সিটি | બેંગલુરુ સિટી |
| `Mysuru Junction` | Real | मैसूरु जंक्शन | ಮೈಸೂರು ಜಂಕ್ಷನ್ | மைசூரு சந்திப்பு | మైసూరు జంక్షన్ | മൈസൂരു ജംഗ്ഷൻ | म्हैसूर जंक्शन | মাইসুরু জংশন | મૈસુરુ જંક્શન |
| `Mangaluru Central` | Real | मंगलुरु सेंट्रल | ಮಂಗಳೂರು ಸೆಂಟ್ರಲ್ | மங்களூரு சென்ட்ரல் | మంగళూరు సెంట్రల్ | മംഗളൂരു സെൻട്രൽ | मंगळुरू सेंट्रल | ম্যাঙ্গালুরু সেন্ট্রাল | મેંગલુરુ સેન્ટ્રલ |
| `Harbor Central` | Fictional (transliterate) | हार्बर सेंट्रल | ಹಾರ್ಬರ್ ಸೆಂಟ್ರಲ್ | ஹார்பர் சென்ட்ரல் | హార్బర్ సెంట్రల్ | ഹാർബർ സെൻട്രൽ | हार्बर सेंट्रल | হারবার সেন্ট্রাল | હાર્બર સેન્ટ્રલ |
| `Frostwick Junction` | Fictional (transliterate) | फ़्रॉस्टविक जंक्शन | ಫ್ರಾಸ್ಟ್‌ವಿಕ್ ಜಂಕ್ಷನ್ | ஃப்ராஸ்ட்விக் ஜங்ஷன் | ఫ్రాస్ట్‌విక్ జంక్షన్ | ഫ്രോസ്റ്റ്‌വിക്ക് ജംഗ്ഷൻ | फ्रॉस्टविक जंक्शन | ফ্রস্টউইক জংশন | ફ્રોસ્ટવિક જંક્શન |
| `Northpine Terminal` | Fictional (transliterate) | नॉर्थपाइन टर्मिनल | ನಾರ್ತ್‌ಪೈನ್ ಟರ್ಮಿನಲ್ | நார்த்பைன் டெர்மினல் | నార్త్‌పైన్ టెర్మినల్ | നോർത്ത്‌പൈൻ ടെർമിനൽ | नॉर्थपाइन टर्मिनल | নর্থপাইন টার্মিনাল | નોર્થપાઇન ટર્મિનલ |
| `Snowcap Ridge` | Fictional (transliterate) | स्नोकैप रिज | ಸ್ನೋಕ್ಯಾಪ್ ರಿಡ್ಜ್ | ஸ்னோகேப் ரிட்ஜ் | స్నోక్యాప్ రిడ్జ్ | സ്നോക്യാപ് റിഡ്ജ് | स्नोकॅप रिज | স্নোক্যাপ রিজ | સ્નોકેપ રિજ |

> **Flag for review:** Verify `Mysuru` vs `ಮೈಸೂರು` / `म्हैसूर` / `मैसूरु` and `Mangaluru` vs `ಮಂಗಳೂರು` / `मंगळुरू` local-script spelling preferences with native speakers; custom user-entered station names pass through untranslated.

---

## 6. Pluralization Rules (All 8 Target Languages)

Per CLDR / `Intl.PluralRules`:
- `en`, `hi`, `kn`, `ta`, `te`, `ml`, `mr`, `bn`, `gu` all use **`one`** and **`other`** categories for cardinals in this UI (e.g., `trip_one` / `trip_other`).
- Use `{{count}}` inside each sentence key, with Latin digits (`numberingSystem: "latn"`) enabled by default via a single config flag in `frontend/src/i18n/format.ts` so times, counts, and train numbers match Indian Railways display boards.

---

## 7. Open Review Notes for Native Speakers

Please confirm before UI translation begins:
1. **`hi` — `At Risk`:** `"जोखिम में"` vs `"खतरे में"` vs `"छूटने की आशंका"`. We chose `"जोखिम में"` because `"खतरे में"` sounds like physical safety danger rather than missing a train.
2. **`kn` — `At Risk`:** `"ಅಪಾಯದಲ್ಲಿದೆ"` vs `"ತಪ್ಪುವ ಸಾಧ್ಯತೆ"` / `"ಸಂದಿಗ್ಧ"`. `"ಅಪಾಯದಲ್ಲಿದೆ"` is concise for badges, while `"ತಪ್ಪುವ ಸಾಧ್ಯತೆ"` avoids implying physical danger—native input welcome!
3. **`ml` — `At Risk`:** `"അപകടസാധ്യത"` vs `"നഷ്ടപ്പെടാൻ സാധ്യത"` — same nuance (avoid physical-danger connotation).
4. **`ta` — `platform`:** `"பிளாட்ஃபார்ம்"` (everyday speech/IRCTC English loan) vs `"நடைமேடை"` (formal Tamil Railway announcements). Which should lead in UI labels?
5. **`bn` — `delay` / `alert` / `data`:** Confirm `"দেরি"` vs `"বিলম্ব"` and `"ডেটা"` vs `"তথ্য"`.
6. **Stretch languages (`pa` ਪੰਜਾਬੀ, `or` ଓଡ଼ିଆ):** Deferred until after all 8 required languages pass review.

---

## 8. Plain-Language Style Note (Tier A UX Rewrite)

When writing or updating passenger-facing strings in any language:
- **Avoid engine terms:** Do not expose words like *nominal slack*, *worst-case slack*, *stale telemetry*, *idempotent*, *epoch*, or raw enum tags (`AT_RISK`, `DEMO_SIMULATED`, `ESCALATION_TO_MISSED`) as visible text. Keep raw codes only in developer tooltips (`title`), `data-*` attributes, API payloads, and tests.
- **Prefer everyday railway vocabulary:** Use the words passengers actually see and hear on stations and IRCTC displays (*Time to spare*, *If delays grow*, *Train data is out of date*, *Backup train*, *Repeat alert skipped*).
- **One idea per sentence:** Short, scannable sentences beat dense technical clauses so a stressed passenger can understand the verdict in ~3 seconds.
- **Exact risk semantics:** *At risk* must always mean *might miss, not certain*; *Missed* must always mean *already not possible*. Never soften or exaggerate either state.
- **Always keep demo disclosure visible:** Replace raw `DEMO_SIMULATED` badges with localized *Demo data* / *Demo data, not live railway information.* copy—never hide or remove the disclosure.
