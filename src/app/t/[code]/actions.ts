"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as T from "@/lib/trips";
import { RESORT_BY_ID } from "@/lib/resorts";
import { parseMoney } from "@/lib/money";
import { currentMember, signInAs, signOut } from "@/lib/session";
import { fmtRange } from "@/lib/format";
import { bedsFromSummary, fetchLinkPreview, LinkPreview } from "@/lib/linkPreview";

const NO_PREVIEW: LinkPreview = { title: null, summary: null, imageUrl: null };

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const date = (fd: FormData, k: string) => {
  const v = str(fd, k, 32);
  return /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v) ? v : null;
};
const url = (fd: FormData, k: string) => {
  const v = str(fd, k, 1000);
  return /^https?:\/\//i.test(v) ? v : v ? `https://${v}` : "";
};

async function ctx(fd: FormData) {
  const code = str(fd, "code", 64);
  const trip = await T.getTripByCode(code);
  if (!trip) throw new Error("Trip not found");
  const me = await currentMember(trip.id);
  if (!me) throw new Error("Join the trip first");
  return { code, trip, me, done: () => revalidatePath(`/t/${code}`) };
}

// ---------- joining ----------
export async function joinAsAction(fd: FormData) {
  const code = str(fd, "code", 64);
  const trip = await T.getTripByCode(code);
  if (!trip) throw new Error("Trip not found");
  const memberId = str(fd, "memberId", 32);
  const name = str(fd, "name", 60);
  let id = memberId;
  if (!id) {
    if (!name) return;
    id = (await T.addMember(trip.id, name, str(fd, "homeCity", 80))).id;
  } else if (!(await T.getMember(trip.id, id))) {
    return;
  }
  await signInAs(trip.id, id);
  redirect(`/t/${code}`);
}

export async function switchUserAction(fd: FormData) {
  const code = str(fd, "code", 64);
  const trip = await T.getTripByCode(code);
  if (trip) await signOut(trip.id);
  redirect(`/t/${code}`);
}

// ---------- trip ----------
export async function updateTripAction(fd: FormData) {
  const c = await ctx(fd);
  await T.updateTrip(c.trip.id, { name: str(fd, "name", 120) || c.trip.name, startDate: date(fd, "startDate"), endDate: date(fd, "endDate"), notes: str(fd, "notes", 4000) });
  c.done();
}

export async function setResortsAction(fd: FormData) {
  const c = await ctx(fd);
  await T.setTripResorts(c.trip.id, fd.getAll("resorts").map(String).filter((r) => RESORT_BY_ID[r]));
  c.done();
}

export async function goNoGoAction(fd: FormData) {
  const c = await ctx(fd);
  const resort = RESORT_BY_ID[str(fd, "resortId", 64)];
  if (!resort) return;
  const when = c.trip.startDate ? ` ${fmtRange(c.trip.startDate, c.trip.endDate)}` : "";
  await T.createPoll(c.trip.id, {
    kind: "go",
    question: `Go for ${resort.name}${when}?`,
    createdBy: c.me.id,
    options: [{ label: "I'm in", resortId: resort.id }, { label: "Maybe" }, { label: "Out" }],
  });
  redirect(`/t/${c.code}?tab=polls`);
}

// ---------- polls ----------
export async function createPollAction(fd: FormData) {
  const c = await ctx(fd);
  const kind = (["dates", "destination", "lodging", "go", "other"].includes(str(fd, "kind")) ? str(fd, "kind") : "other") as T.PollKind;
  const question = str(fd, "question", 200) || ({ dates: "Which dates work?", destination: "Where should we go?", lodging: "Which place should we book?", go: "Are you in?", other: "Poll" } as const)[kind];
  let options: T.NewOption[] = [];
  if (kind === "destination") {
    options = fd.getAll("resorts").map(String).filter((r) => RESORT_BY_ID[r]).map((r) => ({ label: RESORT_BY_ID[r].name, resortId: r }));
  } else if (kind === "go") {
    options = [{ label: "I'm in" }, { label: "Maybe" }, { label: "Out" }];
  } else if (kind === "dates") {
    for (let i = 0; i < 6; i++) {
      const a = date(fd, `start${i}`);
      const b = date(fd, `end${i}`);
      if (a) options.push({ label: fmtRange(a, b), startDate: a, endDate: b });
    }
  }
  for (const line of str(fd, "options", 4000).split("\n").map((l) => l.trim()).filter(Boolean)) {
    options.push({ label: line.slice(0, 200) });
  }
  await T.createPoll(c.trip.id, { kind, question, createdBy: c.me.id, options });
  c.done();
}

