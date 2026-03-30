import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createAdminSession, deleteAdminSession, validateAdminSession } from "@/lib/db";

export const ADMIN_COOKIE = "crypto_admin_session";

export function isValidAdminCredential(username: string, password: string) {
  const expectedUsername = process.env.ADMIN_USERNAME || "admin";
  const expectedPassword = process.env.ADMIN_PASSWORD || "changeme";
  return username === expectedUsername && password === expectedPassword;
}

export async function requireAdminSession() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(ADMIN_COOKIE)?.value;
  if (!sessionId) return false;
  return validateAdminSession(sessionId);
}

export async function createAdminSessionResponse() {
  const session = await createAdminSession();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, session.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(session.expiresAt)
  });
  return response;
}

export async function clearAdminSessionResponse() {
  const cookieStore = await cookies();
  const sessionId = cookieStore.get(ADMIN_COOKIE)?.value;
  if (sessionId) {
    await deleteAdminSession(sessionId);
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0)
  });
  return response;
}
