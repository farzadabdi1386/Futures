/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { SignalData, RiskParams, CalculatedResults, SavedTrade } from "../types";
import { Bookmark, Clipboard, Trash, Save, Calendar, ArrowUpRight, ArrowDownRight } from "lucide-react";

interface SavedTradesWidgetProps {
  currentSignal: SignalData;
  currentRisk: RiskParams;
  currentResults: CalculatedResults;
  onReload: (signal: SignalData, risk: RiskParams) => void;
}

export default function SavedTradesWidget({
  currentSignal,
  currentRisk,
  currentResults,
  onReload,
}: SavedTradesWidgetProps) {
  const [savedTrades, setSavedTrades] = useState<SavedTrade[]>([]);
  const [saveName, setSaveName] = useState("");

  // Load from local storage
  useEffect(() => {
    try {
      const data = localStorage.getItem("futures_capital_saved_trades");
      if (data) {
        setSavedTrades(JSON.parse(data));
      }
    } catch (err) {
      console.error("Failed to load saved trades from storage:", err);
    }
  }, []);

  // Save trade
  const handleSaveTrade = () => {
    if (currentSignal.entryPrice <= 0) return;

    const label = saveName.trim() || `${currentSignal.symbol} ${currentSignal.direction} @$${currentSignal.entryPrice}`;
    const newTrade: SavedTrade = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
      timestamp: new Date().toLocaleString("fa-IR"),
      signal: { ...currentSignal },
      risk: { ...currentRisk },
      results: { ...currentResults },
    };

    const updated = [newTrade, ...savedTrades];
    setSavedTrades(updated);
    localStorage.setItem("futures_capital_saved_trades", JSON.stringify(updated));
    setSaveName("");
  };

  // Delete trade
  const handleDeleteTrade = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = savedTrades.filter((t) => t.id !== id);
    setSavedTrades(updated);
    localStorage.setItem("futures_capital_saved_trades", JSON.stringify(updated));
  };

  return (
    <div className="bg-[#1c2030] border border-[#2a2e39] rounded-xl overflow-hidden flex flex-col shadow-lg">
      <div className="p-4 bg-[#131722] border-b border-[#2a2e39] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bookmark className="text-[#828694]" size={14} />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#d1d4dc] font-sans">
            آرشیو محاسبات حساب (Capital Strategy Archive)
          </h2>
        </div>
        <span className="text-[10px] bg-[#1c2030]/10 text-[#089981] font-bold px-2 py-0.5 rounded border border-[#089981]/20">
          {savedTrades.length} استراتژی
        </span>
      </div>

      <div className="p-4 flex flex-col gap-3.5">
        {/* Save current config Form */}
        <div className="flex gap-2">
          <input
            id="saved-trades-name-input"
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="نام دلخواه استراتژی (مثال: بیت کوین شورت ۱٪)"
            className="flex-1 bg-[#131722] border border-[#2a2e39] rounded p-2.5 text-xs text-white placeholder-[#828694] outline-none focus:border-[#2962ff] hover:border-[#828694] transition-all dir-rtl font-sans"
          />
          <button
            onClick={handleSaveTrade}
            disabled={currentSignal.entryPrice <= 0}
            className="bg-[#2962ff] hover:bg-[#1e4cd1] text-white p-2.5 rounded text-xs font-bold shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
            title="ذخیره استراتژی جاری"
          >
            <Save size={14} />
            <span>ذخیره استراتژی</span>
          </button>
        </div>

        {/* Saved List */}
        <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
          {savedTrades.length === 0 ? (
            <p className="text-center py-6 text-[10px] text-[#828694] italic font-sans font-medium">
              هیچ استراتژی ذخیره شده‌ای وجود ندارد. (No saved strategies)
            </p>
          ) : (
            savedTrades.map((trade) => (
              <div
                key={trade.id}
                onClick={() => onReload(trade.signal, trade.risk)}
                className="bg-[#131722] hover:bg-[#1a1e2a] border border-[#2a2e39] p-3 rounded-lg flex justify-between items-center cursor-pointer transition-all hover:shadow-md"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[8px] font-bold p-0.5 px-1.5 rounded flex items-center gap-0.5 ${
                        trade.signal.direction === "LONG"
                          ? "bg-[#089981]/15 text-[#089981] border border-[#089981]/30"
                          : "bg-[#f23645]/15 text-[#f23645] border border-[#f23645]/30"
                      }`}
                    >
                      {trade.signal.direction === "LONG" ? (
                        <ArrowUpRight size={10} />
                      ) : (
                        <ArrowDownRight size={10} />
                      )}
                      {trade.signal.direction}
                    </span>
                    <span className="text-xs font-mono font-bold text-white">
                      {trade.signal.coin}
                    </span>
                    <span className="text-[10px] text-[#828694] font-mono">
                      Entry: ${trade.signal.entryPrice}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[9px] text-[#828694] font-mono">
                    <Calendar size={10} />
                    <span>{trade.timestamp}</span>
                    <span className="text-[#089981] font-bold bg-[#089981]/10 px-1.5 py-0.5 rounded text-[8px] font-sans border border-[#089981]/15">
                      ریسک: {trade.risk.riskMode === "PERCENT" ? `${trade.risk.riskPercent}%` : `$${trade.risk.riskFixedUsd}`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right font-mono text-[11px]">
                    <p className="text-white font-bold">
                      {trade.results.positionSizeCrypto.toFixed(4)} {trade.signal.coin}
                    </p>
                    <p className="text-[9px] text-[#828694] font-sans font-medium">
                      مارجین: ${trade.results.requiredMargin.toFixed(1)}
                    </p>
                  </div>
                  <button
                    onClick={(e) => handleDeleteTrade(trade.id, e)}
                    className="p-1 px-1.5 text-[#828694] hover:text-[#f23645] rounded hover:bg-[#f23645]/10 transition cursor-pointer"
                  >
                    <Trash size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
