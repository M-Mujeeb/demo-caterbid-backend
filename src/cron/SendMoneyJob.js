
import cron from "node-cron";

import  runTransfers  from "../services/transfer.js";


cron.schedule("0 0 * * *", async () => {
  try {
    await runTransfers();
  } catch (error) {
    console.error("Cron job error:", error);
  }
}, {
  timezone: "America/Los_Angeles" // California time
});

