import { customAlphabet } from "nanoid";
const alpha = "23456789abcdefghjkmnpqrstuvwxyz";
export const newId = customAlphabet(alpha, 12);
/** Invite codes are the only secret protecting a trip, so make them long. */
export const newInviteCode = customAlphabet(alpha, 20);
