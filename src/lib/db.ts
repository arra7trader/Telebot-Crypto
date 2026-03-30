import { createClient } from "@libsql/client";
import { randomUUID } from "crypto";
import {
  MembershipStatus,
  PaymentConfirmation,
  SetupStyle,
  SignalExecutionRecord,
  SignalRequestRecord,
  TelegramMembership,
  TelegramProfile
} from "@/lib/types";
import { DEFAULT_PLAN, normalizeTelegramUsername } from "@/lib/config";

const url = process.env.TURSO_DATABASE_URL || "file:./local.db";
const authToken = process.env.TURSO_AUTH_TOKEN;

const client = createClient(authToken ? { url, authToken } : { url });

export async function initDatabase() {
  await client.batch(
    [
      `CREATE TABLE IF NOT EXISTS telegram_memberships (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_username TEXT NOT NULL UNIQUE,
        telegram_chat_id TEXT,
        display_name TEXT,
        plan_code TEXT NOT NULL DEFAULT '${DEFAULT_PLAN.code}',
        status TEXT NOT NULL DEFAULT 'invited',
        invited_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        activated_at DATETIME,
        expires_at DATETIME,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE INDEX IF NOT EXISTS idx_telegram_memberships_status ON telegram_memberships(status)`,
      `CREATE INDEX IF NOT EXISTS idx_telegram_memberships_chat_id ON telegram_memberships(telegram_chat_id)`,
      `CREATE TABLE IF NOT EXISTS payment_confirmations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_username TEXT NOT NULL,
        display_name TEXT,
        plan_code TEXT NOT NULL,
        duration_code TEXT NOT NULL,
        amount_idr INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'submitted',
        admin_note TEXT,
        submitted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        verified_at DATETIME
      )`,
      `CREATE INDEX IF NOT EXISTS idx_payment_confirmations_status ON payment_confirmations(status)`,
      `CREATE INDEX IF NOT EXISTS idx_payment_confirmations_username ON payment_confirmations(telegram_username)`,
      `CREATE TABLE IF NOT EXISTS telegram_profiles (
        telegram_username TEXT PRIMARY KEY,
        balance_amount REAL DEFAULT 0,
        balance_currency TEXT DEFAULT 'USD',
        risk_percent REAL DEFAULT 1,
        setup_style TEXT DEFAULT 'standard',
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS signal_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_username TEXT NOT NULL,
        market_kind TEXT NOT NULL,
        symbol TEXT NOT NULL,
        timeframe TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE INDEX IF NOT EXISTS idx_signal_requests_username ON signal_requests(telegram_username, id DESC)`,
      `CREATE TABLE IF NOT EXISTS signal_executions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        telegram_username TEXT NOT NULL,
        signal_request_id INTEGER NOT NULL,
        symbol TEXT NOT NULL,
        timeframe TEXT NOT NULL,
        bias TEXT NOT NULL,
        execution_type TEXT NOT NULL,
        recommended_entry REAL NOT NULL,
        actual_entry REAL,
        stop_loss REAL NOT NULL,
        take_profit_1 REAL NOT NULL,
        confidence INTEGER NOT NULL,
        invalidation_note TEXT NOT NULL,
        thesis TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'watching',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(telegram_username, signal_request_id)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_signal_executions_username ON signal_executions(telegram_username, id DESC)`,
      `CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL
      )`
    ].map((sql) => ({ sql, args: [] }))
  );
}

function mapMembership(row: Record<string, unknown>): TelegramMembership {
  return {
    id: Number(row.id || 0),
    telegramUsername: String(row.telegram_username || ""),
    telegramChatId: row.telegram_chat_id ? String(row.telegram_chat_id) : null,
    displayName: row.display_name ? String(row.display_name) : null,
    planCode: String(row.plan_code || DEFAULT_PLAN.code),
    status: String(row.status || "invited") as MembershipStatus,
    invitedAt: row.invited_at ? String(row.invited_at) : null,
    activatedAt: row.activated_at ? String(row.activated_at) : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null
  };
}

export async function syncExpiredMemberships() {
  await client.execute(`
    UPDATE telegram_memberships
    SET status = 'expired', updated_at = CURRENT_TIMESTAMP
    WHERE status = 'active'
      AND expires_at IS NOT NULL
      AND datetime(expires_at) <= datetime('now')
  `);
}

export async function getMembershipByUsername(username: string) {
  const normalized = normalizeTelegramUsername(username);
  if (!normalized) return null;
  const result = await client.execute({
    sql: `SELECT * FROM telegram_memberships WHERE telegram_username = ? LIMIT 1`,
    args: [normalized]
  });
  return result.rows[0] ? mapMembership(result.rows[0] as Record<string, unknown>) : null;
}

