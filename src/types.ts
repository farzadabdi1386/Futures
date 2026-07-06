/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SignalData {
  coin: string;
  symbol: string;
  direction: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  targets: number[];
  targetAllocations: number[]; // Percentage of position to exit at each target (e.g. [50, 30, 20])
}

export type RiskMode = 'PERCENT' | 'FIXED';

export interface RiskParams {
  totalCapital: number;
  riskMode: RiskMode;
  riskPercent: number; // e.g. 1%
  riskFixedUsd: number; // e.g. $10
  leverage: number; // e.g. 10x
  autoLeverageMode?: 'MAX_SAFE' | 'MIN_SAFE' | 'NONE';
  marginType: 'ISOLATED' | 'CROSS';
  feePreset: string; // e.g. 'MANUAL', 'BINANCE_TAKER', etc.
  feeRateOpen: number; // e.g. 0.05 for 0.05%
  feeRateClose: number; // e.g. 0.05 for 0.05%
}

export interface TargetReturn {
  targetPrice: number;
  percentageOffset: number;
  exitPercent: number; // percentage of original position exited
  exitValueUsd: number; // contract value exited
  profitUsd: number;
  riskRewardRatio: number;
}

export interface CalculatedResults {
  actualRiskUsd: number; // dollars risked
  positionSizeCrypto: number; // BTC, ETH count
  positionSizeUsd: number; // equivalent contract value
  requiredMargin: number; // positionSizeUsd / leverage
  stopLossPercentage: number; // distance to stop loss as %
  liquidationPrice: number; // estimated liquidation price
  isLiquidationBeforeStopLoss: boolean; // critical warning!
  targetReturns: TargetReturn[];
  totalExpectedProfitUsd: number;
  averageExitPrice: number;
  combinedRiskRewardRatio: number;
  openFeeUsd: number;
  closeFeeStopLossUsd: number;
  netLossStopLossUsd: number;
  closeFeeTargetsUsd: number;
  netProfitUsd: number;
}

export interface SavedTrade {
  id: string;
  timestamp: string;
  signal: SignalData;
  risk: RiskParams;
  results: CalculatedResults;
}

export type AIProviderType = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'deepseek' | 'custom';

export interface AIProviderConfig {
  id: string;
  name: string;
  provider: AIProviderType;
  model: string;
  apiKey: string;
  baseUrl?: string;
  isActive: boolean;
  priority: number;
  isWorking?: boolean | null; // null = untested, true = working, false = failed
  lastError?: string;
}

