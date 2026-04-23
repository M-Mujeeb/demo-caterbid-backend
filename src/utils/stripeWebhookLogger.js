import fs from "fs";
import path from "path";

const logDir = path.join(process.cwd(), "logs");
const logFile = path.join(logDir, "stripe-webhook-errors.log");

// Ensure logs directory exists
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

export function logStripeWebhookError(data) {
  const timestamp = new Date().toISOString();

  const logEntry = `
================================================================
${timestamp}
${JSON.stringify(data, null, 2)}

-----------------------------------------
`;

  fs.appendFile(logFile, logEntry, (err) => {
    if (err) {
      console.error("Failed to write Stripe webhook log:", err);
    }
  });
}
