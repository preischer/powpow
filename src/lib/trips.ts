import { FieldValue, Transaction } from "firebase-admin/firestore";
import { getDb } from "./db";
import { newId, newInviteCode } from "./ids";

export type PassType = "ikon" | "epic" | "mountain_collective" | "indy" | "none";
export type SkiPlan = "bringing" | "renting" | "undecided";
export type PollKind = "dates" | "destination" | "lodging" | "go" | "other";
export type BookingKind = "lodging" | "flight" | "car" | "tickets" | "guide" | "other";
export type BookingStatus = "hold" | "confirmed" | "cancelled";

export const PASS_TYPES: { value: PassType; label: string }[] = [
  { value: "ikon", label: "Ikon" },
  { value: "epic", label: "Epic" },
  { value: "mountain_collective", label: "Mountain Collective" },
  { value: "indy", label: "Indy" },
  { value: "none", label: "No pass" },
];
export const SKI_PLANS: { value: SkiPlan; label: string }[] = [
  { value: "bringing", label: "Bringing skis" },
  { value: "renting", label: "Renting" },
  { value: "undecided", label: "Undecided" },
];
export const BOOKING_KINDS: { value: BookingKind; label: string }[] = [
  { value: "lodging", label: "Lodging" },
  { value: "flight", label: "Flight" },
  { value: "car", label: "Rental car" },
  { value: "tickets", label: "Lift tickets" },
  { value: "guide", label: "Guide / lessons" },
  { value: "other", label: "Other" },
];

export interface Trip {
  id: string;
  inviteCode: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  notes: string;
  createdAt: string;
  resortIds: string[];
}
export interface Member {
  id: string;
  tripId: string;
  name: string;
  homeCity: string;
  pass: PassType;
  skis: SkiPlan;
  gearNotes: string;
  arriveAt: string | null;
  departAt: string | null;
  arrivalAirport: string;
  travelNotes: string;
}
export interface PollOption {
  id: string;
  label: string;
  resortId: string | null;
  startDate: string | null;
  endDate: string | null;
  priceCents: number | null;
  beds: string;
  url: string;
  notes: string;
  imageUrl: string | null;
  linkTitle: string | null;
  linkSummary: string | null;
  voterIds: string[];
}
export interface Poll {
  id: string;
  kind: PollKind;
  question: string;
  closed: boolean;
  createdBy: string | null;
  createdAt: string;
  options: PollOption[];
}
export interface Booking {
  id: string;
  kind: BookingKind;
  title: string;
  url: string;
  costCents: number | null;
  bookedBy: string | null;
  status: BookingStatus;
  refundable: boolean;
  cancelBy: string | null;
  checkIn: string | null;
  checkOut: string | null;
  confirmation: string;
  notes: string;
  imageUrl: string | null;
  linkTitle: string | null;
  linkSummary: string | null;
}
export interface Ride {
  id: string;
  driverId: string | null;
  fromPlace: string;
  toPlace: string;
  departAt: string | null;
  seats: number;
  notes: string;
  riderIds: string[];
}
export interface Expense {
  id: string;
  description: string;
  amountCents: number;
  paidBy: string;
  bookingId: string | null;
  createdAt: string;
  sharedBy: string[];
}
export interface Payment {
  id: string;
  fromId: string;
  toId: string;
  amountCents: number;
  createdAt: string;
}
export interface TripBundle {
  trip: Trip;
  members: Member[];
  polls: Poll[];
  bookings: Booking[];
  rides: Ride[];
  expenses: Expense[];
  payments: Payment[];
}


// ---------- Firestore layout ----------
// trips/{tripId}                     name, inviteCode, startDate, endDate, notes, resortIds, createdAt
// trips/{tripId}/members/{id}        Member fields
// trips/{tripId}/polls/{id}          kind, question, closed, createdBy, createdAt
// trips/{tripId}/options/{id}        pollId, position, PollOption fields, voterIds[]
// trips/{tripId}/bookings/{id}       Booking fields
// trips/{tripId}/rides/{id}          Ride fields, riderIds[]
// trips/{tripId}/expenses/{id}       Expense fields, sharedBy[]
// trips/{tripId}/payments/{id}       Payment fields

const trips = () => getDb().collection("trips");
const sub = (tripId: string, name: string) => trips().doc(tripId).collection(name);
const now = () => new Date().toISOString();
type Doc = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : String(v));
const nstr = (v: unknown) => (v == null || v === "" ? null : String(v));
const nnum = (v: unknown) => (v == null ? null : Number(v));

