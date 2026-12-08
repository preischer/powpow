import { beforeEach, describe, expect, it } from "vitest";
import * as T from "@/lib/trips";

// Runs against the Firestore emulator (npm test starts it). Never touches a real project.
const host = process.env.FIRESTORE_EMULATOR_HOST;
const project = process.env.GCLOUD_PROJECT || "demo-powpow";

beforeEach(async () => {
  if (!host) throw new Error("FIRESTORE_EMULATOR_HOST is not set: run tests with `npm test`");
  await fetch(`http://${host}/emulator/v1/projects/${project}/databases/(default)/documents`, { method: "DELETE" });
});

const hold = (bookedBy: string): T.BookingInput => ({ kind: "lodging", title: "Townhome", url: "", costCents: 360000, bookedBy, status: "hold", refundable: true, cancelBy: "2027-02-23", checkIn: null, checkOut: null, confirmation: "", notes: "", imageUrl: null, linkTitle: null, linkSummary: null });

describe("trips (Firestore)", () => {
  it("creates a trip, polls, bookings, rides and expenses", async () => {
    const { trip, member: alex } = await T.createTrip({ name: "Summit County", resortIds: ["arapahoe-basin", "vail"], creatorName: "Alex", pass: "ikon" });
    const sam = await T.addMember(trip.id, "Sam");
    const pollId = await T.createPoll(trip.id, { kind: "destination", question: "Where?", createdBy: alex.id, options: [{ label: "A-Basin", resortId: "arapahoe-basin" }, { label: "Vail", resortId: "vail" }] });
    let b = (await T.loadTrip(trip.inviteCode))!;
    const [abasin] = b.polls[0].options;
    expect(abasin.label).toBe("A-Basin");
    await T.toggleVote(trip.id, abasin.id, alex.id);
    await T.toggleVote(trip.id, abasin.id, sam.id);
    await T.toggleVote(trip.id, abasin.id, sam.id); // unvote
    await T.setPollClosed(trip.id, pollId, true);
    await T.toggleVote(trip.id, abasin.id, sam.id); // closed: ignored
    await T.addPollOption(trip.id, pollId, { label: "Loveland", resortId: "loveland" });

    await T.upsertBooking(trip.id, null, hold(alex.id));
    await T.createRide(trip.id, { driverId: alex.id, fromPlace: "DEN", toPlace: "Condo", departAt: null, seats: 1, notes: "" });
    b = (await T.loadTrip(trip.inviteCode))!;
    await T.toggleRider(trip.id, b.rides[0].id, sam.id);
    await T.toggleRider(trip.id, b.rides[0].id, alex.id); // driver can't ride
    await T.addExpense(trip.id, { description: "Groceries", amountCents: 10000, paidBy: sam.id, sharedBy: [alex.id, sam.id] });
    await T.updateMember(trip.id, sam.id, { arrivalAirport: "DEN", skis: "renting" });

    b = (await T.loadTrip(trip.inviteCode))!;
    expect(b.trip.resortIds).toEqual(["arapahoe-basin", "vail"]);
    expect(b.members.map((m) => m.name)).toEqual(["Alex", "Sam"]);
    expect(b.members[1]).toMatchObject({ arrivalAirport: "DEN", skis: "renting" });
    expect(b.polls[0].closed).toBe(true);
    expect(b.polls[0].options.map((o) => o.label)).toEqual(["A-Basin", "Vail", "Loveland"]);
    expect(b.polls[0].options[0].voterIds).toEqual([alex.id]);
    expect(b.bookings[0].costCents).toBe(360000);
    expect(b.rides[0].riderIds).toEqual([sam.id]);
    expect(b.expenses[0].sharedBy.sort()).toEqual([alex.id, sam.id].sort());

    await T.deletePoll(trip.id, pollId);
    expect((await T.loadTrip(trip.inviteCode))!.polls).toEqual([]);
  });

  it("scopes writes to the trip", async () => {
    const a = await T.createTrip({ name: "A", resortIds: [], creatorName: "A1" });
    const other = await T.createTrip({ name: "B", resortIds: [], creatorName: "B1" });
    await T.createPoll(a.trip.id, { kind: "go", question: "In?", createdBy: a.member.id, options: [{ label: "Yes" }] });
    const poll = (await T.loadTrip(a.trip.inviteCode))!.polls[0];
    await T.deletePoll(other.trip.id, poll.id);
    await T.toggleVote(other.trip.id, poll.options[0].id, other.member.id);
    await T.upsertBooking(other.trip.id, "nonexistent", hold(other.member.id));
    const after = (await T.loadTrip(a.trip.inviteCode))!.polls[0];
    expect(after).toBeDefined();
    expect(after.options[0].voterIds).toEqual([]);
    expect(await T.getMember(other.trip.id, a.member.id)).toBeNull();
    expect(await T.getTripByCode("nope")).toBeNull();
    expect((await T.loadTrip(other.trip.inviteCode))!.bookings).toEqual([]);
  });
});
