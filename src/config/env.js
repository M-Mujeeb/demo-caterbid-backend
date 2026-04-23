import dotenv from "dotenv";
import { fileURLToPath } from "url";
import path from "path";

// __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// this file is src/config/index.js → go up two levels to project root
const projectRoot = path.resolve(__dirname, "..", "..");


console.log(projectRoot)
// decide which env file to load
const MODE = (process.env.NODE_ENV || "prod").trim();
console.log(MODE)
const envPath = path.join(projectRoot, MODE === "dev" ? ".env.dev" : ".env");

console.log(envPath)
// load env
dotenv.config({ path: envPath });




// const envFile = process.env.NODE_ENV === "dev" ? ".env.dev" : ".env";
// console.log(envFile)
// dotenv.config({ path: envFile });
// console.log(process.env.NODE_ENV)

export const config = {
  port: process.env.PORT ?? 501,
  mongoUri: process.env.MONGO_URI,
  dbName: process.env.DB_NAME,
  timezone: process.env.TZ,
  clientUrl: process.env.CLIENT_URL,
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
  },
platformFee: parseFloat(process.env.PLATFORM_FEE ?? 6.5),
  stripePercent : parseFloat(process.env.STRIPE_FEE_PERCENTAGE ?? 2.9),
  stripeFixed  : parseInt(process.env.STRIPE_FEE_FIXED ?? 0.30),
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN ?? "30d",
  },
  connect: {
    returnUrl: process.env.CONNECT_RETURN_URL ?? process.env.CLIENT_URL,
    refreshUrl: process.env.CONNECT_REFRESH_URL ?? process.env.CLIENT_URL,
  },
  mobile: {
    returnDeepLink: process.env.MOBILE_RETURN_DEEPLINK || "caterbid://onboarding/success",
  },
};
