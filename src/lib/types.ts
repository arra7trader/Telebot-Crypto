export type MembershipStatus = "invited" | "active" | "expired" | "revoked";
export type SetupStyle = "conservative" | "standard" | "aggressive";
export type MarketKind = "futures" | "spot";
export type FuturesBias = "LONG" | "SHORT";
export type SpotBias = "BULLISH" | "BEARISH" | "NEUTRAL";
export type FuturesExecutionType = "NOW" | "LIMIT";

export interface PlanConfig {
  code: string;
  name: string;
  durationCode: string;
  durationLabel: string;
  priceIdr: number;
  priceDisplay: string;
  days: number;
}

export interface TelegramMembership {
  id: number;
  telegramUsername: string;
  telegramChatId: string | null;
  displayName: string | null;
  planCode: string;
  status: MembershipStatus;
  invitedAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  updatedAt: string | null;
}

export interface TelegramProfile {
  telegramUsername: string;
  balanceAmount: number;
  balanceCurrency: string;
  riskPercent: number;
  setupStyle: SetupStyle;
  updatedAt: string | null;
}

export interface PaymentConfirmation {
  id: number;
  telegramUsername: string;
  displayName: string | null;
  planCode: string;
  durationCode: string;
  amountIdr: number;
  status: "submitted" | "approved" | "rejected";
  adminNote: string | null;
  submittedAt: string | null;
  verifiedAt: string | null;
}

export interface BinanceCandle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface MarketSnapshot {
  kind: MarketKind;
  symbol: string;
  timeframe: string;
  currentPrice: number;
  candles: BinanceCandle[];
}

export interface FuturesSignal {
  bias: FuturesBias;
  executionType: FuturesExecutionType;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  confidence: number;
  invalidationNote: string;
  thesis: string;
}

export interface SpotContext {
  bias: SpotBias;
  momentum: string;
  supportZone: string;
  resistanceZone: string;
  watchZone: string;
  confidence: number;
  thesis: string;
}

export interface SignalRequestRecord {
  id: number;
  telegramUsername: string;
  marketKind: MarketKind;
  symbol: string;
  timeframe: string;
  createdAt: string;
}

export interface SignalExecutionRecord {
  id: number;
  telegramUsername: string;
  signalRequestId: number;
  symbol: string;
  timeframe: string;
  bias: FuturesBias;
  executionType: FuturesExecutionType;
  recommendedEntry: number;
  actualEntry: number | null;
  stopLoss: number;
  takeProfit1: number;
  confidence: number;
  invalidationNote: string;
  thesis: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}
