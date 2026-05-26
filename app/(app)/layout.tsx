import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { logout } from "../(auth)/actions";
import { fmtUsd } from "@/lib/money";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-zinc-900 bg-zinc-950">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/markets" className="text-sm font-semibold tracking-tight">
              Onyx Paper
            </Link>
            <nav className="flex gap-4 text-sm text-zinc-400">
              <Link href="/markets" className="hover:text-white">
                Markets
              </Link>
              <Link href="/portfolio" className="hover:text-white">
                Portfolio
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-zinc-400">{user.email}</span>
            <span className="rounded-md border border-zinc-800 px-2 py-1 font-mono text-xs">
              {fmtUsd(user.balanceCents)}
            </span>
            <form action={logout}>
              <button className="text-zinc-400 hover:text-white">Log out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
