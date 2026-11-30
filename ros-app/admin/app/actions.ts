"use server";

import { revalidatePath } from "next/cache";
import * as synapse from "@/lib/synapse";

export async function createInvite(formData: FormData) {
  const uses = Math.min(Math.max(Number(formData.get("uses")) || 1, 1), 50);
  const days = Math.min(Math.max(Number(formData.get("days")) || 7, 1), 90);
  await synapse.createToken(uses, days);
  revalidatePath("/");
}

export async function revokeInvite(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  if (!/^[A-Za-z0-9._~-]{1,64}$/.test(token)) return;
  await synapse.deleteToken(token);
  revalidatePath("/");
}

export async function deactivate(formData: FormData) {
  const userId = String(formData.get("userId") ?? "");
  if (!/^@[^:]+:.+$/.test(userId)) return;
  await synapse.deactivateUser(userId);
  revalidatePath("/");
}
