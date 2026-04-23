import fs from "fs";
import path from "path";

const logDir = path.join(process.cwd(), "logs");
const logFile = path.join(logDir, "cronjob-transfers.log");

// Ensure logs directory exists
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

function formatDate(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Start a cronjob log block (called once per run)
 */
export function startCronjobLog() {
  const entry = `
==============================
${formatDate()}
`;
  fs.appendFileSync(logFile, entry);
}

/**
 * Log each queue item result
 */
export function logQueueItem({
  queueItem,
  successMessage,
  error,
}) {
  const entry = `
------------------------------
QUEUE ITEM:
${JSON.stringify(queueItem, null, 2)}

STATUS: ${error ? "FAILED" : "SUCCESS"}
${error ? `ERROR:\n${JSON.stringify(error, null, 2)}` : `MESSAGE: ${successMessage}`}
`;
  fs.appendFileSync(logFile, entry);
}

/**
 * End cronjob log block (called once after all items)
 */
export function endCronjobLog() {
  const entry = `
------------------------------
==============================

`;
  fs.appendFileSync(logFile, entry);
}