export async function getMembershipByChatId(chatId: string) {
  const result = await client.execute({
    sql: `SELECT * FROM telegram_memberships WHERE telegram_chat_id = ? LIMIT 1`,
    args: [chatId]
  });
  return result.rows[0] ? mapMembership(result.rows[0] as Record<string, unknown>) : null;
}

export async function listMemberships() {
  const result = await client.execute(`
    SELECT * FROM telegram_memberships
    ORDER BY
      CASE status
        WHEN 'active' THEN 1
        WHEN 'invited' THEN 2
        WHEN 'expired' THEN 3
        ELSE 4
      END,
      id DESC
  `);
  return result.rows.map((row) => mapMembership(row as Record<string, unknown>));
}

export async function savePaymentConfirmation(input: {
  telegramUsername: string;
  displayName?: string | null;
  planCode: string;
  durationCode: string;
  amountIdr: number;
}) {
  const normalized = normalizeTelegramUsername(input.telegramUsername);
  const existingMembership = await getMembershipByUsername(normalized);
  if (existingMembership) {
    throw new Error("Username Telegram ini sudah terdaftar pada membership.");
  }

  const pending = await client.execute({
    sql: `SELECT id FROM payment_confirmations WHERE telegram_username = ? AND status = 'submitted' LIMIT 1`,
    args: [normalized]
  });
  if (pending.rows[0]) {
    throw new Error("Username Telegram ini masih memiliki konfirmasi pembayaran yang menunggu approval.");
  }

  await client.execute({
    sql: `INSERT INTO payment_confirmations (
            telegram_username, display_name, plan_code, duration_code, amount_idr, status
          ) VALUES (?, ?, ?, ?, ?, 'submitted')`,
    args: [normalized, input.displayName || null, input.planCode, input.durationCode, input.amountIdr]
  });
}

export async function listPaymentConfirmations() {
  const result = await client.execute(`
    SELECT * FROM payment_confirmations
    ORDER BY
      CASE status
        WHEN 'submitted' THEN 1
        WHEN 'approved' THEN 2
        ELSE 3
      END,
      id DESC
  `);
  return result.rows.map((row) => ({
    id: Number(row.id || 0),
    telegramUsername: String(row.telegram_username || ""),
    displayName: row.display_name ? String(row.display_name) : null,
    planCode: String(row.plan_code || DEFAULT_PLAN.code),
    durationCode: String(row.duration_code || DEFAULT_PLAN.durationCode),
    amountIdr: Number(row.amount_idr || 0),
    status: String(row.status || "submitted") as PaymentConfirmation["status"],
    adminNote: row.admin_note ? String(row.admin_note) : null,
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null
  }));
}

export async function getLatestPaymentByUsername(telegramUsername: string) {
  const normalized = normalizeTelegramUsername(telegramUsername);
  const result = await client.execute({
    sql: `SELECT * FROM payment_confirmations WHERE telegram_username = ? ORDER BY id DESC LIMIT 1`,
    args: [normalized]
  });
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id || 0),
    telegramUsername: String(row.telegram_username || ""),
    displayName: row.display_name ? String(row.display_name) : null,
    planCode: String(row.plan_code || DEFAULT_PLAN.code),
    durationCode: String(row.duration_code || DEFAULT_PLAN.durationCode),
    amountIdr: Number(row.amount_idr || 0),
    status: String(row.status || "submitted") as PaymentConfirmation["status"],
    adminNote: row.admin_note ? String(row.admin_note) : null,
    submittedAt: row.submitted_at ? String(row.submitted_at) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null
  };
}

export async function upsertMembership(input: {
  telegramUsername: string;
  displayName?: string | null;
  telegramChatId?: string | null;
  status: MembershipStatus;
  expiresAt?: string | null;
  planCode?: string;
}) {
  const normalized = normalizeTelegramUsername(input.telegramUsername);
  const existing = await getMembershipByUsername(normalized);
  const activatedAt = input.status === "active" ? new Date().toISOString() : existing?.activatedAt || null;

  await client.execute({
    sql: `INSERT INTO telegram_memberships (
            telegram_username, telegram_chat_id, display_name, plan_code, status, activated_at, expires_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(telegram_username) DO UPDATE SET
            telegram_chat_id = COALESCE(excluded.telegram_chat_id, telegram_memberships.telegram_chat_id),
            display_name = COALESCE(excluded.display_name, telegram_memberships.display_name),
            plan_code = excluded.plan_code,
            status = excluded.status,
            activated_at = COALESCE(excluded.activated_at, telegram_memberships.activated_at),
            expires_at = excluded.expires_at,
            updated_at = CURRENT_TIMESTAMP`,
    args: [
      normalized,
      input.telegramChatId || null,
      input.displayName || null,
      input.planCode || DEFAULT_PLAN.code,
      input.status,
      activatedAt,
      input.expiresAt || null
    ]
  });

  return getMembershipByUsername(normalized);
}

