import { session } from "@/api/session";
import { installTransport } from "@/api/transport";
import { seed } from "./fixtures";
import { handle } from "./http";
import { DEMO_TOKENS, registerAccountRoutes } from "./routes/account";
import { registerDocumentRoutes } from "./routes/documents";
import { registerJobRoutes } from "./routes/jobs";
import { registerPipelineRoutes } from "./routes/pipelines";

const LATENCY_MS = 90;

export function startDemo() {
  registerAccountRoutes();
  registerDocumentRoutes();
  registerPipelineRoutes();
  registerJobRoutes();
  seed();
  installTransport(async (path, init) => {
    await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
    return handle(path, init);
  });
  if (!session.read()) session.write(DEMO_TOKENS);
}
