import { NextResponse } from "next/server";
import { z } from "zod";
import {
  attachMembershipChatId,
  getLatestSignalExecution,
  getMembershipByChatId,
  getMembershipByUsername,
  getOrCreateProfile,
  initDatabase,
  listRecentSignalExecutions,
  setActualEntry,
  syncExpiredMemberships,
  updateProfile
} from "@/lib/db";
import { answerCallbackQuery, sendTelegramMessage } from "@/lib/telegram";
import {
  buildBalanceKeyboard,
  buildFuturesPairKeyboard,
  buildGuestMessage,
  buildHelpMessage,
  buildLockedMessage,
  buildMainMenuKeyboard,
  buildProfileMessage,
  buildResultsMessage,
  buildSetupKeyboard,
  buildSpotPairKeyboard,
  buildTimeframeKeyboard,
  buildWelcomeMessage
} from "@/lib/telegram-menu";
import { fetchCurrentPrice, formatSizingText, generateFuturesSignal, generateSpotContext, getLiveExecutionStatus } from "@/lib/signal-engine";
import { escapeHtml, formatDateTime } from "@/lib/utils";

const updateSchema = z.object({
  message: z.any().optional(),
  callback_query: z.any().optional()
});

function extractCommand(text: string) {
  const parts = text.trim().split(/\s+/);
  return {
    command: (parts[0] || "").toLowerCase(),
    arg: parts.slice(1).join(" ").trim()
  };
}

async function reply(chatId: string, text: string, replyMarkup?: Record<string, unknown>) {
  await sendTelegramMessage(chatId, text, { replyMarkup, parseMode: "HTML" });
}

async function resolveMembership(chatId: string, username?: string, firstName?: string) {
  let membership = await getMembershipByChatId(chatId);
  if (membership) return membership;

  if (username) {
    membership = await getMembershipByUsername(username);
    if (membership && membership.status === "active") {
      await attachMembershipChatId(membership.telegramUsername, chatId, firstName || membership.displayName);
      return getMembershipByUsername(membership.telegramUsername);
    }
  }

  return membership;
}

async function ensureActiveMembership(chatId: string, username?: string, firstName?: string) {
  const membership = await resolveMembership(chatId, username, firstName);
  if (!membership) {
    await reply(chatId, buildGuestMessage(firstName || "Trader"));
    return null;
  }
  if (membership.status !== "active") {
    await reply(chatId, buildLockedMessage(membership));
    return null;
  }
  return membership;
}

function formatFuturesMessage(data: Awaited<ReturnType<typeof generateFuturesSignal>>) {
  const sizingText = formatSizingText(data.sizing);
  return [
    "<b>Crypto Futures Desk</b>",
    "<i>Execution-ready setup</i>",
    "",
    `Symbol          : <b>${escapeHtml(data.snapshot.symbol)}</b>`,
    `Timeframe       : <b>${escapeHtml(data.snapshot.timeframe.toUpperCase())}</b>`,
    `Bias            : <b>${escapeHtml(data.signal.bias)}</b>`,
    `Execution Type  : <b>${escapeHtml(data.signal.executionType)}</b>`,
    `Current Price   : <code>${escapeHtml(String(data.snapshot.currentPrice))}</code>`,
    `Entry           : <code>${escapeHtml(String(data.signal.entry))}</code>`,
    `Stop Loss       : <code>${escapeHtml(String(data.signal.stopLoss))}</code>`,
    `Take Profit 1   : <code>${escapeHtml(String(data.signal.takeProfit1))}</code>`,
    `Confidence      : <b>${escapeHtml(String(data.signal.confidence))}%</b>`,
    "",
    "<b>Risk Desk</b>",
    `Balance         : <b>${escapeHtml(String(data.profile.balanceCurrency))} ${escapeHtml(String(data.profile.balanceAmount))}</b>`,
    `Risk Profile    : <b>${escapeHtml(String(data.profile.riskPercent))}% | ${escapeHtml(data.profile.setupStyle)}</b>`,
    `Risk Amount     : <b>${escapeHtml(sizingText.riskAmount)}</b>`,
    `Size Estimate   : <b>${escapeHtml(sizingText.size)}</b>`,
    "",
    "<b>Thesis</b>",
    escapeHtml(data.signal.thesis),
    "",
    `<i>${escapeHtml(data.signal.invalidationNote)}</i>`
  ].join("\n");
}

