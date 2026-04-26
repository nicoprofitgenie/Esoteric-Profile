import app from "./app";
import { logger } from "./lib/logger";
import { startFoundationDigestScheduler } from "./lib/foundation/digestScheduler";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  // Boot the operator-email digest scheduler. Silent no-op when
  // OPERATOR_DIGEST_EMAILS is unset, so this is safe in every environment
  // and never makes a paid Resend call without explicit opt-in.
  startFoundationDigestScheduler();
});
