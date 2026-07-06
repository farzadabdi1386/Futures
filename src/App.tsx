/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from "react";
import { SignalData, RiskParams } from "./types";
import { calculateTradingMetrics } from "./utils/math";
import SignalWidget from "./components/SignalWidget";
import RiskEngineWidget from "./components/RiskEngineWidget";
import VisualAnalyticsWidget from "./components/VisualAnalyticsWidget";
import SavedTradesWidget from "./components/SavedTradesWidget";
import FuturesSimulator from "./components/FuturesSimulator";
import { Target, Shield, BarChart2, History, Scale } from "lucide-react";

export default function App() {
  // Global budget capitals
  const [totalCapital, setTotalCapital] = useState<number>(() => {
    const saved = localStorage.getItem("futures_capital_app_total");
    return saved ? parseFloat(saved) : 10000;
  });

  const [futuresCapital, setFuturesCapital] = useState<number>(() => {
    const saved = localStorage.getItem("futures_capital_app_futures");
    return saved ? parseFloat(saved) : 0;
  });

  React.useEffect(() => {
    localStorage.setItem("futures_capital_app_total", totalCapital.toString());
  }, [totalCapital]);

  React.useEffect(() => {
    localStorage.setItem("futures_capital_app_futures", futuresCapital.toString());
  }, [futuresCapital]);

  // Core Signal state initialized with the client's example trade parameter template
  const [signal, setSignal] = useState<SignalData>({
    coin: "BTC",
    symbol: "BTCUSDT",
    direction: "SHORT",
    entryPrice: 65000,
    stopLoss: 69500,
    targets: [61000, 55000, 50000],
    targetAllocations: [50, 30, 20],
  });

  // Core Risk Parameters state
  const [riskParams, setRiskParams] = useState<RiskParams>({
    totalCapital: 10000, // Will be synced dynamically
    riskMode: "PERCENT",
    riskPercent: 1.0,   // Default to 1% of total portfolio
    riskFixedUsd: 10.0, // Default to $10 fixed risk
    leverage: 10,       // Default to 10x Isolated
    marginType: "ISOLATED",
    feePreset: "BINANCE_TAKER",
    feeRateOpen: 0.05,
    feeRateClose: 0.05,
  });

  // Status/Trigger flags
  const [recalculatingCount, setRecalculatingCount] = useState(0);

  // Active Tab state for bottom navigation
  const [activeTab, setActiveTab] = useState<'signal' | 'risk' | 'analytics' | 'history' | 'simulator'>('signal');

  // Synchronized Risk configuration with parent capital sizing active in real-time
  const activeRiskParams = useMemo<RiskParams>(() => {
    return {
      ...riskParams,
      totalCapital: futuresCapital,
    };
  }, [riskParams, futuresCapital]);

  // Reactive compilation of calculation metrics on any state mutation
  const calculatedResults = useMemo(() => {
    return calculateTradingMetrics(signal, activeRiskParams);
  }, [signal, activeRiskParams]);

  React.useEffect(() => {
    if (!riskParams.autoLeverageMode || riskParams.autoLeverageMode === 'NONE' || calculatedResults.stopLossPercentage <= 0) return;
    
    let targetLev = riskParams.leverage;

    if (riskParams.autoLeverageMode === 'MAX_SAFE') {
      targetLev = Math.min(125, Math.max(1, Math.floor(0.95 / ((calculatedResults.stopLossPercentage / 100) + 0.005))));
    } else if (riskParams.autoLeverageMode === 'MIN_SAFE') {
      let lowestLev = 1;
      if (futuresCapital > 0) {
          lowestLev = Math.max(1, Math.ceil(calculatedResults.positionSizeUsd / futuresCapital));
      }
      // Cap at 125, but do not clamp to maxSafeLev so that the actual required leverage is calculated
      targetLev = Math.min(125, lowestLev);
    }

    if (riskParams.leverage !== targetLev && targetLev >= 1) {
      setRiskParams(prev => ({ ...prev, leverage: targetLev }));
    }
  }, [riskParams.autoLeverageMode, calculatedResults.stopLossPercentage, calculatedResults.positionSizeUsd, futuresCapital, riskParams.leverage]);

  // Trigger visual recalculation effect
  const handleRecalculate = () => {
    setRecalculatingCount(prev => prev + 1);
  };

  const handleReloadSaved = (newSignal: SignalData, newRisk: RiskParams) => {
    setSignal(newSignal);
    setRiskParams(newRisk);
    setFuturesCapital(newRisk.totalCapital);
    // Switch back to risk or signal tab when loaded
    setActiveTab('risk');
    // Visual trace
    handleRecalculate();
  };

  return (
    <div className="min-h-screen bg-[#0c0d14] text-[#d1d4dc] font-sans flex flex-col overflow-x-hidden">
      
      {/* TradingView-style dark top bar toolbar */}
      <header className="bg-[#131722] border-b border-[#2a2e39] pb-3.5 px-6 pt-safe sticky top-0 z-50 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between w-full">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-gradient-to-br from-blue-600 to-[#2962ff] rounded-lg flex items-center justify-center font-extrabold text-white text-sm shadow-md shadow-[#2962ff]/25 tracking-widest border border-blue-400/20 shrink-0">
              TV
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-extrabold text-sm text-white tracking-tight leading-none font-sans whitespace-nowrap">TradingView Risk</h1>
                <span className="text-[9px] bg-red-500/10 text-rose-400 font-mono font-bold px-1.5 py-0.5 rounded border border-rose-500/20 shrink-0">PRO</span>
              </div>
              <span className="text-[8.5px] text-[#787b86] font-bold font-mono uppercase tracking-wider block mt-1">REALTIME ADVISOR</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-4 text-xs font-mono">
              <div className="flex flex-col text-right">
                <span className="text-[9px] text-[#787b86] uppercase font-sans font-bold">نماد بارگذاری شده</span>
                <span className="text-white font-bold">{signal.symbol}</span>
              </div>
              <div className="h-6 w-[1px] bg-[#2a2e39]"></div>
              <div className="flex flex-col text-right">
                <span className="text-[9px] text-[#787b86] uppercase font-sans font-bold">جهت پوزیشن</span>
                <span className={`font-bold ${signal.direction === "LONG" ? "text-[#089981]" : "text-[#f23645]"}`}>
                  {signal.direction === "LONG" ? "BUY / LONG ↗" : "SELL / SHORT ↘"}
                </span>
              </div>
            </div>
            <span className="text-[10px] bg-[#0c0d14] text-[#089981] font-bold px-2 py-1.5 rounded-lg flex items-center gap-1.5 border border-[#2a2e39] shrink-0">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#089981]"></span>
              </span>
              <span className="font-sans hidden sm:inline">اتصال پایدار</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto pb-24 w-full">
        <div className="max-w-2xl mx-auto p-4 flex flex-col gap-6 animate-fadeIn">
          
          {/* Status Row Summary (Mobile focused) */}
          <div className="sm:hidden flex items-center justify-between bg-[#131722] p-3 rounded-xl border border-[#2a2e39] shadow-sm mb-2">
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${signal.direction === 'LONG' ? 'bg-[#089981]' : 'bg-[#f23645]'}`}></div>
              <span className="font-bold font-mono text-white text-sm">{signal.symbol}</span>
            </div>
            <div className={`text-xs font-bold font-mono px-2 py-1 rounded bg-[#0c0d14] border border-[#2a2e39] ${signal.direction === 'LONG' ? 'text-[#089981]' : 'text-[#f23645]'}`}>
              {signal.direction === "LONG" ? "LONG ↗" : "SHORT ↘"}
            </div>
          </div>

          {activeTab === 'signal' && (
            <div className="animate-scaleIn">
              <SignalWidget
                signal={signal}
                onSignalChange={setSignal}
                onParseStart={handleRecalculate}
              />
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="animate-scaleIn">
              <RiskEngineWidget
                signal={signal}
                params={activeRiskParams}
                results={calculatedResults}
                onParamsChange={setRiskParams}
                onRecalculate={handleRecalculate}
                totalCapital={totalCapital}
                onCapitalChange={setTotalCapital}
                futuresCapital={futuresCapital}
                onFuturesCapitalChange={setFuturesCapital}
              />
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="animate-scaleIn">
              <VisualAnalyticsWidget
                signal={signal}
                results={calculatedResults}
              />
            </div>
          )}

          {activeTab === 'simulator' && (
            <div className="animate-scaleIn">
              <FuturesSimulator 
                signal={signal}
                riskParams={activeRiskParams}
                calculatedResults={calculatedResults}
                futuresCapital={futuresCapital}
              />
            </div>
          )}

          {activeTab === 'history' && (
            <div className="animate-scaleIn">
              <SavedTradesWidget
                currentSignal={signal}
                currentRisk={activeRiskParams}
                currentResults={calculatedResults}
                onReload={handleReloadSaved}
              />
            </div>
          )}
          
        </div>
      </main>

      {/* Bottom Navigation Menu */}
      <nav className="fixed bottom-0 left-0 right-0 bg-[#131722]/95 backdrop-blur-md border-t border-[#2a2e39] pb-safe z-50">
        <div className="max-w-xl mx-auto flex items-center justify-around h-16 px-1">
          <button 
            onClick={() => setActiveTab('signal')}
            className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all duration-200 ${activeTab === 'signal' ? 'text-[#2962ff]' : 'text-[#787b86] hover:text-[#d1d4dc]'}`}
          >
            <div className={`p-1.5 rounded-full transition-all duration-300 ${activeTab === 'signal' ? 'bg-[#2962ff]/10 scale-110' : ''}`}>
              <Target size={18} strokeWidth={activeTab === 'signal' ? 2.5 : 1.5} />
            </div>
            <span className="text-[9.5px] font-bold font-sans">سیگنال</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('risk')}
            className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all duration-200 ${activeTab === 'risk' ? 'text-[#089981]' : 'text-[#787b86] hover:text-[#d1d4dc]'}`}
          >
            <div className={`p-1.5 rounded-full transition-all duration-300 ${activeTab === 'risk' ? 'bg-[#089981]/10 scale-110' : ''}`}>
              <Shield size={18} strokeWidth={activeTab === 'risk' ? 2.5 : 1.5} />
            </div>
            <span className="text-[9.5px] font-bold font-sans">ریسک‌پذیری</span>
          </button>

          <button 
            onClick={() => setActiveTab('simulator')}
            className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all duration-200 ${activeTab === 'simulator' ? 'text-indigo-400' : 'text-[#787b86] hover:text-[#d1d4dc]'}`}
          >
            <div className={`p-1.5 rounded-full transition-all duration-300 ${activeTab === 'simulator' ? 'bg-indigo-400/10 scale-110' : ''}`}>
              <Scale size={18} strokeWidth={activeTab === 'simulator' ? 2.5 : 1.5} />
            </div>
            <span className="text-[9.5px] font-bold font-sans">شبیه‌ساز</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('analytics')}
            className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all duration-200 ${activeTab === 'analytics' ? 'text-amber-500' : 'text-[#787b86] hover:text-[#d1d4dc]'}`}
          >
            <div className={`p-1.5 rounded-full transition-all duration-300 ${activeTab === 'analytics' ? 'bg-amber-500/10 scale-110' : ''}`}>
              <BarChart2 size={18} strokeWidth={activeTab === 'analytics' ? 2.5 : 1.5} />
            </div>
            <span className="text-[9.5px] font-bold font-sans">آماره‌ها</span>
          </button>
          
          <button 
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all duration-200 ${activeTab === 'history' ? 'text-purple-500' : 'text-[#787b86] hover:text-[#d1d4dc]'}`}
          >
            <div className={`p-1.5 rounded-full transition-all duration-300 ${activeTab === 'history' ? 'bg-purple-500/10 scale-110' : ''}`}>
              <History size={18} strokeWidth={activeTab === 'history' ? 2.5 : 1.5} />
            </div>
            <span className="text-[9.5px] font-bold font-sans">تاریخچه</span>
          </button>
        </div>
        {/* iOS safe area padding handled via utility or inline style if needed, Tailwind pb-safe normally needs a plugin but we can just use normal padding in standard React if custom safe areas aren't defined. Let's add pb-1 just to be safe. */}
        <div className="h-1 sm:h-2"></div>
      </nav>
      
    </div>
  );
}