function formatSpotMessage(data: Awaited<ReturnType<typeof generateSpotContext>>) {
  return [
    "<b>Crypto Spot Desk</b>",
    "<i>Context-only guidance</i>",
    "",
    `Symbol        : <b>${escapeHtml(data.snapshot.symbol)}</b>`,
    `Timeframe     : <b>${escapeHtml(data.snapshot.timeframe.toUpperCase())}</b>`,
    `Bias          : <b>${escapeHtml(data.context.bias)}</b>`,
    `Current Price : <code>${escapeHtml(String(data.snapshot.currentPrice))}</code>`,
    `Confidence    : <b>${escapeHtml(String(data.context.confidence))}%</b>`,
    "",
    `Momentum      : ${escapeHtml(data.context.momentum)}`,
    `Support Zone  : <code>${escapeHtml(data.context.supportZone)}</code>`,
    `Resistance    : <code>${escapeHtml(data.context.resistanceZone)}</code>`,
    `Watch Zone    : ${escapeHtml(data.context.watchZone)}`,
    "",
    escapeHtml(data.context.thesis)
  ].join("\n");
}

async function buildLiveMessage(telegramUsername: string) {
  const latest = await getLatestSignalExecution(telegramUsername);
  if (!latest) {
    return ["<b>Live Status</b>", "", "Belum ada setup futures yang sedang dipantau."].join("\n");
  }

  const currentPrice = await fetchCurrentPrice("futures", latest.symbol, latest.timeframe);
  const referenceEntry = latest.actualEntry || latest.recommendedEntry;
  const status = getLiveExecutionStatus({
    currentPrice,
    entry: referenceEntry,
    stopLoss: latest.stopLoss,
    takeProfit1: latest.takeProfit1,
    bias: latest.bias,
    executionType: latest.executionType
  });

  return [
    "<b>Live Status</b>",
    "",
    `Symbol         : <b>${escapeHtml(latest.symbol)}</b>`,
    `Timeframe      : <b>${escapeHtml(latest.timeframe.toUpperCase())}</b>`,
    `Status         : <b>${escapeHtml(status)}</b>`,
    `Current Price  : <code>${escapeHtml(String(currentPrice))}</code>`,
    `Entry Ref      : <code>${escapeHtml(String(referenceEntry))}</code>`,
    `SL / TP1       : <code>${escapeHtml(String(latest.stopLoss))}</code> / <code>${escapeHtml(String(latest.takeProfit1))}</code>`,
    `Updated        : <b>${escapeHtml(formatDateTime(latest.updatedAt))}</b>`,
    "",
    `<i>${escapeHtml(latest.invalidationNote)}</i>`
  ].join("\n");
}

