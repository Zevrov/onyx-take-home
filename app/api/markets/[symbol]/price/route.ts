import { NextResponse } from "next/server";
import { getPricedMarket } from "@/lib/onyx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const { symbol } = await params;
  const m = await getPricedMarket(symbol);
  if (!m) return NextResponse.json({ error: "Market not found" }, { status: 404 });
  return NextResponse.json(m);
}
