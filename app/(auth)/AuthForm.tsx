"use client";

import { useActionState } from "react";
import Link from "next/link";
import { login, signup, type AuthState } from "./actions";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const action = mode === "login" ? login : signup;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    action,
    undefined,
  );

  return (
    <div className="mx-auto mt-24 w-full max-w-sm">
      <h1 className="mb-1 text-2xl font-semibold tracking-tight">
        {mode === "login" ? "Log in" : "Create account"}
      </h1>
      <p className="mb-6 text-sm text-zinc-400">
        {mode === "login"
          ? "Welcome back to Onyx paper trading."
          : "Start with $1,000 paper balance."}
      </p>

      <form action={formAction} className="space-y-3">
        <input
          name="email"
          type="email"
          required
          placeholder="you@example.com"
          className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-600"
        />
        <input
          name="password"
          type="password"
          required
          minLength={6}
          placeholder="Password (6+ chars)"
          className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-600"
        />
        {state?.error && (
          <p className="text-sm text-red-400">{state.error}</p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md bg-white px-3 py-2 text-sm font-medium text-black hover:bg-zinc-200 disabled:opacity-60"
        >
          {pending ? "…" : mode === "login" ? "Log in" : "Sign up"}
        </button>
      </form>

      <p className="mt-6 text-sm text-zinc-400">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link href="/signup" className="text-white underline">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Have an account?{" "}
            <Link href="/login" className="text-white underline">
              Log in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