async function handleText(chatId: string, text: string, username?: string, firstName?: string) {
  const { command, arg } = extractCommand(text);

  if (command === "/start") {
    const membership = await resolveMembership(chatId, username, firstName);
    if (!membership) {
      await reply(chatId, buildGuestMessage(firstName || "Trader"));
      return;
    }
    if (membership.status !== "active") {
      await reply(chatId, buildLockedMessage(membership));
      return;
    }
    await reply(chatId, buildWelcomeMessage(membership), buildMainMenuKeyboard());
    return;
  }

  const membership = await ensureActiveMembership(chatId, username, firstName);
  if (!membership) return;

  if (command === "/help" || text.toLowerCase() === "help" || text.toLowerCase() === "help") {
    await reply(chatId, buildHelpMessage(), buildMainMenuKeyboard());
    return;
  }

  if (command === "/balance" || text.toLowerCase() === "balance") {
    if (arg) {
      const amount = Number(arg.replace(/[^0-9.]/g, ""));
      if (!(amount > 0)) {
        await reply(chatId, "Format balance salah. Contoh: /balance 1000");
        return;
      }
      const profile = await updateProfile(membership.telegramUsername, { balanceAmount: amount });
      await reply(chatId, buildProfileMessage(profile), buildBalanceKeyboard());
      return;
    }
    const profile = await getOrCreateProfile(membership.telegramUsername);
    await reply(chatId, buildProfileMessage(profile), buildBalanceKeyboard());
    return;
  }

  if (command === "/risk" || text.toLowerCase() === "risk setup") {
    if (arg) {
      const riskPercent = Number(arg.replace(/[^0-9.]/g, ""));
      if (!(riskPercent > 0)) {
        await reply(chatId, "Format risk salah. Contoh: /risk 1");
        return;
      }
      const profile = await updateProfile(membership.telegramUsername, { riskPercent });
      await reply(chatId, buildProfileMessage(profile), buildSetupKeyboard());
      return;
    }
    const profile = await getOrCreateProfile(membership.telegramUsername);
    await reply(chatId, buildProfileMessage(profile), buildSetupKeyboard());
    return;
  }

  if (command === "/setup") {
    if (!["conservative", "standard", "aggressive"].includes(arg.toLowerCase())) {
      await reply(chatId, "Gunakan /setup conservative, /setup standard, atau /setup aggressive");
      return;
    }
    const profile = await updateProfile(membership.telegramUsername, {
      setupStyle: arg.toLowerCase() as "conservative" | "standard" | "aggressive"
    });
    await reply(chatId, buildProfileMessage(profile), buildSetupKeyboard());
    return;
  }

  if (command === "/entry") {
    const entry = Number(arg.replace(/[^0-9.]/g, ""));
    if (!(entry > 0)) {
      await reply(chatId, "Format entry salah. Contoh: /entry 82500");
      return;
    }
    await setActualEntry(membership.telegramUsername, entry);
    await reply(chatId, await buildLiveMessage(membership.telegramUsername), buildMainMenuKeyboard());
    return;
  }

  if (command === "/live" || text.toLowerCase() === "live status") {
    await reply(chatId, await buildLiveMessage(membership.telegramUsername), buildMainMenuKeyboard());
    return;
  }

  if (command === "/results" || text.toLowerCase() === "results") {
    const rows = await listRecentSignalExecutions(membership.telegramUsername, 5);
    await reply(chatId, buildResultsMessage(rows), buildMainMenuKeyboard());
    return;
  }

  if (text === "Futures Desk") {
    await reply(chatId, "<b>Futures Desk</b>\nPilih pair futures.", buildFuturesPairKeyboard());
    return;
  }

  if (text === "Spot Desk") {
    await reply(chatId, "<b>Spot Desk</b>\nPilih pair spot.", buildSpotPairKeyboard());
    return;
  }

  if (text === "Live Status") {
    await reply(chatId, await buildLiveMessage(membership.telegramUsername), buildMainMenuKeyboard());
    return;
  }

  if (text === "Results") {
    const rows = await listRecentSignalExecutions(membership.telegramUsername, 5);
    await reply(chatId, buildResultsMessage(rows), buildMainMenuKeyboard());
    return;
  }

  if (text === "Help") {
    await reply(chatId, buildHelpMessage(), buildMainMenuKeyboard());
    return;
  }

  if (text === "Balance" || text === "Risk Setup") {
    const profile = await getOrCreateProfile(membership.telegramUsername);
    await reply(chatId, buildProfileMessage(profile), text === "Balance" ? buildBalanceKeyboard() : buildSetupKeyboard());
    return;
  }

  await reply(chatId, "Gunakan menu desk yang tersedia di bawah agar alur tetap rapi.", buildMainMenuKeyboard());
}