function toTrip(id: string, d: Doc): Trip {
  return {
    id,
    inviteCode: str(d.inviteCode),
    name: str(d.name),
    startDate: nstr(d.startDate),
    endDate: nstr(d.endDate),
    notes: str(d.notes),
    createdAt: str(d.createdAt),
    resortIds: Array.isArray(d.resortIds) ? d.resortIds.map(String) : [],
  };
}
function toMember(tripId: string, id: string, d: Doc): Member {
  return {
    id,
    tripId,
    name: str(d.name),
    homeCity: str(d.homeCity),
    pass: (d.pass as PassType) || "none",
    skis: (d.skis as SkiPlan) || "undecided",
    gearNotes: str(d.gearNotes),
    arriveAt: nstr(d.arriveAt),
    departAt: nstr(d.departAt),
    arrivalAirport: str(d.arrivalAirport),
    travelNotes: str(d.travelNotes),
  };
}
function newMemberDoc(name: string, homeCity = "", pass: PassType = "none") {
  return { name, homeCity, pass, skis: "undecided", gearNotes: "", arriveAt: null, departAt: null, arrivalAirport: "", travelNotes: "", createdAt: now() };
}

// ---------- trips ----------
export async function createTrip(input: { name: string; startDate?: string | null; endDate?: string | null; resortIds: string[]; creatorName: string; homeCity?: string; pass?: PassType }): Promise<{ trip: Trip; member: Member }> {
  const id = newId();
  const code = newInviteCode();
  const memberId = newId();
  const batch = getDb().batch();
  batch.set(trips().doc(id), {
    inviteCode: code,
    name: input.name,
    startDate: input.startDate || null,
    endDate: input.endDate || null,
    notes: "",
    resortIds: [...new Set(input.resortIds)],
    createdAt: now(),
  });
  batch.set(sub(id, "members").doc(memberId), newMemberDoc(input.creatorName, input.homeCity ?? "", input.pass ?? "none"));
  await batch.commit();
  return { trip: (await getTripByCode(code))!, member: (await getMember(id, memberId))! };
}

export async function getTripByCode(code: string): Promise<Trip | null> {
  if (!code || code.length > 64) return null;
  const snap = await trips().where("inviteCode", "==", code).limit(1).get();
  const d = snap.docs[0];
  return d ? toTrip(d.id, d.data()) : null;
}

export async function updateTrip(tripId: string, input: { name: string; startDate: string | null; endDate: string | null; notes: string }) {
  await trips().doc(tripId).update(input);
}

export async function setTripResorts(tripId: string, resortIds: string[]) {
  await trips().doc(tripId).update({ resortIds: [...new Set(resortIds)] });
}

export async function addTripResort(tripId: string, resortId: string) {
  await trips().doc(tripId).update({ resortIds: FieldValue.arrayUnion(resortId) });
}

// ---------- members ----------
export async function getMember(tripId: string, id: string): Promise<Member | null> {
  if (!id || id.includes("/")) return null;
  const d = await sub(tripId, "members").doc(id).get();
  return d.exists ? toMember(tripId, d.id, d.data()!) : null;
}

export async function addMember(tripId: string, name: string, homeCity = ""): Promise<Member> {
  const id = newId();
  await sub(tripId, "members").doc(id).set(newMemberDoc(name, homeCity));
  return (await getMember(tripId, id))!;
}

const MEMBER_FIELDS = ["name", "homeCity", "pass", "skis", "gearNotes", "arriveAt", "departAt", "arrivalAirport", "travelNotes"] as const;

export async function updateMember(tripId: string, id: string, m: Partial<Omit<Member, "id" | "tripId">>) {
  const patch: Doc = {};
  for (const k of MEMBER_FIELDS) if (m[k] !== undefined) patch[k] = m[k];
  if (!Object.keys(patch).length || !(await getMember(tripId, id))) return;
  await sub(tripId, "members").doc(id).update(patch);
}

export async function removeMember(tripId: string, id: string) {
  if (!id || id.includes("/")) return;
  await sub(tripId, "members").doc(id).delete();
}

// ---------- polls ----------
export interface NewOption {
  label: string;
  resortId?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  priceCents?: number | null;
  beds?: string;
  url?: string;
  notes?: string;
  imageUrl?: string | null;
  linkTitle?: string | null;
  linkSummary?: string | null;
}

function optionDoc(pollId: string, o: NewOption, position: number) {
  return {
    pollId,
    position,
    label: o.label,
    resortId: o.resortId ?? null,
    startDate: o.startDate ?? null,
    endDate: o.endDate ?? null,
    priceCents: o.priceCents ?? null,
    beds: o.beds ?? "",
    url: o.url ?? "",
    notes: o.notes ?? "",
    imageUrl: o.imageUrl ?? null,
    linkTitle: o.linkTitle ?? null,
    linkSummary: o.linkSummary ?? null,
    voterIds: [] as string[],
  };
}

