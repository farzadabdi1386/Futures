/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SignalData, RiskParams, CalculatedResults, TargetReturn } from "../types";

/**
 * Calculates trading execution metrics based on input signal data and risk parameters.
 */
export function calculateTradingMetrics(
  signal: SignalData,
  risk: RiskParams
): CalculatedResults {
  const { entryPrice, stopLoss, direction, targets, targetAllocations } = signal;
  const { totalCapital, riskMode, riskPercent, riskFixedUsd, leverage } = risk;

  // 1. Determine Actual Risk Dollar Amount
  let actualRiskUsd = 0;
  if (riskMode === 'PERCENT') {
    actualRiskUsd = (totalCapital * riskPercent) / 100;
  } else {
    actualRiskUsd = riskFixedUsd;
  }

  // 2. Simple fallback if entry or stop loss are invalid/zero
  if (entryPrice <= 0 || stopLoss <= 0 || entryPrice === stopLoss) {
    return {
      actualRiskUsd,
      positionSizeCrypto: 0,
      positionSizeUsd: 0,
      requiredMargin: 0,
      stopLossPercentage: 0,
      liquidationPrice: 0,
      isLiquidationBeforeStopLoss: false,
      targetReturns: [],
      totalExpectedProfitUsd: 0,
      averageExitPrice: 0,
      combinedRiskRewardRatio: 0,
      openFeeUsd: 0,
      closeFeeStopLossUsd: 0,
      netLossStopLossUsd: actualRiskUsd,
      closeFeeTargetsUsd: 0,
      netProfitUsd: 0,
    };
  }

  // 3. Stop loss distance and percentage
  const priceDifference = Math.abs(entryPrice - stopLoss);
  const stopLossPercentage = (priceDifference / entryPrice) * 100;

  // 4. Calculate position sizes (contract volume)
  // Loss = Position Size (Crypto) * |Entry - StopLoss| = actualRiskUsd
  const positionSizeCrypto = actualRiskUsd / priceDifference;
  const positionSizeUsd = positionSizeCrypto * entryPrice;

  // 5. Calculate Liquidation Price based on user parameters
  const mmr = 0.005; // 0.5% Maintenance Margin Ratio
  let liquidationPrice = 0;
  let isLiquidationBeforeStopLoss = false;
  
  if (direction === 'LONG') {
    liquidationPrice = entryPrice * (1 - 1 / leverage + mmr);
    if (liquidationPrice < 0) liquidationPrice = 0;
    isLiquidationBeforeStopLoss = liquidationPrice >= stopLoss;
  } else {
    liquidationPrice = entryPrice * (1 + 1 / leverage - mmr);
    isLiquidationBeforeStopLoss = liquidationPrice <= stopLoss;
  }

  const safeLeverage = leverage; // Keep for downstream output mapping compatibility
  const requiredMargin = positionSizeUsd / leverage;

  // 8. Individual Take Profits Calculations
  let totalExpectedProfitUsd = 0;
  let totalExitedWeight = 0;
  let weightedExitPriceSum = 0;

  const targetReturns: TargetReturn[] = targets.map((targetPrice, idx) => {
    // Normalize allocation
    const rawAlloc = targetAllocations[idx] ?? (100 / targets.length);
    const exitPercent = rawAlloc;
    totalExitedWeight += exitPercent;

    const percentageOffset = ((targetPrice - entryPrice) / entryPrice) * 100;
    const exitValueUsd = positionSizeUsd * (exitPercent / 100);

    // Profit calculation:
    // Long: (Target - Entry) * PositionSizeCrypto * (allocation / 100)
    // Short: (Entry - Target) * PositionSizeCrypto * (allocation / 100)
    const unitProfit = direction === 'LONG' ? (targetPrice - entryPrice) : (entryPrice - targetPrice);
    const profitUsd = positionSizeCrypto * (exitPercent / 100) * unitProfit;

    const rewardDistance = Math.abs(targetPrice - entryPrice);
    const riskRewardRatio = rewardDistance / priceDifference;

    totalExpectedProfitUsd += profitUsd;
    weightedExitPriceSum += targetPrice * (exitPercent / 100);

    return {
      targetPrice,
      percentageOffset,
      exitPercent,
      exitValueUsd,
      profitUsd,
      riskRewardRatio,
    };
  });

  // Calculate average exit price, accounting for normalized weight
  const averageExitPrice = totalExitedWeight > 0 
    ? (weightedExitPriceSum / (totalExitedWeight / 100)) 
    : 0;

  // Combined Risk-to-Reward Ratio
  const combinedRiskRewardRatio = actualRiskUsd > 0 
    ? totalExpectedProfitUsd / actualRiskUsd 
    : 0;

  const feeRateOpen = risk.feeRateOpen ?? 0.05;
  const feeRateClose = risk.feeRateClose ?? 0.05;

  const openFeeUsd = positionSizeUsd * (feeRateOpen / 100);
  
  const stopLossValueUsd = positionSizeCrypto * stopLoss;
  const closeFeeStopLossUsd = stopLossValueUsd * (feeRateClose / 100);
  const netLossStopLossUsd = actualRiskUsd + openFeeUsd + closeFeeStopLossUsd;

  let closeFeeTargetsUsd = 0;
  targets.forEach((targetPrice, idx) => {
    const rawAlloc = targetAllocations[idx] ?? (100 / targets.length);
    const exitPercent = rawAlloc;
    const exitValueAtTargetUsd = positionSizeCrypto * (exitPercent / 100) * targetPrice;
    closeFeeTargetsUsd += exitValueAtTargetUsd * (feeRateClose / 100);
  });

  const netProfitUsd = totalExpectedProfitUsd - openFeeUsd - closeFeeTargetsUsd;

  return {
    actualRiskUsd,
    positionSizeCrypto,
    positionSizeUsd,
    requiredMargin,
    stopLossPercentage,
    liquidationPrice,
    isLiquidationBeforeStopLoss,
    targetReturns,
    totalExpectedProfitUsd,
    averageExitPrice,
    combinedRiskRewardRatio,
    openFeeUsd,
    closeFeeStopLossUsd,
    netLossStopLossUsd,
    closeFeeTargetsUsd,
    netProfitUsd,
  };
}
