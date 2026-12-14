import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * One site admin (Peter), signed in with a password kept in the POWPOW_ADMIN_PASSWORD App Hosting secret.
 * Only the admin can spend Gemini calls: visitors never trigger them.
 * The cookie holds an HMAC of the password, so changing the secret signs everyone out.
 */
const COOKIE = "pp_admin";

export function adminConfigured() {
  return (process.env.POWPOW_ADMIN_PASSWORD ?? "").length >= 12;
}

function token() {
  return createHmac("sha256", process.env.POWPOW_ADMIN_PASSWORD!).update("powpow-admin-v1").digest("base64url");
}

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function isAdmin() {
  if (!adminConfigured()) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  return !!v && same(v, token());
}

/** Returns false (after a short delay, to slow guessing) when the password is wrong. */
export async function adminSignIn(password: string) {
  if (!adminConfigured() || !same(password, process.env.POWPOW_ADMIN_PASSWORD!)) {
    await new Promise((r) => setTimeout(r, 1500));
    return false;
  }
  (await cookies()).set(COOKIE, token(), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}

export async function adminSignOut() {
  (await cookies()).delete(COOKIE);
}
