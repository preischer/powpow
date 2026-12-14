"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminSignIn, adminSignOut, isAdmin } from "@/lib/admin";
import { RESORTS } from "@/lib/resorts";
import { refreshGeminiStatuses } from "@/lib/status";

export async function signInAction(form: FormData) {
  const ok = await adminSignIn(String(form.get("password") ?? ""));
  redirect(ok ? "/admin" : "/admin?wrong=1");
}

export async function signOutAction() {
  await adminSignOut();
  redirect("/admin");
}

/** The only place powpow spends Gemini calls. */
export async function refreshLiftReportsAction() {
  if (!(await isAdmin())) redirect("/admin");
  await refreshGeminiStatuses(RESORTS.map((r) => r.id));
  revalidatePath("/", "layout");
  redirect("/admin?refreshed=1");
}
