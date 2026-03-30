import { PlanConfig } from "@/lib/types";

export const APP_NAME = "Crypto Telegram Desk";
export const APP_TAGLINE = "Spot context dan futures execution desk untuk trader crypto.";

export const TELEGRAM_USERNAME_RE = /^[a-zA-Z0-9_]{5,32}$/;

export const FUTURES_SYMBOLS = [
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "XRPUSDT",
  "BNBUSDT",
  "ADAUSDT",
  "DOGEUSDT",
  "LINKUSDT"
] as const;

export const SPOT_SYMBOLS = FUTURES_SYMBOLS;
export const FUTURES_TIMEFRAMES = ["5m", "15m", "1h", "4h"] as const;
export const SPOT_TIMEFRAMES = ["15m", "1h", "4h", "1d"] as const;

export const DEFAULT_PLAN: PlanConfig = {
  code: "CRYPTO_DESK",
  name: "Crypto Telegram Desk",
  durationCode: "1month",
  durationLabel: "1 Bulan",
  priceIdr: 199000,
  priceDisplay: "Rp 199.000",
  days: 30
};

export const PUBLIC_PLANS: PlanConfig[] = [DEFAULT_PLAN];

export function getBaseUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function getAdminTelegramUsername() {
  return (process.env.NEXT_PUBLIC_ADMIN_TELEGRAM || process.env.ADMIN_TELEGRAM_USERNAME || "youradmin").replace(/^@+/, "");
}

export function normalizeTelegramUsername(input: string | null | undefined) {
  return String(input || "").trim().replace(/^@+/, "").toLowerCase();
}

export function isValidTelegramUsername(input: string | null | undefined) {
  const normalized = normalizeTelegramUsername(input);
  return TELEGRAM_USERNAME_RE.test(normalized);
}
