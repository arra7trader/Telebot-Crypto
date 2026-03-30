import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSessionResponse, isValidAdminCredential } from "@/lib/admin-auth";
import { initDatabase } from "@/lib/db";

const schema = z.object({
  username: z.string().min(1),
  password: z.string().min(1)
});

export async function POST(request: NextRequest) {
  try {
    const payload = schema.parse(await request.json());
    if (!isValidAdminCredential(payload.username, payload.password)) {
      return NextResponse.json({ ok: false, message: "Kredensial admin salah." }, { status: 401 });
    }

    await initDatabase();
    return createAdminSessionResponse();
  } catch {
    return NextResponse.json({ ok: false, message: "Payload login tidak valid." }, { status: 400 });
  }
}
