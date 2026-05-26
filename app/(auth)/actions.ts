"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";

export type AuthState = { error?: string } | undefined;

function normalizeEmail(s: FormDataEntryValue | null) {
  return typeof s === "string" ? s.trim().toLowerCase() : "";
}

export async function signup(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");

  if (!email.includes("@")) return { error: "Enter a valid email" };
  if (password.length < 6) return { error: "Password must be 6+ characters" };

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) return { error: "Email already registered" };

  const hash = await hashPassword(password);
  const [u] = await db
    .insert(users)
    .values({ email, passwordHash: hash })
    .returning({ id: users.id });

  await createSession(u.id);
  redirect("/markets");
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user) return { error: "Invalid email or password" };

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) return { error: "Invalid email or password" };

  await createSession(user.id);
  redirect("/markets");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