export async function attachMembershipChatId(telegramUsername: string, chatId: string, displayName?: string | null) {
  await client.execute({
    sql: `UPDATE telegram_memberships
          SET telegram_chat_id = ?, display_name = COALESCE(?, display_name), updated_at = CURRENT_TIMESTAMP
          WHERE telegram_username = ?`,
    args: [chatId, displayName || null, normalizeTelegramUsername(telegramUsername)]
  });
}

export async function deleteMembership(telegramUsername: string) {
  const normalized = normalizeTelegramUsername(telegramUsername);
  await client.batch([
    { sql: `DELETE FROM signal_executions WHERE telegram_username = ?`, args: [normalized] },
    { sql: `DELETE FROM signal_requests WHERE telegram_username = ?`, args: [normalized] },
    { sql: `DELETE FROM telegram_profiles WHERE telegram_username = ?`, args: [normalized] },
    { sql: `DELETE FROM payment_confirmations WHERE telegram_username = ?`, args: [normalized] },
    { sql: `DELETE FROM telegram_memberships WHERE telegram_username = ?`, args: [normalized] }
  ]);
}

export async function markLatestPayment(telegramUsername: string, status: "approved" | "rejected", note?: string) {
  const normalized = normalizeTelegramUsername(telegramUsername);
  await client.execute({
    sql: `UPDATE payment_confirmations
          SET status = ?, admin_note = ?, verified_at = CURRENT_TIMESTAMP
          WHERE id = (
            SELECT id FROM payment_confirmations
            WHERE telegram_username = ?
            ORDER BY id DESC
            LIMIT 1
          )`,
    args: [status, note || null, normalized]
  });
}

export async function getOrCreateProfile(telegramUsername: string): Promise<TelegramProfile> {
  const normalized = normalizeTelegramUsername(telegramUsername);
  await client.execute({
    sql: `INSERT OR IGNORE INTO telegram_profiles (telegram_username) VALUES (?)`,
    args: [normalized]
  });
  const result = await client.execute({
    sql: `SELECT * FROM telegram_profiles WHERE telegram_username = ? LIMIT 1`,
    args: [normalized]
  });
  const row = result.rows[0];
  return {
    telegramUsername: normalized,
    balanceAmount: Number(row?.balance_amount || 0),
    balanceCurrency: String(row?.balance_currency || "USD"),
    riskPercent: Number(row?.risk_percent || 1),
    setupStyle: String(row?.setup_style || "standard") as SetupStyle,
    updatedAt: row?.updated_at ? String(row.updated_at) : null
  };
}

export async function updateProfile(telegramUsername: string, changes: {
  balanceAmount?: number;
  riskPercent?: number;
  setupStyle?: SetupStyle;
}) {
  const normalized = normalizeTelegramUsername(telegramUsername);
  await getOrCreateProfile(normalized);
  const current = await getOrCreateProfile(normalized);
  await client.execute({
    sql: `UPDATE telegram_profiles
          SET balance_amount = ?, risk_percent = ?, setup_style = ?, updated_at = CURRENT_TIMESTAMP
          WHERE telegram_username = ?`,
    args: [
      changes.balanceAmount ?? current.balanceAmount,
      changes.riskPercent ?? current.riskPercent,
      changes.setupStyle ?? current.setupStyle,
      normalized
    ]
  });
  return getOrCreateProfile(normalized);
}

export async function resetProfileBalance(telegramUsername: string) {
  return updateProfile(telegramUsername, { balanceAmount: 0 });
}

export async function createSignalRequest(input: {
  telegramUsername: string;
  marketKind: "futures" | "spot";
  symbol: string;
  timeframe: string;
}) {
  const result = await client.execute({
    sql: `INSERT INTO signal_requests (telegram_username, market_kind, symbol, timeframe)
          VALUES (?, ?, ?, ?)`,
    args: [normalizeTelegramUsername(input.telegramUsername), input.marketKind, input.symbol, input.timeframe]
  });
  return Number(result.lastInsertRowid || 0);
}