export async function createPoll(tripId: string, input: { kind: PollKind; question: string; createdBy: string | null; options: NewOption[] }): Promise<string> {
  const id = newId();
  const batch = getDb().batch();
  batch.set(sub(tripId, "polls").doc(id), { kind: input.kind, question: input.question, closed: false, createdBy: input.createdBy, createdAt: now() });
  input.options.forEach((o, i) => batch.set(sub(tripId, "options").doc(newId()), optionDoc(id, o, i)));
  await batch.commit();
  return id;
}

async function getPollDoc(tripId: string, pollId: string) {
  if (!pollId || pollId.includes("/")) return null;
  const d = await sub(tripId, "polls").doc(pollId).get();
  return d.exists ? d.data()! : null;
}

export async function addPollOption(tripId: string, pollId: string, o: NewOption) {
  if (!(await getPollDoc(tripId, pollId))) return;
  const existing = await sub(tripId, "options").where("pollId", "==", pollId).get();
  const position = existing.docs.reduce((m, d) => Math.max(m, Number(d.data().position ?? 0) + 1), 0);
  await sub(tripId, "options").doc(newId()).set(optionDoc(pollId, o, position));
}

export async function removePollOption(tripId: string, optionId: string) {
  if (!optionId || optionId.includes("/")) return;
  await sub(tripId, "options").doc(optionId).delete();
}

export async function toggleVote(tripId: string, optionId: string, memberId: string) {
  if (!optionId || optionId.includes("/")) return;
  const ref = sub(tripId, "options").doc(optionId);
  await getDb().runTransaction(async (tx: Transaction) => {
    const o = await tx.get(ref);
    if (!o.exists) return;
    const poll = await tx.get(sub(tripId, "polls").doc(String(o.data()!.pollId)));
    if (!poll.exists || poll.data()!.closed) return;
    const voters: string[] = o.data()!.voterIds ?? [];
    tx.update(ref, { voterIds: voters.includes(memberId) ? FieldValue.arrayRemove(memberId) : FieldValue.arrayUnion(memberId) });
  });
}

export async function setPollClosed(tripId: string, pollId: string, closed: boolean) {
  if (!(await getPollDoc(tripId, pollId))) return;
  await sub(tripId, "polls").doc(pollId).update({ closed });
}

export async function deletePoll(tripId: string, pollId: string) {
  if (!(await getPollDoc(tripId, pollId))) return;
  const opts = await sub(tripId, "options").where("pollId", "==", pollId).get();
  const batch = getDb().batch();
  opts.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(sub(tripId, "polls").doc(pollId));
  await batch.commit();
}

// ---------- bookings ----------
export type BookingInput = Omit<Booking, "id">;

export async function upsertBooking(tripId: string, id: string | null, b: BookingInput): Promise<string> {
  if (id) {
    if (id.includes("/") || !(await sub(tripId, "bookings").doc(id).get()).exists) return id;
    await sub(tripId, "bookings").doc(id).update({ ...b });
    return id;
  }
  const nid = newId();
  await sub(tripId, "bookings").doc(nid).set({ ...b, createdAt: now() });
  return nid;
}

async function updateIfExists(tripId: string, coll: string, id: string, patch: Doc) {
  if (!id || id.includes("/")) return;
  const ref = sub(tripId, coll).doc(id);
  if ((await ref.get()).exists) await ref.update(patch);
}

export async function setBookingStatus(tripId: string, id: string, status: BookingStatus) {
  await updateIfExists(tripId, "bookings", id, { status });
}

export async function deleteBooking(tripId: string, id: string) {
  if (!id || id.includes("/")) return;
  await sub(tripId, "bookings").doc(id).delete();
}

// ---------- rides ----------
export async function createRide(tripId: string, r: { driverId: string | null; fromPlace: string; toPlace: string; departAt: string | null; seats: number; notes: string }) {
  await sub(tripId, "rides").doc(newId()).set({ ...r, riderIds: [], createdAt: now() });
}

export async function toggleRider(tripId: string, rideId: string, memberId: string) {
  if (!rideId || rideId.includes("/")) return;
  const ref = sub(tripId, "rides").doc(rideId);
  await getDb().runTransaction(async (tx: Transaction) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;
    const r = snap.data()!;
    const riders: string[] = r.riderIds ?? [];
    if (riders.includes(memberId)) {
      tx.update(ref, { riderIds: riders.filter((x) => x !== memberId) });
      return;
    }
    if (r.driverId === memberId || riders.length >= Number(r.seats)) return;
    tx.update(ref, { riderIds: [...riders, memberId] });
  });
}

export async function deleteRide(tripId: string, id: string) {
  if (!id || id.includes("/")) return;
  await sub(tripId, "rides").doc(id).delete();
}

// ---------- money ----------
export async function addExpense(tripId: string, e: { description: string; amountCents: number; paidBy: string; sharedBy: string[]; bookingId?: string | null }): Promise<string> {
  const id = newId();
  await sub(tripId, "expenses").doc(id).set({ ...e, sharedBy: [...new Set(e.sharedBy)], bookingId: e.bookingId ?? null, createdAt: now() });
  return id;
}