async function handleCallback(callback: Record<string, any>) {
  const chatId = String(callback.message?.chat?.id || "");
  const username = String(callback.from?.username || "");
  const firstName = String(callback.from?.first_name || "Trader");
  const data = String(callback.data || "");

  if (!chatId || !data) return;

  await answerCallbackQuery(String(callback.id || ""));

  const membership = await ensureActiveMembership(chatId, username, firstName);
  if (!membership) return;

  if (data === "menu:home") {
    await reply(chatId, buildWelcomeMessage(membership), buildMainMenuKeyboard());
    return;
  }
  if (data === "menu:futures") {
    await reply(chatId, "<b>Futures Desk</b>\nPilih pair futures.", buildFuturesPairKeyboard());
    return;
  }
  if (data === "menu:spot") {
    await reply(chatId, "<b>Spot Desk</b>\nPilih pair spot.", buildSpotPairKeyboard());
    return;
  }

  const balanceMatch = data.match(/^balance:set:(\d+(?:\.\d+)?)$/);
  if (balanceMatch) {
    const profile = await updateProfile(membership.telegramUsername, { balanceAmount: Number(balanceMatch[1]) });
    await reply(chatId, buildProfileMessage(profile), buildBalanceKeyboard());
    return;
  }

  const riskMatch = data.match(/^risk:set:(\d+(?:\.\d+)?)$/);
  if (riskMatch) {
    const profile = await updateProfile(membership.telegramUsername, { riskPercent: Number(riskMatch[1]) });
    await reply(chatId, buildProfileMessage(profile), buildSetupKeyboard());
    return;
  }

  const setupMatch = data.match(/^setup:set:(conservative|standard|aggressive)$/);
  if (setupMatch) {
    const profile = await updateProfile(membership.telegramUsername, {
      setupStyle: setupMatch[1] as "conservative" | "standard" | "aggressive"
    });
    await reply(chatId, buildProfileMessage(profile), buildSetupKeyboard());
    return;
  }

  const futuresPair = data.match(/^futures:([A-Z0-9]+)$/);
  if (futuresPair) {
    await reply(chatId, `<b>Futures Desk</b>\nPilih timeframe untuk <b>${escapeHtml(futuresPair[1])}</b>.`, buildTimeframeKeyboard("futures", futuresPair[1]));
    return;
  }

  const spotPair = data.match(/^spot:([A-Z0-9]+)$/);
  if (spotPair) {
    await reply(chatId, `<b>Spot Desk</b>\nPilih timeframe untuk <b>${escapeHtml(spotPair[1])}</b>.`, buildTimeframeKeyboard("spot", spotPair[1]));
    return;
  }

  const futuresRun = data.match(/^futures:run:([A-Z0-9]+):([0-9a-z]+)$/);
  if (futuresRun) {
    try {
      const result = await generateFuturesSignal(membership.telegramUsername, futuresRun[1], futuresRun[2]);
      await reply(chatId, formatFuturesMessage(result), buildMainMenuKeyboard());
    } catch {
      await reply(chatId, "Binance futures sementara tidak tersedia. Coba lagi beberapa saat lagi.", buildMainMenuKeyboard());
    }
    return;
  }

  const spotRun = data.match(/^spot:run:([A-Z0-9]+):([0-9a-z]+)$/);
  if (spotRun) {
    try {
      const result = await generateSpotContext(membership.telegramUsername, spotRun[1], spotRun[2]);
      await reply(chatId, formatSpotMessage(result), buildMainMenuKeyboard());
    } catch {
      await reply(chatId, "Binance spot sementara tidak tersedia. Coba lagi beberapa saat lagi.", buildMainMenuKeyboard());
    }
  }
}

export async function POST(request: Request) {
  try {
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (webhookSecret) {
      const incoming = request.headers.get("x-telegram-bot-api-secret-token");
      if (incoming !== webhookSecret) {
        return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
      }
    }

    await initDatabase();
    await syncExpiredMemberships();
    const update = updateSchema.parse(await request.json());

    if (update.callback_query) {
      await handleCallback(update.callback_query as Record<string, any>);
      return NextResponse.json({ ok: true });
    }

    const message = update.message as Record<string, any> | undefined;
    const chatId = message?.chat?.id ? String(message.chat.id) : "";
    const text = typeof message?.text === "string" ? message.text.trim() : "";
    const username = String(message?.from?.username || "");
    const firstName = String(message?.from?.first_name || "Trader");

    if (chatId && text) {
      await handleText(chatId, text, username, firstName);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "Webhook error" },
      { status: 500 }
    );
  }
}