export async function addOptionAction(fd: FormData) {
  const c = await ctx(fd);
  const resortId = opt(fd, "resortId");
  const startDate = date(fd, "startDate");
  const endDate = date(fd, "endDate");
  const link = url(fd, "url");
  const preview = link ? await fetchLinkPreview(link) : NO_PREVIEW;
  const label = str(fd, "label", 200) || preview.title || (resortId && RESORT_BY_ID[resortId]?.name) || (startDate ? fmtRange(startDate, endDate) : "") || (link ? new URL(link).hostname : "");
  if (!label) return;
  await T.addPollOption(c.trip.id, str(fd, "pollId", 32), {
    label,
    resortId: resortId && RESORT_BY_ID[resortId] ? resortId : null,
    startDate,
    endDate,
    priceCents: parseMoney(str(fd, "price", 20)),
    beds: str(fd, "beds", 200) || bedsFromSummary(preview.summary),
    url: link,
    notes: str(fd, "notes", 1000),
    imageUrl: preview.imageUrl,
    linkTitle: preview.title,
    linkSummary: preview.summary,
  });
  c.done();
}

export async function removeOptionAction(fd: FormData) {
  const c = await ctx(fd);
  await T.removePollOption(c.trip.id, str(fd, "optionId", 32));
  c.done();
}

export async function voteAction(fd: FormData) {
  const c = await ctx(fd);
  await T.toggleVote(c.trip.id, str(fd, "optionId", 32), c.me.id);
  c.done();
}

export async function closePollAction(fd: FormData) {
  const c = await ctx(fd);
  await T.setPollClosed(c.trip.id, str(fd, "pollId", 32), str(fd, "closed") === "1");
  c.done();
}

export async function deletePollAction(fd: FormData) {
  const c = await ctx(fd);
  await T.deletePoll(c.trip.id, str(fd, "pollId", 32));
  c.done();
}

// ---------- bookings ----------
export async function saveBookingAction(fd: FormData) {
  const c = await ctx(fd);
  const kind = (T.BOOKING_KINDS.some((k) => k.value === str(fd, "kind")) ? str(fd, "kind") : "other") as T.BookingKind;
  const status = (["hold", "confirmed", "cancelled"].includes(str(fd, "status")) ? str(fd, "status") : "hold") as T.BookingStatus;
  const bookedBy = opt(fd, "bookedBy");
  const id = opt(fd, "id");
  const link = url(fd, "url");
  const existing = id ? (await T.loadTrip(c.code))?.bookings.find((b) => b.id === id) : undefined;
  // Only re-fetch the preview when the link changed.
  const preview: LinkPreview =
    existing && existing.url === link ? { title: existing.linkTitle, summary: existing.linkSummary, imageUrl: existing.imageUrl } : link ? await fetchLinkPreview(link) : NO_PREVIEW;
  await T.upsertBooking(c.trip.id, id, {
    kind,
    title: str(fd, "title", 200) || preview.title || (link ? new URL(link).hostname : "Untitled booking"),
    url: link,
    imageUrl: preview.imageUrl,
    linkTitle: preview.title,
    linkSummary: preview.summary,
    costCents: parseMoney(str(fd, "cost", 20)),
    bookedBy: bookedBy && !!(await T.getMember(c.trip.id, bookedBy)) ? bookedBy : null,
    status,
    refundable: fd.get("refundable") === "on",
    cancelBy: date(fd, "cancelBy"),
    checkIn: date(fd, "checkIn"),
    checkOut: date(fd, "checkOut"),
    confirmation: str(fd, "confirmation", 200),
    notes: str(fd, "notes", 2000),
  });
  c.done();
}

/** Turn a lodging poll option into a refundable hold on the Bookings tab. */
export async function optionToHoldAction(fd: FormData) {
  const c = await ctx(fd);
  const bundle = (await T.loadTrip(c.code))!;
  const o = bundle.polls.flatMap((p) => p.options).find((x) => x.id === str(fd, "optionId", 32));
  if (!o) return;
  await T.upsertBooking(c.trip.id, null, {
    kind: "lodging",
    title: o.label,
    url: o.url,
    costCents: o.priceCents,
    bookedBy: c.me.id,
    status: "hold",
    refundable: true,
    cancelBy: null,
    checkIn: o.startDate ?? c.trip.startDate,
    checkOut: o.endDate ?? c.trip.endDate,
    confirmation: "",
    notes: [o.beds, o.notes].filter(Boolean).join(" · "),
    imageUrl: o.imageUrl,
    linkTitle: o.linkTitle,
    linkSummary: o.linkSummary,
  });
  redirect(`/t/${c.code}?tab=bookings`);
}

export async function bookingStatusAction(fd: FormData) {
  const c = await ctx(fd);
  const s = str(fd, "status");
  if (["hold", "confirmed", "cancelled"].includes(s)) await T.setBookingStatus(c.trip.id, str(fd, "id", 32), s as T.BookingStatus);
  c.done();
}

export async function deleteBookingAction(fd: FormData) {
  const c = await ctx(fd);
  await T.deleteBooking(c.trip.id, str(fd, "id", 32));
  c.done();
}

/** Put a booking someone paid for on the shared ledger, split across everyone. */
export async function bookingToExpenseAction(fd: FormData) {
  const c = await ctx(fd);
  const bundle = (await T.loadTrip(c.code))!;
  const b = bundle.bookings.find((x) => x.id === str(fd, "id", 32));
  if (!b || !b.costCents || !b.bookedBy) return;
  if (bundle.expenses.some((e) => e.bookingId === b.id)) return;
  await T.addExpense(c.trip.id, { description: b.title, amountCents: b.costCents, paidBy: b.bookedBy, sharedBy: bundle.members.map((m) => m.id), bookingId: b.id });
  redirect(`/t/${c.code}?tab=money`);
}

