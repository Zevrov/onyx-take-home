import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function Home() {
  const user = await getCurrentUser();
  if (user) redirect("/markets");

  return (
    <main className="mx-auto mt-24 max-w-xl px-6">
      <h1 className="text-4xl font-semibold tracking-tight">Onyx Paper Trading</h1>
      <p className="mt-3 text-zinc-400">
        Simulated orders against live prediction-market prices. Start with $1,000.
      </p>
      <div className="mt-8 flex gap-3">
        <Link
          href="/signup"
          className="rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:bg-zinc-200"
        >
          Sign up
        </Link>
        <Link
          href="/login"
          className="rounded-md border border-zinc-800 px-4 py-2 text-sm font-medium hover:bg-zinc-900"
        >
          Log in
        </Link>
      </div>
    </main>
  );
}
