import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_PLAN, isValidTelegramUsername, normalizeTelegramUsername } from "@/lib/config";
import { initDatabase, savePaymentConfirmation } from "@/lib/db";

const schema = z.object({
  telegramUsername: z.string().min(5),
  displayName: z.string().optional(),
  planCode: z.string().default(DEFAULT_PLAN.code),
  durationCode: z.string().default(DEFAULT_PLAN.durationCode)
});

export async function POST(request: NextRequest) {
  try {
    const payload = schema.parse(await request.json());
    const telegramUsername = normalizeTelegramUsername(payload.telegramUsername);

    if (!isValidTelegramUsername(telegramUsername)) {
      return NextResponse.json({ ok: false, message: "Username Telegram tidak valid." }, { status: 400 });
    }

    await initDatabase();
    await savePaymentConfirmation({
      telegramUsername,
      displayName: payload.displayName || null,
      planCode: payload.planCode,
      durationCode: payload.durationCode,
      amountIdr: DEFAULT_PLAN.priceIdr
    });

    return NextResponse.json({
      ok: true,
      message: "Konfirmasi pembayaran berhasil disimpan."
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Gagal menyimpan konfirmasi pembayaran." },
      { status: 400 }
    );
  }
}
