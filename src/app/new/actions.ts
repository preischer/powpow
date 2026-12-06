"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createTrip, PassType } from "@/lib/trips";
import { RESORT_BY_ID } from "@/lib/resorts";
import { signInAs } from "@/lib/session";

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  creatorName: z.string().trim().min(1).max(60),
  homeCity: z.string().trim().max(80).default(""),
  pass: z.enum(["ikon", "epic", "mountain_collective", "indy", "none"]).default("none"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal("")).optional(),
});

export async function createTripAction(fd: FormData) {
  const parsed = schema.parse(Object.fromEntries(fd));
  const resortIds = fd.getAll("resorts").map(String).filter((r) => RESORT_BY_ID[r]);
  const { trip, member } = await createTrip({ ...parsed, pass: parsed.pass as PassType, resortIds });
  await signInAs(trip.id, member.id);
  redirect(`/t/${trip.inviteCode}`);
}
