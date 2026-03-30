import { FUTURES_SYMBOLS, FUTURES_TIMEFRAMES, SPOT_SYMBOLS, SPOT_TIMEFRAMES } from "@/lib/config";
import { getOrCreateProfile, createSignalExecution, createSignalRequest } from "@/lib/db";
import { calculateFuturesSizing } from "@/lib/crypto-risk";
import { fetchBinanceCandles } from "@/lib/market-data";
import { FuturesSignal, MarketKind, SpotContext } from "@/lib/types";
import { clamp, formatUsd, round } from "@/lib/utils";

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
}

function ema(values: number[], period: number) {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let current = values[0];
  for (let index = 1; index < values.length; index += 1) {
    current = values[index] * k + current * (1 - k);
  }
  return current;
}

function rsi(values: number[], period = 14) {
  if (values.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let index = values.length - period; index < values.length; index += 1) {
    const diff = values[index] - values[index - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function atr(highs: number[], lows: number[], closes: number[], period = 14) {
  if (highs.length <= period) return mean(highs.map((value, index) => value - lows[index]));
  const ranges: number[] = [];
  for (let index = closes.length - period; index < closes.length; index += 1) {
    const high = highs[index];
    const low = lows[index];
    const prevClose = closes[index - 1] ?? closes[index];
    ranges.push(Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose)));
  }
  return mean(ranges);
}

function formatZone(min: number, max: number) {
  return `${round(min, min < 1 ? 5 : 2)} - ${round(max, max < 1 ? 5 : 2)}`;
}

export function buildFuturesPrompt(symbol: string, timeframe: string, currentPrice: number) {
  return [
    "CRYPTO FUTURES EXECUTION DESK",
    `Symbol: ${symbol}`,
    `Timeframe: ${timeframe}`,
    `Current Price: ${currentPrice}`,
    "Return a strict execution-ready setup with LONG or SHORT, execution type NOW/LIMIT, entry, stop loss, take profit 1, invalidation note, confidence, and a short thesis."
  ].join("\n");
}

export function buildSpotPrompt(symbol: string, timeframe: string, currentPrice: number) {
  return [
    "CRYPTO SPOT CONTEXT DESK",
    `Symbol: ${symbol}`,
    `Timeframe: ${timeframe}`,
    `Current Price: ${currentPrice}`,
    "Return context-only guidance with market bias, momentum, support zone, resistance zone, watch or avoid zone, confidence, and a short thesis."
  ].join("\n");
}

export async function generateFuturesSignal(telegramUsername: string, symbol: string, timeframe: string) {
  if (!FUTURES_SYMBOLS.includes(symbol as (typeof FUTURES_SYMBOLS)[number])) {
    throw new Error("Symbol futures tidak didukung.");
  }
  if (!FUTURES_TIMEFRAMES.includes(timeframe as (typeof FUTURES_TIMEFRAMES)[number])) {
    throw new Error("Timeframe futures tidak didukung.");
  }

  const snapshot = await fetchBinanceCandles("futures", symbol, timeframe);
  const closes = snapshot.candles.map((item) => item.close);
  const highs = snapshot.candles.map((item) => item.high);
  const lows = snapshot.candles.map((item) => item.low);
  const currentPrice = snapshot.currentPrice;
  const fastEma = ema(closes, 9);
  const slowEma = ema(closes, 21);
  const trendEma = ema(closes, 50);
  const strength = Math.abs((fastEma - slowEma) / currentPrice) * 100;
  const currentRsi = rsi(closes);
  const currentAtr = atr(highs, lows, closes);
  const longBias = fastEma >= slowEma && currentPrice >= trendEma;
  const bias = longBias ? "LONG" : "SHORT";
  const executionType = strength > 0.6 ? "NOW" : "LIMIT";

  const entry =
    executionType === "NOW"
      ? currentPrice
      : longBias
        ? currentPrice - currentAtr * 0.35
        : currentPrice + currentAtr * 0.35;
  const stopLoss = longBias ? entry - currentAtr * 1.15 : entry + currentAtr * 1.15;
  const takeProfit1 = longBias ? entry + currentAtr * 1.8 : entry - currentAtr * 1.8;
  const confidence = Math.round(
    clamp(
      58 + strength * 18 + (longBias ? clamp(55 - currentRsi, 0, 15) : clamp(currentRsi - 45, 0, 15)),
      55,
      92
    )
  );

  const signal: FuturesSignal = {
    bias,
    executionType,
    entry: round(entry, currentPrice < 1 ? 5 : 2),
    stopLoss: round(stopLoss, currentPrice < 1 ? 5 : 2),
    takeProfit1: round(takeProfit1, currentPrice < 1 ? 5 : 2),
    confidence,
    invalidationNote: longBias
      ? `Setup batal bila harga kehilangan area ${round(stopLoss, currentPrice < 1 ? 5 : 2)}.`
      : `Setup batal bila harga reclaim area ${round(stopLoss, currentPrice < 1 ? 5 : 2)}.`,
    thesis: longBias
      ? `EMA 9 berada di atas EMA 21, struktur ${timeframe} masih mendukung continuation bullish, dan RSI ${Math.round(currentRsi)} belum menunjukkan overextension ekstrem.`
      : `EMA 9 berada di bawah EMA 21, tekanan jual ${timeframe} masih dominan, dan RSI ${Math.round(currentRsi)} mendukung bias short yang tetap terkontrol.`
  };

  const requestId = await createSignalRequest({
    telegramUsername,
    marketKind: "futures",
    symbol,
    timeframe
  });
  await createSignalExecution({
    telegramUsername,
    signalRequestId: requestId,
    symbol,
    timeframe,
    bias: signal.bias,
    executionType: signal.executionType,
    recommendedEntry: signal.entry,
    stopLoss: signal.stopLoss,
    takeProfit1: signal.takeProfit1,
    confidence: signal.confidence,
    invalidationNote: signal.invalidationNote,
    thesis: signal.thesis
  });

  const profile = await getOrCreateProfile(telegramUsername);
  const sizing = calculateFuturesSizing({
    balanceAmount: profile.balanceAmount,
    riskPercent: profile.riskPercent,
    entry: signal.entry,
    stopLoss: signal.stopLoss,
    setupStyle: profile.setupStyle
  });

  return {
    signal,
    prompt: buildFuturesPrompt(symbol, timeframe, currentPrice),
    snapshot,
    sizing,
    profile
  };
}

export async function generateSpotContext(telegramUsername: string, symbol: string, timeframe: string) {
  if (!SPOT_SYMBOLS.includes(symbol as (typeof SPOT_SYMBOLS)[number])) {
    throw new Error("Symbol spot tidak didukung.");
  }
  if (!SPOT_TIMEFRAMES.includes(timeframe as (typeof SPOT_TIMEFRAMES)[number])) {
    throw new Error("Timeframe spot tidak didukung.");
  }

  const snapshot = await fetchBinanceCandles("spot", symbol, timeframe);
  const closes = snapshot.candles.map((item) => item.close);
  const highs = snapshot.candles.map((item) => item.high);
  const lows = snapshot.candles.map((item) => item.low);
  const currentPrice = snapshot.currentPrice;
  const fastEma = ema(closes, 9);
  const slowEma = ema(closes, 21);
  const trendEma = ema(closes, 50);
  const currentRsi = rsi(closes);
  const recentLow = Math.min(...lows.slice(-20));
  const recentHigh = Math.max(...highs.slice(-20));
  const currentAtr = atr(highs, lows, closes);
  const bias =
    fastEma > slowEma && currentPrice > trendEma
      ? "BULLISH"
      : fastEma < slowEma && currentPrice < trendEma
        ? "BEARISH"
        : "NEUTRAL";
  const confidence = Math.round(
    clamp(52 + Math.abs((fastEma - slowEma) / currentPrice) * 1500 + Math.abs(currentRsi - 50) * 0.4, 50, 88)
  );

  const context: SpotContext = {
    bias,
    momentum:
      bias === "BULLISH"
        ? `Momentum masih sehat dengan RSI ${Math.round(currentRsi)} dan struktur higher-low tetap terjaga.`
        : bias === "BEARISH"
          ? `Momentum cenderung lemah dengan RSI ${Math.round(currentRsi)} dan reaksi jual masih dominan.`
          : `Momentum netral; market sedang menunggu breakout konfirmasi baru dengan RSI ${Math.round(currentRsi)}.`,
    supportZone: formatZone(recentLow, recentLow + currentAtr * 0.6),
    resistanceZone: formatZone(recentHigh - currentAtr * 0.6, recentHigh),
    watchZone:
      bias === "BULLISH"
        ? `Perhatikan retest area ${formatZone(currentPrice - currentAtr * 0.4, currentPrice)} untuk continuation.`
        : bias === "BEARISH"
          ? `Hindari entry impulsif jika harga kembali naik ke ${formatZone(currentPrice, currentPrice + currentAtr * 0.5)}.`
          : `Tunggu break valid di luar ${formatZone(recentLow, recentHigh)} sebelum ambil keputusan.`,
    confidence,
    thesis:
      bias === "BULLISH"
        ? "Spot desk melihat konteks beli masih lebih sehat dibanding jual selama support terdekat bertahan."
        : bias === "BEARISH"
          ? "Spot desk melihat pressure distribusi masih dominan sehingga pendekatan defensif lebih aman."
          : "Spot desk menilai struktur belum cukup tegas, sehingga observasi area kunci lebih penting daripada forcing entry."
  };

  await createSignalRequest({
    telegramUsername,
    marketKind: "spot",
    symbol,
    timeframe
  });

  return {
    context,
    prompt: buildSpotPrompt(symbol, timeframe, currentPrice),
    snapshot
  };
}

export function getLiveExecutionStatus(params: {
  currentPrice: number;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  bias: "LONG" | "SHORT";
  executionType: "NOW" | "LIMIT";
}) {
  const entry = params.entry;
  const current = params.currentPrice;

  if (params.bias === "LONG") {
    if (current <= params.stopLoss) return "SL HIT";
    if (current >= params.takeProfit1) return "TP HIT";
    if (params.executionType === "LIMIT" && current > entry) return "WAITING ENTRY";
    return current >= entry ? "IN TRADE" : "WAITING ENTRY";
  }

  if (current >= params.stopLoss) return "SL HIT";
  if (current <= params.takeProfit1) return "TP HIT";
  if (params.executionType === "LIMIT" && current < entry) return "WAITING ENTRY";
  return current <= entry ? "IN TRADE" : "WAITING ENTRY";
}

export function formatSizingText(sizing: ReturnType<typeof calculateFuturesSizing> | null) {
  if (!sizing) {
    return {
      riskAmount: "-",
      size: "Isi balance dan risk setup terlebih dulu"
    };
  }
  return {
    riskAmount: formatUsd(sizing.riskAmount),
    size: `${sizing.recommendedSize} unit`
  };
}

export async function fetchCurrentPrice(kind: MarketKind, symbol: string, timeframe: string) {
  const snapshot = await fetchBinanceCandles(kind, symbol, timeframe, 50);
  return snapshot.currentPrice;
}
