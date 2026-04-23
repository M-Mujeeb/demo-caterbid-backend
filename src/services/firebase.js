import admin from 'firebase-admin';  // Import Firebase Admin SDK correctly for ES modules
import { join, dirname } from 'path';  // Import dirname and join from 'path'
import { fileURLToPath } from 'url';  // To convert import.meta.url to a file path
import { readFileSync } from 'fs';

// Get the directory name of the current module (ESM workaround for __dirname)
const __dirname = dirname(fileURLToPath(import.meta.url));

// Build absolute path to JSON file
const serviceAccountPath = join(__dirname, "../config/firebasecredentials.json");

// Read and parse the service account JSON file
const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf8"));

// Initialize Firebase Admin SDK only if not already initialized
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),  // Initialize with the service account credentials
  });
}

export default admin;
