import { cookies } from "next/headers";
import { getMember, Member } from "./trips";

const cookieName = (tripId: string) => `pp_${tripId}`;

export async function currentMember(tripId: string): Promise<Member | null> {
  const id = (await cookies()).get(cookieName(tripId))?.value;
  if (!id) return null;
  return getMember(tripId, id);
}

export async function signInAs(tripId: string, memberId: string) {
  (await cookies()).set(cookieName(tripId), memberId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function signOut(tripId: string) {
  (await cookies()).delete(cookieName(tripId));
}
