import { FUTURES_SYMBOLS, FUTURES_TIMEFRAMES, SPOT_SYMBOLS, SPOT_TIMEFRAMES, getBaseUrl } from "@/lib/config";
import { SignalExecutionRecord, TelegramMembership, TelegramProfile } from "@/lib/types";
import { escapeHtml, formatDateTime, formatUsd } from "@/lib/utils";

export function buildMainMenuKeyboard() {
  return {
    keyboard: [
      [{ text: "Futures Desk" }, { text: "Spot Desk" }],
      [{ text: "Balance" }, { text: "Risk Setup" }],
      [{ text: "Live Status" }, { text: "Results" }],
      [{ text: "Help" }]
    ],
    resize_keyboard: true,
    persistent: true
  };
}

export function buildFuturesPairKeyboard() {
  const rows = [];
  for (let index = 0; index < FUTURES_SYMBOLS.length; index += 2) {
    rows.push(
      FUTURES_SYMBOLS.slice(index, index + 2).map((symbol) => ({
        text: symbol,
        callback_data: `futures:${symbol}`
      }))
    );
  }
  rows.push([{ text: "Back", callback_data: "menu:home" }]);
  return { inline_keyboard: rows };
}

export function buildSpotPairKeyboard() {
  const rows = [];
  for (let index = 0; index < SPOT_SYMBOLS.length; index += 2) {
    rows.push(
      SPOT_SYMBOLS.slice(index, index + 2).map((symbol) => ({
        text: symbol,
        callback_data: `spot:${symbol}`
      }))
    );
  }
  rows.push([{ text: "Back", callback_data: "menu:home" }]);
  return { inline_keyboard: rows };
}

export function buildTimeframeKeyboard(kind: "futures" | "spot", symbol: string) {
  const values = kind === "futures" ? FUTURES_TIMEFRAMES : SPOT_TIMEFRAMES;
  const rows = [];
  for (let index = 0; index < values.length; index += 2) {
    rows.push(
      values.slice(index, index + 2).map((timeframe) => ({
        text: timeframe.toUpperCase(),
        callback_data: `${kind}:run:${symbol}:${timeframe}`
      }))
    );
  }
  rows.push([{ text: "Back", callback_data: kind === "futures" ? "menu:futures" : "menu:spot" }]);
  return { inline_keyboard: rows };
}

export function buildBalanceKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "$500", callback_data: "balance:set:500" },
        { text: "$1000", callback_data: "balance:set:1000" },
        { text: "$2500", callback_data: "balance:set:2500" }
      ],
      [
        { text: "Risk 0.5%", callback_data: "risk:set:0.5" },
        { text: "Risk 1%", callback_data: "risk:set:1" },
        { text: "Risk 2%", callback_data: "risk:set:2" }
      ]
    ]
  };
}

export function buildSetupKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "Conservative", callback_data: "setup:set:conservative" },
        { text: "Standard", callback_data: "setup:set:standard" },
        { text: "Aggressive", callback_data: "setup:set:aggressive" }
      ]
    ]
  };
}

export function buildGuestMessage(firstName: string) {
  return [
    "<b>Crypto Telegram Desk</b>",
    "<i>Spot context & futures execution workflow</i>",
    "",
    `Halo <b>${escapeHtml(firstName)}</b>, akses bot ini hanya untuk member aktif.`,
    `Silakan aktivasi di <a href="${getBaseUrl()}/payment">halaman pembayaran</a>, lalu kirim bukti bayar ke admin Telegram.`,
    "Setelah username Telegram Anda di-approve admin, kirim /start lagi untuk menghubungkan desk ini."
  ].join("\n");
}

export function buildLockedMessage(membership: TelegramMembership) {
  const expiry = membership.expiresAt ? formatDateTime(membership.expiresAt) : "-";
  return [
    "<b>Crypto Telegram Desk</b>",
    "",
    `Status akses: <b>${escapeHtml(membership.status.toUpperCase())}</b>`,
    `Username: <code>@${escapeHtml(membership.telegramUsername)}</code>`,
    `Expired: <b>${escapeHtml(expiry)}</b>`,
    `Silakan perpanjang paket di <a href="${getBaseUrl()}/payment">halaman pembayaran</a> atau hubungi admin untuk aktivasi ulang.`
  ].join("\n");
}

export function buildWelcomeMessage(membership: TelegramMembership) {
  return [
    "<b>Crypto Telegram Desk</b>",
    "<i>Spot context & futures execution workflow</i>",
    "",
    `Akses aktif untuk <code>@${escapeHtml(membership.telegramUsername)}</code>.`,
    "Menu utama:",
    "- Futures Desk untuk setup LONG/SHORT execution-ready",
    "- Spot Desk untuk konteks market tanpa format eksekusi ketat",
    "- Balance, Risk Setup, Live Status, Results untuk alur futures"
  ].join("\n");
}

export function buildHelpMessage() {
  return [
    "<b>Crypto Telegram Desk - Help</b>",
    "",
    "Commands:",
    "<code>/balance 1000</code> atur modal futures",
    "<code>/risk 1</code> atur risk per trade",
    "<code>/setup standard</code> pilih mode setup",
    "<code>/entry 82500</code> simpan actual entry futures terakhir",
    "<code>/live</code> lihat live status futures terakhir",
    "<code>/results</code> lihat ringkasan setup futures terakhir",
    "",
    "Gunakan menu Futures Desk untuk setup execution-ready dan Spot Desk untuk konteks market."
  ].join("\n");
}

export function buildProfileMessage(profile: TelegramProfile) {
  return [
    "<b>Futures Risk Profile</b>",
    "",
    `Balance : <b>${escapeHtml(formatUsd(profile.balanceAmount))}</b>`,
    `Risk    : <b>${escapeHtml(String(profile.riskPercent))}%</b>`,
    `Setup   : <b>${escapeHtml(profile.setupStyle)}</b>`
  ].join("\n");
}

export function buildResultsMessage(executions: SignalExecutionRecord[]) {
  if (executions.length === 0) {
    return ["<b>Futures Results</b>", "", "Belum ada setup futures yang tersimpan."].join("\n");
  }
  return [
    "<b>Futures Results</b>",
    "",
    ...executions.map((item) =>
      [
        `#${item.signalRequestId} <b>${escapeHtml(item.symbol)}</b> ${escapeHtml(item.timeframe.toUpperCase())}`,
        `Bias: <b>${escapeHtml(item.bias)}</b> | Exec: <b>${escapeHtml(item.executionType)}</b>`,
        `Entry: <code>${escapeHtml(String(item.recommendedEntry))}</code> | TP: <code>${escapeHtml(String(item.takeProfit1))}</code> | SL: <code>${escapeHtml(String(item.stopLoss))}</code>`,
        `Confidence: <b>${escapeHtml(String(item.confidence))}%</b>`,
        `Updated: <b>${escapeHtml(formatDateTime(item.updatedAt))}</b>`
      ].join("\n")
    )
  ].join("\n\n");
}
