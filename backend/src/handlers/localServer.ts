import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHttpHandler, type HttpRouterOptions } from "./httpRouter.js";

export interface LocalServerInstance {
  readonly server: http.Server;
  readonly port: number;
  readonly baseUrl: string;
  readonly close: () => Promise<void>;
}

export async function startLocalServer(
  options: HttpRouterOptions & { readonly port?: number; readonly host?: string } = {}
): Promise<LocalServerInstance> {
  const port = options.port ?? Number(process.env.PORT ?? 3001);
  const host = options.host ?? process.env.HOST ?? "127.0.0.1";
  const { handleRequest } = createHttpHandler(options);

  const server = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === "object" && address !== null ? address.port : port;
  const baseUrl = `http://${host}:${actualPort}`;

  return {
    server,
    port: actualPort,
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      })
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  startLocalServer()
    .then(({ baseUrl }) => {
      console.log(`Fog Mode local backend listening at ${baseUrl} (mode: DEMO_SIMULATED)`);
    })
    .catch((error: unknown) => {
      console.error("Failed to start Fog Mode local backend:", error);
      process.exitCode = 1;
    });
}
