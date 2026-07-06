/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { SignalData, CalculatedResults } from "../types";
import { TrendingUp, BarChart3 } from "lucide-react";

interface VisualAnalyticsWidgetProps {
  signal: SignalData;
  results: CalculatedResults;
}

export default function VisualAnalyticsWidget({
  signal,
  results,
}: VisualAnalyticsWidgetProps) {
  const { entryPrice, stopLoss, direction, targets } = signal;

  // Render a lovely linear chart representing Entry, Stop Loss, and Targets
  const renderVisualTimeline = () => {
    if (entryPrice <= 0 || stopLoss <= 0 || entryPrice === stopLoss) {
      return (
        <div className="text-center py-8 text-xs text-slate-400 font-sans font-medium">
          در حال انتظار برای مقادیر مجاز... (Awaiting valid inputs)
        </div>
      );
    }

    // Determine absolute boundaries to map them visually
    const allPrices = [entryPrice, stopLoss, ...targets];
    const minPrice = Math.min(...allPrices);
    const maxPrice = Math.max(...allPrices);
    const range = maxPrice - minPrice || 1;

    // Calculate percentage coordinates (0% to 100%) on our timeline scale
    const getPct = (p: number) => {
      return ((p - minPrice) / range) * 100;
    };

    const stopLossPct = getPct(stopLoss);
    const entryPct = getPct(entryPrice);

    return (
      <div className="py-8 px-12 sm:px-16 select-none no-select">
        <div className="relative w-full">
          {/* Background track */}
          <div className="h-2 w-full bg-[#131722] rounded-full border border-[#2a2e39] relative">
            {/* Risk Range fill: from Stop Loss to Entry */}
            <div
              className="absolute h-full bg-[#f23645]/15"
              style={{
                left: `${Math.min(stopLossPct, entryPct)}%`,
                width: `${Math.abs(stopLossPct - entryPct)}%`,
              }}
            />

            {/* Reward Range fill: from Entry to furthest Target */}
            {targets.length > 0 && (
              <div
                className="absolute h-full bg-[#089981]/15"
                style={{
                  left: `${Math.min(entryPct, getPct(Math.max(...targets)))}%`,
                  width: `${Math.abs(entryPct - getPct(Math.max(...targets)))}%`,
                }}
              />
            )}
          </div>

          {/* 1. Stop Loss Marker */}
          <div
            className="absolute -top-1"
            style={{ left: `${stopLossPct}%`, transform: "translateX(-50%)" }}
          >
            <div className="flex flex-col items-center">
              <div className="w-4 h-4 bg-[#f23645] border-2 border-[#131722] rounded-full shadow-lg shadow-[#f23645]/30"></div>
              <span className="text-[10px] font-mono font-bold text-[#f23645] mt-1.5 whitespace-nowrap bg-[#f23645]/10 px-1.5 py-0.5 rounded border border-[#f23645]/30">
                SL
              </span>
            </div>
          </div>

          {/* 2. Entry Price Marker */}
          <div
            className="absolute -top-1.5"
            style={{ left: `${entryPct}%`, transform: "translateX(-50%)" }}
          >
            <div className="flex flex-col items-center">
              <div className="w-5 h-5 bg-[#2962ff] border-2 border-white rounded-full shadow-lg shadow-[#2962ff]/35"></div>
              <span className="text-[10px] font-mono font-bold text-white mt-1.5 whitespace-nowrap bg-[#1e222d] border border-[#2a2e39] px-1.5 py-0.5 rounded shadow z-10">
                EN
              </span>
            </div>
          </div>

          {/* 3. Take Profit Targets Markers */}
          {results.targetReturns.map((tRet, idx) => {
            const tpPct = getPct(tRet.targetPrice);
            return (
              <div
                key={idx}
                className="absolute -top-1"
                style={{ left: `${tpPct}%`, transform: "translateX(-50%)" }}
              >
                <div className="flex flex-col items-center group">
                  <div className="w-4 h-4 bg-[#089981] border-2 border-[#131722] rounded-full hover:scale-125 transition cursor-help shadow-lg shadow-[#089981]/20"></div>
                  <span className="text-[10px] font-mono font-bold text-[#089981] mt-1.5 whitespace-nowrap bg-[#089981]/10 px-1.5 py-0.5 border border-[#089981]/30 rounded">
                    TP{idx + 1}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        
        {/* Entry and SL Prices Below Timeline */}
        <div className="mt-8 flex justify-between items-center text-[10px] font-mono border-t border-[#2a2e39] pt-2">
          <div className="flex gap-2">
            <span className="text-[#828694]">EN:</span>
            <span className="text-white font-bold">${entryPrice.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-[#828694]">SL:</span>
            <span className="text-[#f23645] font-bold">${stopLoss.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[#1c2030] border border-[#2a2e39] rounded-xl p-4.5 shadow-lg select-none no-select text-[#d1d4dc]">
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-2">
          <BarChart3 className="text-[#828694]" size={14} />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#d1d4dc] font-sans">
            تحلیل بصری حد ضرر و سود (Visual Trade Timeline)
          </h2>
        </div>
        <span className={`text-[10px] uppercase font-sans font-extrabold px-2.5 py-0.5 rounded border ${direction === "LONG" ? "bg-[#089981]/15 text-[#089981] border-[#089981]/20" : "bg-[#f23645]/15 text-[#f23645] border-[#f23645]/20"}`}>
          {direction === "LONG" ? "خرید (LONG TARGET)" : "فروش (SHORT TARGET)"}
        </span>
      </div>

      {renderVisualTimeline()}

      {/* Target Breakdown Lists with calculations inside the sub-widget */}
      {entryPrice > 0 && results.targetReturns.length > 0 && (
        <div className="mt-5 pt-4 border-t border-[#2a2e39] space-y-3">
          <p className="text-[10px] text-[#828694] uppercase font-sans font-bold">
            جزئیات اهداف و سود دلاری (Targets & Potential Returns)
          </p>
          <div className="grid grid-cols-1 gap-2 max-h-[140px] overflow-y-auto pr-1">
            {results.targetReturns.map((tRet, idx) => (
              <div
                key={idx}
                className="bg-[#131722] p-3 rounded-lg border border-[#2a2e39] flex justify-between items-center font-mono text-xs hover:border-[#828694] transition-all text-[#d1d4dc]"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-[10px] bg-[#089981]/15 text-[#089981] border border-[#089981]/25 p-0.5 px-2 rounded font-sans font-bold">
                    TP0{idx + 1}
                  </span>
                  <div>
                    <div className="text-white font-bold whitespace-nowrap">
                      ${tRet.targetPrice.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                    </div>
                    <div className="text-[9px] text-[#828694] font-sans font-medium">
                      {tRet.percentageOffset > 0 ? "+" : ""}
                      {tRet.percentageOffset.toFixed(2)}% مسیر
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[#089981] font-extrabold whitespace-nowrap">
                    +${tRet.profitUsd.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                  </div>
                  <div className="text-[9px] text-[#828694] font-sans">
                    R:R = 1 : {tRet.riskRewardRatio.toFixed(2)} ({tRet.exitPercent}% حجم)
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
