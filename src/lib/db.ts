import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { Firestore, getFirestore } from "firebase-admin/firestore";

/**
 * Firestore via the Admin SDK, used only on the server (pages and server actions).
 * - On Firebase App Hosting, credentials and the project ID come from the runtime automatically.
 * - Locally and in tests, set FIRESTORE_EMULATOR_HOST (npm run dev:emulator / npm test do this).
 * Browsers never talk to Firestore directly, so firestore.rules denies all client access.
 */
let db: Firestore | null = null;

export function getDb(): Firestore {
  if (db) return db;
  const app =
    getApps()[0] ??
    initializeApp(
      process.env.FIRESTORE_EMULATOR_HOST
        ? { projectId: process.env.GCLOUD_PROJECT || "demo-powpow" }
        : { credential: applicationDefault(), projectId: process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT },
    );
  db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}