// ---------- people, travel, gear ----------
export async function updateMemberAction(fd: FormData) {
  const c = await ctx(fd);
  const id = str(fd, "memberId", 32);
  const patch: Partial<T.Member> = {};
  if (fd.has("name")) patch.name = str(fd, "name", 60) || undefined;
  if (fd.has("homeCity")) patch.homeCity = str(fd, "homeCity", 80);
  if (fd.has("pass") && T.PASS_TYPES.some((p) => p.value === str(fd, "pass"))) patch.pass = str(fd, "pass") as T.PassType;
  if (fd.has("skis") && T.SKI_PLANS.some((p) => p.value === str(fd, "skis"))) patch.skis = str(fd, "skis") as T.SkiPlan;
  if (fd.has("gearNotes")) patch.gearNotes = str(fd, "gearNotes", 500);
  if (fd.has("arriveAt")) patch.arriveAt = date(fd, "arriveAt");
  if (fd.has("departAt")) patch.departAt = date(fd, "departAt");
  if (fd.has("arrivalAirport")) patch.arrivalAirport = str(fd, "arrivalAirport", 80).toUpperCase();
  if (fd.has("travelNotes")) patch.travelNotes = str(fd, "travelNotes", 500);
  await T.updateMember(c.trip.id, id, patch);
  c.done();
}

export async function addMemberAction(fd: FormData) {
  const c = await ctx(fd);
  const name = str(fd, "name", 60);
  if (name) await T.addMember(c.trip.id, name, str(fd, "homeCity", 80));
  c.done();
}

export async function removeMemberAction(fd: FormData) {
  const c = await ctx(fd);
  const id = str(fd, "memberId", 32);
  if (id === c.me.id) return;
  const bundle = (await T.loadTrip(c.code))!;
  // Keep the ledger honest: don't drop people who paid for or share expenses.
  if (bundle.expenses.some((e) => e.paidBy === id || e.sharedBy.includes(id)) || bundle.payments.some((p) => p.fromId === id || p.toId === id)) return;
  await T.removeMember(c.trip.id, id);
  c.done();
}

export async function createRideAction(fd: FormData) {
  const c = await ctx(fd);
  const from = str(fd, "fromPlace", 120);
  if (!from) return;
  const driverId = opt(fd, "driverId");
  await T.createRide(c.trip.id, {
    driverId: driverId && !!(await T.getMember(c.trip.id, driverId)) ? driverId : null,
    fromPlace: from,
    toPlace: str(fd, "toPlace", 120),
    departAt: date(fd, "departAt"),
    seats: Math.max(0, Math.min(12, Number(str(fd, "seats", 3)) || 3)),
    notes: str(fd, "notes", 500),
  });
  c.done();
}

export async function toggleRiderAction(fd: FormData) {
  const c = await ctx(fd);
  await T.toggleRider(c.trip.id, str(fd, "rideId", 32), str(fd, "memberId", 32) || c.me.id);
  c.done();
}

export async function deleteRideAction(fd: FormData) {
  const c = await ctx(fd);
  await T.deleteRide(c.trip.id, str(fd, "rideId", 32));
  c.done();
}

// ---------- money ----------
export async function addExpenseAction(fd: FormData) {
  const c = await ctx(fd);
  const amount = parseMoney(str(fd, "amount", 20));
  const bundle = (await T.loadTrip(c.code))!;
  const ids = new Set(bundle.members.map((m) => m.id));
  const paidBy = str(fd, "paidBy", 32);
  const sharedBy = fd.getAll("sharedBy").map(String).filter((m) => ids.has(m));
  if (!amount || !ids.has(paidBy) || !sharedBy.length) return;
  await T.addExpense(c.trip.id, { description: str(fd, "description", 200) || "Expense", amountCents: amount, paidBy, sharedBy });
  c.done();
}

export async function deleteExpenseAction(fd: FormData) {
  const c = await ctx(fd);
  await T.deleteExpense(c.trip.id, str(fd, "id", 32));
  c.done();
}

export async function recordPaymentAction(fd: FormData) {
  const c = await ctx(fd);
  const amount = parseMoney(str(fd, "amount", 20));
  const bundle = (await T.loadTrip(c.code))!;
  const ids = new Set(bundle.members.map((m) => m.id));
  const from = str(fd, "fromId", 32);
  const to = str(fd, "toId", 32);
  if (!amount || !ids.has(from) || !ids.has(to) || from === to) return;
  await T.addPayment(c.trip.id, { fromId: from, toId: to, amountCents: amount });
  c.done();
}

export async function deletePaymentAction(fd: FormData) {
  const c = await ctx(fd);
  await T.deletePayment(c.trip.id, str(fd, "id", 32));
  c.done();
}
