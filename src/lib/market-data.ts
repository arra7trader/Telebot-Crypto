import { BinanceCandle, MarketKind, MarketSnapshot } from "@/lib/types";

const BINANCE_SPOT = "https://api.binance.com/api/v3/klines";
const BINANCE_FUTURES = "https://fapi.binance.com/fapi/v1/klines";

export async function fetchBinanceCandles(kind: MarketKind, symbol: string, interval: string, limit = 150): Promise<MarketSnapshot> {
  const endpoint = kind === "futures" ? BINANCE_FUTURES : BINANCE_SPOT;
  const response = await fetch(`${endpoint}?symbol=${symbol}&interval=${interval}&limit=${limit}`, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error(`Binance request failed with ${response.status}`);
  }

  const rows = (await response.json()) as unknown[];
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Binance returned empty candle data.");
  }

  const candles: BinanceCandle[] = rows.map((entry) => {
    const item = entry as [number, string, string, string, string, string, number];
    return {
      openTime: Number(item[0]),
      open: Number(item[1]),
      high: Number(item[2]),
      low: Number(item[3]),
      close: Number(item[4]),
      volume: Number(item[5]),
      closeTime: Number(item[6])
    };
  });

  return {
    kind,
    symbol,
    timeframe: interval,
    currentPrice: candles[candles.length - 1].close,
    candles
  };
}