export async function deleteExpense(tripId: string, id: string) {
  if (!id || id.includes("/")) return;
  await sub(tripId, "expenses").doc(id).delete();
}

export async function addPayment(tripId: string, p: { fromId: string; toId: string; amountCents: number }) {
  await sub(tripId, "payments").doc(newId()).set({ ...p, createdAt: now() });
}

export async function deletePayment(tripId: string, id: string) {
  if (!id || id.includes("/")) return;
  await sub(tripId, "payments").doc(id).delete();
}

// ---------- everything for one trip ----------
const byCreated = (a: Doc, b: Doc) => str(a.createdAt).localeCompare(str(b.createdAt));

export async function loadTrip(code: string): Promise<TripBundle | null> {
  const trip = await getTripByCode(code);
  if (!trip) return null;
  const t = trip.id;
  const [m, p, o, b, r, e, pay] = await Promise.all(
    ["members", "polls", "options", "bookings", "rides", "expenses", "payments"].map((c) => sub(t, c).get()),
  );
  const rows = (snap: FirebaseFirestore.QuerySnapshot): (Doc & { id: string })[] => snap.docs.map((d) => ({ ...(d.data() as Doc), id: d.id }));

  const members = rows(m).sort(byCreated).map((d) => toMember(t, d.id, d));
  const options = rows(o).sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0));
  const polls: Poll[] = rows(p)
    .sort((a, b) => -byCreated(a, b))
    .map((d) => ({
      id: d.id,
      kind: d.kind as PollKind,
      question: str(d.question),
      closed: !!d.closed,
      createdBy: nstr(d.createdBy),
      createdAt: str(d.createdAt),
      options: options
        .filter((x) => x.pollId === d.id)
        .map((x) => ({
          id: x.id,
          label: str(x.label),
          resortId: nstr(x.resortId),
          startDate: nstr(x.startDate),
          endDate: nstr(x.endDate),
          priceCents: nnum(x.priceCents),
          beds: str(x.beds),
          url: str(x.url),
          notes: str(x.notes),
          imageUrl: nstr(x.imageUrl),
          linkTitle: nstr(x.linkTitle),
          linkSummary: nstr(x.linkSummary),
          voterIds: Array.isArray(x.voterIds) ? x.voterIds.map(String) : [],
        })),
    }));

  const statusOrder = { hold: 0, confirmed: 1, cancelled: 2 } as Record<string, number>;
  const bookings: Booking[] = rows(b)
    .map((x) => ({
      id: x.id,
      kind: x.kind as BookingKind,
      title: str(x.title),
      url: str(x.url),
      costCents: nnum(x.costCents),
      bookedBy: nstr(x.bookedBy),
      status: (x.status as BookingStatus) || "hold",
      refundable: !!x.refundable,
      cancelBy: nstr(x.cancelBy),
      checkIn: nstr(x.checkIn),
      checkOut: nstr(x.checkOut),
      confirmation: str(x.confirmation),
      notes: str(x.notes),
      imageUrl: nstr(x.imageUrl),
      linkTitle: nstr(x.linkTitle),
      linkSummary: nstr(x.linkSummary),
      _sort: str(x.cancelBy ?? x.checkIn ?? x.createdAt),
    }))
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a._sort.localeCompare(b._sort))
    .map(({ _sort, ...rest }) => (void _sort, rest));

  const rides: Ride[] = rows(r)
    .map((x) => ({
      id: x.id,
      driverId: nstr(x.driverId),
      fromPlace: str(x.fromPlace),
      toPlace: str(x.toPlace),
      departAt: nstr(x.departAt),
      seats: Number(x.seats ?? 0),
      notes: str(x.notes),
      riderIds: Array.isArray(x.riderIds) ? x.riderIds.map(String) : [],
    }))
    .sort((a, b) => str(a.departAt).localeCompare(str(b.departAt)));

  const expenses: Expense[] = rows(e)
    .sort((a, b) => -byCreated(a, b))
    .map((x) => ({
      id: x.id,
      description: str(x.description),
      amountCents: Number(x.amountCents ?? 0),
      paidBy: str(x.paidBy),
      bookingId: nstr(x.bookingId),
      createdAt: str(x.createdAt),
      sharedBy: Array.isArray(x.sharedBy) ? x.sharedBy.map(String) : [],
    }));
  const payments: Payment[] = rows(pay)
    .sort((a, b) => -byCreated(a, b))
    .map((x) => ({ id: x.id, fromId: str(x.fromId), toId: str(x.toId), amountCents: Number(x.amountCents ?? 0), createdAt: str(x.createdAt) }));

  return { trip, members, polls, bookings, rides, expenses, payments };
}
