import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminSession } from "@/lib/admin-auth";
import {
  deleteMembership,
  getLatestPaymentByUsername,
  getMembershipByUsername,
  initDatabase,
  markLatestPayment,
  syncExpiredMemberships,
  upsertMembership
} from "@/lib/db";
import { DEFAULT_PLAN, normalizeTelegramUsername } from "@/lib/config";

const schema = z.object({
  action: z.enum(["invite", "activate", "extend", "revoke", "delete"]),
  telegramUsername: z.string().min(5),
  days: z.number().int().min(1).max(365).default(30)
});

function addDaysFrom(baseIso: string | null | undefined, days: number) {
  const baseDate = baseIso ? new Date(baseIso) : new Date();
  const now = new Date();
  const start = baseDate > now ? baseDate : now;
  const next = new Date(start);
  next.setDate(next.getDate() + days);
  return next.toISOString();
}

export async function POST(request: NextRequest) {
  const isAdmin = await requireAdminSession();
  if (!isAdmin) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const payload = schema.parse(await request.json());
    const telegramUsername = normalizeTelegramUsername(payload.telegramUsername);
    const days = payload.days || DEFAULT_PLAN.days;

    await initDatabase();
    await syncExpiredMemberships();

    if (payload.action === "delete") {
      await deleteMembership(telegramUsername);
      return NextResponse.json({ ok: true, message: `Data @${telegramUsername} berhasil dihapus.` });
    }

    const latestPayment = await getLatestPaymentByUsername(telegramUsername);
    const currentMembership = await getMembershipByUsername(telegramUsername);
    const displayName = latestPayment?.displayName || currentMembership?.displayName || null;

    if (payload.action === "invite") {
      await upsertMembership({
        telegramUsername,
        displayName,
        status: "invited",
        expiresAt: currentMembership?.expiresAt || null,
        telegramChatId: currentMembership?.telegramChatId || null
      });
      return NextResponse.json({ ok: true, message: `@${telegramUsername} ditandai sebagai pending approval.` });
    }

    if (payload.action === "revoke") {
      await upsertMembership({
        telegramUsername,
        displayName,
        status: "revoked",
        expiresAt: currentMembership?.expiresAt || null,
        telegramChatId: currentMembership?.telegramChatId || null
      });
      if (latestPayment) {
        await markLatestPayment(telegramUsername, "rejected", "Ditolak admin.");
      }
      return NextResponse.json({ ok: true, message: `Akses @${telegramUsername} berhasil dicabut.` });
    }

    const nextExpiry =
      payload.action === "extend"
        ? addDaysFrom(currentMembership?.expiresAt || null, days)
        : addDaysFrom(null, days);

    await upsertMembership({
      telegramUsername,
      displayName,
      status: "active",
      expiresAt: nextExpiry,
      telegramChatId: currentMembership?.telegramChatId || null,
      planCode: DEFAULT_PLAN.code
    });

    if (latestPayment) {
      await markLatestPayment(telegramUsername, "approved", "Diapprove admin.");
    }

    return NextResponse.json({
      ok: true,
      message:
        payload.action === "extend"
          ? `Akses @${telegramUsername} diperpanjang sampai ${new Date(nextExpiry).toLocaleDateString("id-ID")}.`
          : `Akses @${telegramUsername} aktif sampai ${new Date(nextExpiry).toLocaleDateString("id-ID")}.`,
      approvalMessage: [
        "Crypto Telegram Desk",
        "",
        `Halo @${telegramUsername}, akses Anda sudah aktif.`,
        `Masa aktif: ${new Date(nextExpiry).toLocaleDateString("id-ID")}`,
        "",
        "Kirim /start ke bot untuk mulai memakai futures desk dan spot desk."
      ].join("\n")
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Aksi admin gagal diproses." },
      { status: 400 }
    );
  }
}
