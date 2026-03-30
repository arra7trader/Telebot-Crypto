import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/admin-auth";
import { initDatabase, listMemberships, listPaymentConfirmations, syncExpiredMemberships } from "@/lib/db";

export async function GET() {
  const isAdmin = await requireAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  await initDatabase();
  await syncExpiredMemberships();
  const [memberships, payments] = await Promise.all([listMemberships(), listPaymentConfirmations()]);
  return NextResponse.json({ memberships, payments });
}
