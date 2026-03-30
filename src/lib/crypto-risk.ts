import { SetupStyle } from "@/lib/types";
import { clamp, round } from "@/lib/utils";

export function calculateFuturesSizing(params: {
  balanceAmount: number;
  riskPercent: number;
  entry: number;
  stopLoss: number;
  setupStyle: SetupStyle;
}) {
  const balance = Number(params.balanceAmount || 0);
  const riskPercent = Number(params.riskPercent || 0);
  const riskAmount = balance * (riskPercent / 100);
  const stopDistance = Math.abs(params.entry - params.stopLoss);

  if (!(balance > 0) || !(riskPercent > 0) || !(stopDistance > 0)) {
    return null;
  }

  const styleMultiplier =
    params.setupStyle === "conservative" ? 0.85 : params.setupStyle === "aggressive" ? 1.15 : 1;
  const adjustedRisk = riskAmount * styleMultiplier;
  const recommendedSize = adjustedRisk / stopDistance;

  return {
    riskAmount: round(adjustedRisk, 2),
    stopDistance: round(stopDistance, 4),
    recommendedSize: round(clamp(recommendedSize, 0, 1_000_000), 5)
  };
}