export async function createSignalExecution(input: {
  telegramUsername: string;
  signalRequestId: number;
  symbol: string;
  timeframe: string;
  bias: "LONG" | "SHORT";
  executionType: "NOW" | "LIMIT";
  recommendedEntry: number;
  stopLoss: number;
  takeProfit1: number;
  confidence: number;
  invalidationNote: string;
  thesis: string;
}) {
  await client.execute({
    sql: `INSERT OR REPLACE INTO signal_executions (
            telegram_username, signal_request_id, symbol, timeframe, bias, execution_type,
            recommended_entry, stop_loss, take_profit_1, confidence, invalidation_note,
            thesis, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    args: [
      normalizeTelegramUsername(input.telegramUsername),
      input.signalRequestId,
      input.symbol,
      input.timeframe,
      input.bias,
      input.executionType,
      input.recommendedEntry,
      input.stopLoss,
      input.takeProfit1,
      Math.round(input.confidence),
      input.invalidationNote,
      input.thesis
    ]
  });
}

export async function getLatestSignalExecution(telegramUsername: string): Promise<SignalExecutionRecord | null> {
  const result = await client.execute({
    sql: `SELECT * FROM signal_executions WHERE telegram_username = ? ORDER BY id DESC LIMIT 1`,
    args: [normalizeTelegramUsername(telegramUsername)]
  });
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id || 0),
    telegramUsername: String(row.telegram_username || ""),
    signalRequestId: Number(row.signal_request_id || 0),
    symbol: String(row.symbol || ""),
    timeframe: String(row.timeframe || ""),
    bias: String(row.bias || "LONG") as "LONG" | "SHORT",
    executionType: String(row.execution_type || "NOW") as "NOW" | "LIMIT",
    recommendedEntry: Number(row.recommended_entry || 0),
    actualEntry: row.actual_entry == null ? null : Number(row.actual_entry),
    stopLoss: Number(row.stop_loss || 0),
    takeProfit1: Number(row.take_profit_1 || 0),
    confidence: Number(row.confidence || 0),
    invalidationNote: String(row.invalidation_note || ""),
    thesis: String(row.thesis || ""),
    status: String(row.status || "watching"),
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || "")
  };
}

export async function setActualEntry(telegramUsername: string, actualEntry: number | null) {
  await client.execute({
    sql: `UPDATE signal_executions
          SET actual_entry = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = (
            SELECT id FROM signal_executions
            WHERE telegram_username = ?
            ORDER BY id DESC
            LIMIT 1
          )`,
    args: [actualEntry, normalizeTelegramUsername(telegramUsername)]
  });
}

export async function listRecentSignalExecutions(telegramUsername: string, limit = 5): Promise<SignalExecutionRecord[]> {
  const result = await client.execute({
    sql: `SELECT * FROM signal_executions WHERE telegram_username = ? ORDER BY id DESC LIMIT ?`,
    args: [normalizeTelegramUsername(telegramUsername), limit]
  });
  return result.rows.map((row) => ({
    id: Number(row.id || 0),
    telegramUsername: String(row.telegram_username || ""),
    signalRequestId: Number(row.signal_request_id || 0),
    symbol: String(row.symbol || ""),
    timeframe: String(row.timeframe || ""),
    bias: String(row.bias || "LONG") as "LONG" | "SHORT",
    executionType: String(row.execution_type || "NOW") as "NOW" | "LIMIT",
    recommendedEntry: Number(row.recommended_entry || 0),
    actualEntry: row.actual_entry == null ? null : Number(row.actual_entry),
    stopLoss: Number(row.stop_loss || 0),
    takeProfit1: Number(row.take_profit_1 || 0),
    confidence: Number(row.confidence || 0),
    invalidationNote: String(row.invalidation_note || ""),
    thesis: String(row.thesis || ""),
    status: String(row.status || "watching"),
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || "")
  }));
}

export async function createAdminSession(days = 7) {
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await client.execute({
    sql: `INSERT INTO admin_sessions (id, expires_at) VALUES (?, ?)`,
    args: [id, expiresAt]
  });
  return { id, expiresAt };
}

export async function validateAdminSession(id: string) {
  const result = await client.execute({
    sql: `SELECT id FROM admin_sessions WHERE id = ? AND datetime(expires_at) > datetime('now') LIMIT 1`,
    args: [id]
  });
  return Boolean(result.rows[0]);
}

export async function deleteAdminSession(id: string) {
  await client.execute({
    sql: `DELETE FROM admin_sessions WHERE id = ?`,
    args: [id]
  });
}
