import { NextResponse } from "next/server";
import { PUBLIC_PLANS } from "@/lib/config";

export async function GET() {
  return NextResponse.json({ plans: PUBLIC_PLANS });
}
