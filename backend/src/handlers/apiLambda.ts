import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { createRuntimeContainer } from "./container.js";
import { createHttpDispatcher, type DispatchHttpInput, type DispatchHttpOutput } from "./httpRouter.js";

let cachedDispatch: ((input: DispatchHttpInput) => Promise<DispatchHttpOutput>) | undefined;

function getDispatcher(): (input: DispatchHttpInput) => Promise<DispatchHttpOutput> {
  if (!cachedDispatch) {
    const container = createRuntimeContainer();
    const { dispatch } = createHttpDispatcher({
      container,
      corsOrigin:
        process.env.CORS_ALLOW_ORIGINS ?? process.env.CORS_ALLOW_ORIGIN ?? "*"
    });
    cachedDispatch = dispatch;
  }
  return cachedDispatch;
}

export function createApiGatewayHandler(
  customDispatch?: (input: DispatchHttpInput) => Promise<DispatchHttpOutput>
) {
  return async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
    const method = (event.requestContext?.http?.method ?? "GET").toUpperCase();
    const path = event.rawPath ?? "/";
    const origin = event.headers?.origin ?? event.headers?.Origin;
    const rawBody = event.isBase64Encoded && event.body
      ? Buffer.from(event.body, "base64").toString("utf-8")
      : event.body;

    const dispatch = customDispatch ?? getDispatcher();
    const result = await dispatch({
      method,
      path,
      origin,
      rawBody
    });

    return {
      statusCode: result.statusCode,
      headers: { ...result.headers },
      body: result.body
    };
  };
}

export const handler = createApiGatewayHandler();
