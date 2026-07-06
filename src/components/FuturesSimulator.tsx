import React, { useState, useEffect } from "react";
import { 
  Sliders, 
  DollarSign, 
  Percent, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertTriangle, 
  Scale,
  RefreshCcw,
  Zap,
  Clock,
  ArrowRightLeft,
  Download
} from "lucide-react";
import DecimalInput from "./DecimalInput";

interface FuturesSimulatorProps {
  signal?: any;
  riskParams?: any;
  calculatedResults?: any;
  futuresCapital: number;
}

export default function FuturesSimulator({
  signal,
  riskParams,
  calculatedResults,
  futuresCapital
}: FuturesSimulatorProps) {
  // Apply feedback states
  const [appliedPos, setAppliedPos] = useState(false);
  const [appliedRisk, setAppliedRisk] = useState(false);

  // Simulator State loaded from LocalStorage to prevent resetting when navigating tabs
  const [balance, setBalance] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_balance");
    return saved ? parseFloat(saved) : 1000;
  });

  const [entryPrice, setEntryPrice] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_entry");
    return saved ? parseFloat(saved) : 65000;
  });

  const [direction, setDirection] = useState<"LONG" | "SHORT">(() => {
    const saved = localStorage.getItem("simulator_direction");
    return (saved === "LONG" || saved === "SHORT") ? saved : "LONG";
  });

  const [leverage, setLeverage] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_leverage");
    return saved ? parseInt(saved) : 10;
  });
  
  // Custom amount adjustment: Can balance by Amount (Margin USDT) or Percent of Balance
  const [marginUsd, setMarginUsd] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_margin_usd");
    return saved ? parseFloat(saved) : 100;
  });

  const [marginPercent, setMarginPercent] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_margin_percent");
    return saved ? parseFloat(saved) : 10;
  });

  const [stopLoss, setStopLoss] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_stop_loss");
    return saved ? parseFloat(saved) : 64000;
  });

  const [takeProfit, setTakeProfit] = useState<number>(() => {
    const saved = localStorage.getItem("simulator_take_profit");
    return saved ? parseFloat(saved) : 68000;
  });

  // Sync inputs dynamically to LocalStorage
  useEffect(() => {
    localStorage.setItem("simulator_balance", balance.toString());
  }, [balance]);

  useEffect(() => {
    localStorage.setItem("simulator_entry", entryPrice.toString());
  }, [entryPrice]);

  useEffect(() => {
    localStorage.setItem("simulator_direction", direction);
  }, [direction]);

  useEffect(() => {
    localStorage.setItem("simulator_leverage", leverage.toString());
  }, [leverage]);

  useEffect(() => {
    localStorage.setItem("simulator_margin_usd", marginUsd.toString());
  }, [marginUsd]);

  useEffect(() => {
    localStorage.setItem("simulator_margin_percent", marginPercent.toString());
  }, [marginPercent]);

  useEffect(() => {
    localStorage.setItem("simulator_stop_loss", stopLoss.toString());
  }, [stopLoss]);

  useEffect(() => {
    localStorage.setItem("simulator_take_profit", takeProfit.toString());
  }, [takeProfit]);

  // When balance changes, keep margin within limits
  useEffect(() => {
    const updatedMargin = parseFloat(((balance * marginPercent) / 100).toFixed(1));
    if (Math.abs(updatedMargin - marginUsd) > 0.5) {
      setMarginUsd(updatedMargin);
    }
  }, [balance, marginPercent]);

  // Adjust marginUsd directly updates marginPercent
  const handleMarginUsdChange = (val: number) => {
    setMarginUsd(val);
    if (balance > 0) {
      const pct = parseFloat(((val / balance) * 100).toFixed(1));
      setMarginPercent(Math.min(100, Math.max(0, pct)));
    }
  };

  // Adjust marginPercent directly updates marginUsd
  const handleMarginPercentChange = (val: number) => {
    setMarginPercent(val);
    if (balance > 0) {
      const usdOffset = parseFloat(((balance * val) / 100).toFixed(1));
      setMarginUsd(usdOffset);
    }
  };

  // Trigger quick SL/TP helpers based on direction
  const applyQuickRatio = (type: "SL" | "TP", pct: number) => {
    if (type === "SL") {
      const change = entryPrice * (pct / 100);
      const targetSL = direction === "LONG" ? (entryPrice - change) : (entryPrice + change);
      setStopLoss(parseFloat(targetSL.toFixed(1)));
    } else {
      const change = entryPrice * (pct / 100);
      const targetTP = direction === "LONG" ? (entryPrice + change) : (entryPrice - change);
      setTakeProfit(parseFloat(targetTP.toFixed(1)));
    }
  };

  // Real-time trading metrics calculations
  const totalPositionSizeUsd = marginUsd * leverage;
  const positionSizeCrypto = entryPrice > 0 ? totalPositionSizeUsd / entryPrice : 0;

  // Stop loss percentage change
  const slDistPercent = entryPrice > 0 ? (Math.abs(stopLoss - entryPrice) / entryPrice) * 100 : 0;
  // Take profit percentage change
  const tpDistPercent = entryPrice > 0 ? (Math.abs(takeProfit - entryPrice) / entryPrice) * 100 : 0;

  // Profit and Loss calculations
  let rawProfitUsd = 0;
  let rawLossUsd = 0;

  if (direction === "LONG") {
    rawProfitUsd = (takeProfit - entryPrice) * positionSizeCrypto;
    rawLossUsd = (entryPrice - stopLoss) * positionSizeCrypto;
  } else {
    rawProfitUsd = (entryPrice - takeProfit) * positionSizeCrypto;
    rawLossUsd = (stopLoss - entryPrice) * positionSizeCrypto;
  }

  const roiProfitPercent = marginUsd > 0 ? (rawProfitUsd / marginUsd) * 100 : 0;
  const roiLossPercent = marginUsd > 0 ? (rawLossUsd / marginUsd) * 100 : 0;

  // Approximate Liquidation Price
  const mmr = 0.005; // 0.5% Maintenance Margin Rate
  let liquidationPrice = 0;
  if (direction === "LONG") {
    liquidationPrice = entryPrice * (1 - (1 / leverage) + mmr);
  } else {
    liquidationPrice = entryPrice * (1 + (1 / leverage) - mmr);
  }

  // Warnings
  const isLossExceedingMargin = rawLossUsd > marginUsd;
  const isMarginExceedingBalance = marginUsd > balance;
  
  // Check if price steps trigger liquidation before Stop Loss
  const willLiquidateBeforeSL = direction === "LONG" ? (stopLoss <= liquidationPrice) : (stopLoss >= liquidationPrice);

  const riskRewardRatio = rawLossUsd > 0 ? rawProfitUsd / rawLossUsd : 0;

  const applySignalPosition = () => {
    if (!signal) return;
    if (typeof signal.entryPrice === "number") setEntryPrice(signal.entryPrice);
    if (signal.direction === "LONG" || signal.direction === "SHORT") setDirection(signal.direction);
    if (typeof signal.stopLoss === "number") setStopLoss(signal.stopLoss);
    
    const primaryTP = signal.targets && signal.targets.length > 0 
      ? signal.targets[0] 
      : (signal.direction === 'LONG' ? signal.entryPrice * 1.05 : signal.entryPrice * 0.95);
    setTakeProfit(parseFloat(primaryTP.toFixed(1)));
    
    setAppliedPos(true);
    setTimeout(() => setAppliedPos(false), 2000);
  };

  const applyRiskSettings = () => {
    if (typeof futuresCapital === "number" && futuresCapital > 0) {
      setBalance(futuresCapital);
    }
    if (riskParams && typeof riskParams.leverage === "number") {
      setLeverage(riskParams.leverage);
    }
    if (calculatedResults && typeof calculatedResults.requiredMargin === "number" && calculatedResults.requiredMargin > 0) {
      handleMarginUsdChange(parseFloat(calculatedResults.requiredMargin.toFixed(1)));
    }
    
    setAppliedRisk(true);
    setTimeout(() => setAppliedRisk(false), 2000);
  };

  return (
    <div className="bg-[#131722] border border-[#2a2e39] rounded-xl flex flex-col overflow-hidden shadow-lg h-full no-select p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex justify-between items-center border-b border-[#2a2e39]/50 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-blue-600/10 flex items-center justify-center border border-blue-500/20">
            <Scale className="text-[#2962ff] w-4.5 h-4.5" />
          </div>
          <div className="text-right">
            <h2 className="text-xs font-extrabold text-white font-sans leading-none">شبیه‌ساز پیشرفته قراردادهای فیوچرز</h2>
            <span className="text-[9px] text-[#787b86] font-mono uppercase tracking-wider block mt-1">REALTIME FUTURES POSITION SIMULATOR</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-[#0c0d14] px-1.5 py-1 rounded border border-[#2a2e39] text-[9.5px] text-[#787b86] font-mono">
          <Clock size={10} className="animate-spin text-[#089981]" style={{ animationDuration: '4s' }} />
          <span>LIVE UTILS</span>
        </div>
      </div>

      <p className="text-[10px] text-[#828694] leading-relaxed text-right dir-rtl font-sans font-medium">
        در این بخش شرایط مختلف پوزیشن را شبیه‌سازی کنید. با جابجا کردن اسلایدرهای اهرم و مبالغ مارجین، تغییرات سود و ضرر دلاری، درصد بازده سرمایه (ROI) و نقاط خطرناک لیکوئیدی را دقیقاً رصد کنید:
      </p>

      {/* Auto-Apply Integration Buttons */}
      <div className="bg-[#1c2030] border border-dashed border-[#2a2e39] rounded-xl p-3 flex flex-col sm:flex-row gap-3 justify-between items-center text-right dir-rtl">
        <div className="text-right">
          <p className="text-[11px] text-white font-bold font-sans">همگام‌سازی هوشمند با بخش‌های دیگر:</p>
          <p className="text-[9.5px] text-[#828694] mt-0.5 font-sans">می‌توانید با یک کلیک مشخصات سیگنال فعال یا تنظیمات محاسبه‌شده ریسک را به این شبیه‌ساز وارد کنید.</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={applySignalPosition}
            disabled={!signal}
            className={`text-[10px] px-3 py-2 rounded-lg font-bold font-sans flex items-center gap-1.5 transition-all cursor-pointer border ${
              appliedPos 
                ? "bg-emerald-500/10 border-emerald-500 text-emerald-400" 
                : "bg-[#131722] border-[#2a2e39] text-[#2962ff] hover:bg-[#2962ff]/5 hover:text-[#2962ff]"
            } disabled:opacity-40 disabled:pointer-events-none`}
          >
            <Download size={12} className={appliedPos ? "animate-bounce" : ""} />
            <span>{appliedPos ? "مشخصات سیگنال اعمال شد ✓" : "اعمال مشخصات سیگنال فعلی"}</span>
          </button>

          <button
            type="button"
            onClick={applyRiskSettings}
            disabled={!riskParams}
            className={`text-[10px] px-3 py-2 rounded-lg font-bold font-sans flex items-center gap-1.5 transition-all cursor-pointer border ${
              appliedRisk 
                ? "bg-emerald-500/10 border-emerald-500 text-emerald-400" 
                : "bg-[#131722] border-[#2a2e39] text-indigo-400 hover:bg-indigo-300/[0.04] hover:text-indigo-300"
            } disabled:opacity-40 disabled:pointer-events-none`}
          >
            <ArrowRightLeft size={12} className={appliedRisk ? "animate-spin" : ""} />
            <span>{appliedRisk ? "تنظیمات ریسک اعمال شد ✓" : "اعمال تنظیمات ریسک و سرمایه"}</span>
          </button>
        </div>
      </div>

      {/* Main Form Fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Left Control Column (Inputs & Sliders) */}
        <div className="space-y-4 text-right dir-rtl">
          
          {/* Section 1: Capital & Direction */}
          <div className="bg-[#1c2030] border border-[#2a2e39]/80 rounded-xl p-3.5 space-y-3">
            <h3 className="text-[10px] text-white font-bold font-sans border-b border-[#2a2e39]/40 pb-1.5 flex items-center justify-between">
              <span>۱. سرمایه حساب و جهت معامله</span>
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#131722] border border-[#2a2e39] p-2 rounded-lg space-y-1">
                <span className="text-[9px] text-[#828694] block text-right">موجودی/بالانس حساب (USD)</span>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#828694] font-mono">$</span>
                  <DecimalInput
                    id="sim-balance-input"
                    value={balance}
                    onValueChange={(val) => setBalance(Math.max(0.1, val))}
                    className="bg-transparent border-none text-right text-sm font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                    placeholder="1000"
                  />
                </div>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-2 rounded-lg space-y-1">
                <span className="text-[9px] text-[#828694] block text-right">قیمت ورود (Entry Price)</span>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#828694] font-mono">USD</span>
                  <DecimalInput
                    id="sim-entry-input"
                    value={entryPrice}
                    onValueChange={(val) => setEntryPrice(Math.max(0.1, val))}
                    className="bg-transparent border-none text-right text-sm font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                    placeholder="65000"
                  />
                </div>
              </div>
            </div>

            {/* Side Switch Buttons */}
            <div className="grid grid-cols-2 gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  setDirection("SHORT");
                  // Adjust SL and TP smartly to short direction
                  if (stopLoss < entryPrice) setStopLoss(parseFloat((entryPrice * 1.05).toFixed(1)));
                  if (takeProfit > entryPrice) setTakeProfit(parseFloat((entryPrice * 0.90).toFixed(1)));
                }}
                className={`py-2 rounded-lg border text-xs font-bold font-sans transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  direction === "SHORT"
                    ? "bg-[#f23645]/15 border-[#f23645] text-[#f23645]"
                    : "bg-[#131722] border-[#2a2e39] text-[#787b86] hover:bg-[#1a1e2a]"
                }`}
              >
                <TrendingDown size={14} />
                <span>فروش / SHORT</span>
              </button>
              
              <button
                type="button"
                onClick={() => {
                  setDirection("LONG");
                  // Adjust SL and TP smartly to long direction
                  if (stopLoss > entryPrice) setStopLoss(parseFloat((entryPrice * 0.95).toFixed(1)));
                  if (takeProfit < entryPrice) setTakeProfit(parseFloat((entryPrice * 1.10).toFixed(1)));
                }}
                className={`py-2 rounded-lg border text-xs font-bold font-sans transition flex items-center justify-center gap-1.5 cursor-pointer ${
                  direction === "LONG"
                    ? "bg-[#089981]/15 border-[#089981] text-[#089981]"
                    : "bg-[#131722] border-[#2a2e39] text-[#787b86] hover:bg-[#1a1e2a]"
                }`}
              >
                <TrendingUp size={14} />
                <span>خرید / LONG</span>
              </button>
            </div>
          </div>

          {/* Section 2: Leverage and Trade Margin Controls */}
          <div className="bg-[#1c2030] border border-[#2a2e39]/80 rounded-xl p-3.5 space-y-3">
            <h3 className="text-[10px] text-white font-bold font-sans border-b border-[#2a2e39]/40 pb-1.5 flex items-center justify-between">
              <span>۲. تنظیم اهرم و مارجین درگیر (اندازه موقعیت)</span>
              <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />
            </h3>

            {/* Custom Sliders: Leverage */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] text-[#828694] font-sans">اسکرول اهرم معامله (Leverage):</span>
                <span className="font-mono text-white font-bold bg-[#131722] px-2 py-0.5 rounded border border-[#2a2e39]">
                  {leverage}x
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="125"
                step="1"
                value={leverage}
                onChange={(e) => setLeverage(parseInt(e.target.value))}
                className="w-full h-1.5 rounded-lg bg-[#131722] outline-none appearance-none cursor-pointer accent-[#2962ff]"
              />
              <div className="flex justify-between text-[8px] font-mono text-[#4c525e]">
                <span>1x</span>
                <span>25x</span>
                <span>50x</span>
                <span>75x</span>
                <span>100x</span>
                <span>125x</span>
              </div>
            </div>

            {/* Custom Sliders: Amount / Margin */}
            <div className="space-y-2 mt-1">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] text-[#828694] font-sans">اسکرول مارجین درگیر (Margin):</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs text-white font-bold bg-[#131722] px-2 py-0.5 rounded border border-[#2a2e39]">
                    ${marginUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  </span>
                  <span className="font-mono text-[10px] text-[#2962ff] bg-[#2962ff]/10 px-1.5 py-0.5 rounded font-extrabold">
                    {marginPercent}%
                  </span>
                </div>
              </div>
              
              {/* Range input slider */}
              <input
                type="range"
                min="1"
                max="100"
                step="1"
                value={marginPercent}
                onChange={(e) => handleMarginPercentChange(parseInt(e.target.value))}
                className="w-full h-1.5 rounded-lg bg-[#131722] outline-none appearance-none cursor-pointer accent-[#089981]"
              />
              <div className="flex justify-between text-[8px] font-mono text-[#4c525e]">
                <span>0%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>

            {/* Manual Numeric Inputs for strict precision */}
            <div className="grid grid-cols-2 gap-2 mt-2 pt-1.5 border-t border-[#2a2e39]/30">
              <div className="bg-[#131722] border border-[#2a2e39] p-1.5 rounded-lg text-right">
                <span className="text-[8px] text-[#828694] block">مارجین دلاری مستقیم (USDT)</span>
                <DecimalInput
                  id="sim-margin-usd"
                  value={marginUsd}
                  onValueChange={handleMarginUsdChange}
                  className="bg-transparent border-none text-right text-xs font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                  placeholder="100"
                  onBlur={() => {
                    const clean = Math.max(1, Math.min(balance * 20, marginUsd));
                    handleMarginUsdChange(clean);
                  }}
                />
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-1.5 rounded-lg text-right">
                <span className="text-[8px] text-[#828694] block">درصد از موجودی حساب (%)</span>
                <DecimalInput
                  id="sim-margin-percentage"
                  value={marginPercent}
                  onValueChange={handleMarginPercentChange}
                  className="bg-transparent border-none text-right text-xs font-mono text-[#089981] font-bold focus:ring-0 outline-none w-full p-0"
                  placeholder="10"
                  onBlur={() => {
                    const clean = Math.max(0.1, Math.min(100, marginPercent));
                    handleMarginPercentChange(clean);
                  }}
                />
              </div>
            </div>
          </div>

          {/* Section 3: Stop-Loss & Take-Profit Targets */}
          <div className="bg-[#1c2030] border border-[#2a2e39]/80 rounded-xl p-3.5 space-y-3">
            <h3 className="text-[10px] text-white font-bold font-sans border-b border-[#2a2e39]/40 pb-1.5 flex items-center justify-between">
              <span>۳. تعیین حد ضرر و حد سود</span>
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#131722] border border-[#2a2e39] p-2 rounded-lg space-y-1">
                <span className="text-[9px] text-[#f23645] font-sans font-bold flex items-center gap-1">
                  <span>حد ضرر (Stop Loss)</span>
                  <span className="w-1 h-1 rounded-full bg-[#f23645]" />
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[#828694] font-mono">USD</span>
                  <DecimalInput
                    id="sim-sl-input"
                    value={stopLoss}
                    onValueChange={(val) => setStopLoss(Math.max(0.1, val))}
                    className="bg-transparent border-none text-right text-xs font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                    placeholder="64000"
                  />
                </div>
                <div className="flex gap-1 justify-end pt-1">
                  {[1, 2, 5].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyQuickRatio("SL", pct)}
                      className="text-[8px] px-1 py-0.5 rounded bg-[#f23645]/10 text-rose-400 hover:bg-[#f23645]/20 font-mono transition cursor-pointer"
                    >
                      {pct}%
                    </button>
                  ))}
                  <span className="text-[8px] text-[#787b86] font-sans pr-1 self-center">کمک‌سریع</span>
                </div>
              </div>

              <div className="bg-[#131722] border border-[#2a2e39] p-2 rounded-lg space-y-1">
                <span className="text-[9px] text-[#089981] font-sans font-bold flex items-center gap-1">
                  <span>حد سود (Take Profit)</span>
                  <span className="w-1 h-1 rounded-full bg-[#089981]" />
                </span>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[#828694] font-mono">USD</span>
                  <DecimalInput
                    id="sim-tp-input"
                    value={takeProfit}
                    onValueChange={(val) => setTakeProfit(Math.max(0.1, val))}
                    className="bg-transparent border-none text-right text-xs font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                    placeholder="68000"
                  />
                </div>
                <div className="flex gap-1 justify-end pt-1">
                  {[2, 5, 10].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyQuickRatio("TP", pct)}
                      className="text-[8px] px-1 py-0.5 rounded bg-[#089981]/10 text-emerald-400 hover:bg-[#089981]/20 font-mono transition cursor-pointer"
                    >
                      {pct}%
                    </button>
                  ))}
                  <span className="text-[8px] text-[#787b86] font-sans pr-1 self-center">کمک‌سریع</span>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Right Output Column (Calculations, Warnings & Status Visualizers) */}
        <div className="space-y-4">
          
          {/* Main Simulated Trade Output Card */}
          <div className="bg-gradient-to-b from-[#1c2030] to-[#131722] border border-[#2a2e39] rounded-xl p-4 flex flex-col justify-between space-y-4">
            <div className="flex justify-between items-center pb-2.5 border-b border-[#2a2e39]/50">
              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                direction === "LONG" ? "bg-[#089981]/10 text-[#089981]" : "bg-[#f23645]/10 text-[#f23645]"
              }`}>
                {direction === "LONG" ? "LONG POSITION" : "SHORT POSITION"}
              </span>
              <span className="text-[10px] text-[#828694] font-sans font-medium text-right">خروجی و حسابرسی شبیه‌ساز</span>
            </div>

            {/* Core Outputs with elegant grid */}
            <div className="grid grid-cols-2 gap-3 text-right">
              
              <div className="bg-[#0c0d14]/70 p-2.5 rounded-lg border border-[#2a2e39]/50 space-y-0.5">
                <span className="text-[9px] text-[#828694] block font-sans">حجم کل موقعیت (USD Size)</span>
                <span className="text-sm font-mono text-white font-black">${totalPositionSizeUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span>
                <span className="text-[8.5px] text-[#828694] block font-mono">({positionSizeCrypto.toLocaleString(undefined, { maximumFractionDigits: 5 })} Crypto)</span>
              </div>

              <div className="bg-[#0c0d14]/70 p-2.5 rounded-lg border border-[#2a2e39]/50 space-y-0.5">
                <span className="text-[9px] text-[#828694] block font-sans">مارجین مورد نیاز اصلی</span>
                <span className={`text-sm font-mono font-black ${isMarginExceedingBalance ? "text-[#f23645]" : "text-[#2962ff]"}`}>
                  ${marginUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </span>
                <span className="text-[8.5px] text-[#828694] block font-sans">({marginPercent}% از کل موجودی)</span>
              </div>

              <div className="bg-[#0c0d14]/70 p-2.5 rounded-lg border border-[#2a2e39]/50 space-y-1.5">
                <div className="flex items-center justify-between flex-row-reverse">
                  <span className="text-[9px] text-[#828694] font-sans">مجموع ضرر در صورت SL</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f23645]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-mono text-[#f23645] font-black">${rawLossUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
                  <div className="text-[8.5px] text-[#f23645] font-mono font-bold flex flex-row-reverse justify-between">
                    <span>ROI:</span>
                    <span>-{roiLossPercent.toFixed(1)}%</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#0c0d14]/70 p-2.5 rounded-lg border border-[#2a2e39]/50 space-y-1.5">
                <div className="flex items-center justify-between flex-row-reverse">
                  <span className="text-[9px] text-[#828694] font-sans">مجموع سود در صورت TP</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-sm font-mono text-[#089981] font-black">+${rawProfitUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}</div>
                  <div className="text-[8.5px] text-[#089981] font-mono font-bold flex flex-row-reverse justify-between">
                    <span>ROI:</span>
                    <span>+{roiProfitPercent.toFixed(1)}%</span>
                  </div>
                </div>
              </div>

            </div>

            {/* Trade statistics and performance ratio */}
            <div className="bg-[#131722] border border-[#2a2e39] p-3 rounded-xl flex flex-row justify-between items-center text-xs text-right text-white">
              <div className="flex items-center gap-1 bg-[#2962ff]/10 border border-[#2962ff]/20 px-2 py-1 rounded">
                <span className="font-mono text-[10px] font-black text-[#2962ff]">1 : {riskRewardRatio.toFixed(2)}</span>
                <span className="text-[9px] text-[#828694] font-sans">نسبت R:R</span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[9.5px] text-[#828694] font-sans">میزان فاصله ورود تا استاپ:</span>
                <span className="font-mono text-[11px] font-bold text-[#f23645] mt-0.5">{slDistPercent.toFixed(2)}% (بدون لوریج)</span>
              </div>
              <div className="flex flex-col text-right">
                <span className="text-[9.5px] text-[#828694] font-sans">فاصله ورود تا حد سود:</span>
                <span className="font-mono text-[11px] font-bold text-[#089981] mt-0.5">{tpDistPercent.toFixed(2)}% (بدون لوریج)</span>
              </div>
            </div>

            {/* Approximate Liquidation Price Indicator with visual progress bar indicator */}
            <div className="bg-[#0c0d14]/80 p-3 rounded-lg border border-[#f23645]/15 space-y-2 text-right dir-rtl">
              <div className="flex justify-between items-center text-xs">
                <span className="text-[10px] text-[#aeafb4] font-sans font-medium flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f23645] animate-ping" />
                  <span>قیمت لیکوئیدی تقریبی (Liquidation Price):</span>
                </span>
                <span className="font-mono text-[#f23645] font-black text-sm bg-[#f23645]/10 px-2 py-0.5 rounded border border-[#f23645]/20">
                  ${liquidationPrice.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </span>
              </div>
              <p className="text-[9.5px] text-[#828694] leading-relaxed font-sans">
                توجه: این قیمت براساس موجودی مارجین مجزا (Isolated) و کارمزد نگهداری استاندارد محاسبه شده است. در صورت نوسان ناگهانی پیش از استاپ شما، پوزیشن منحل خواهد شد.
              </p>
            </div>

            {/* Multi-scenario output states analysis - Account balance on outcomes */}
            <div className="bg-[#1c2030]/40 p-3 rounded-lg border border-[#2a2e39]/50 text-right dir-rtl text-[9.5px] space-y-2">
              <div className="text-white font-bold font-sans border-b border-[#2a2e39]/30 pb-1 flex items-center gap-1 shadow-sm">
                <Zap size={11} className="text-indigo-400" />
                <span>بررسی وضعیت نهایی بالانس حساب (Account Outcomes):</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#828694]">سرمایه فعلی:</span>
                <span className="font-mono text-white font-bold">${balance.toFixed(1)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#828694] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
                  <span>سرمایه نهایی در صورت رسیدن به تارگت (TP):</span>
                </span>
                <span className="font-mono text-[#089981] font-black text-xs">
                  ${(balance + rawProfitUsd).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#828694] flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f23645]" />
                  <span>سرمایه نهایی در صورت خوردن استاپ لاس (SL):</span>
                </span>
                <span className="font-mono text-[#f23645] font-black text-xs">
                  ${Math.max(0, balance - rawLossUsd).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </span>
              </div>
            </div>

            {/* Smart Risk Analysis & Red Alerts */}
            {isMarginExceedingBalance && (
              <div className="p-3 bg-[#f23645]/10 border border-[#f23645]/30 rounded-lg text-right dir-rtl space-y-1">
                <div className="flex items-center gap-1.5 text-[#f23645] text-[10.5px] font-bold font-sans">
                  <AlertTriangle size={13} />
                  <span>خطای مهلک مارجین (Insufficient margin)</span>
                </div>
                <p className="text-[9.5px] text-[#aeafb4] leading-relaxed">
                  مبلغ مارجین پوزیشن (${marginUsd}) بیشتر از کل بالانس حساب شما (${balance}) است! شما نمی‌توانید این موقعیت را باز کنید. لطفاً اسلایدر مارجین را کاهش دهید یا موجودی بالانس را افزایش دهید.
                </p>
              </div>
            )}

            {willLiquidateBeforeSL && !isMarginExceedingBalance && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-right dir-rtl space-y-1">
                <div className="flex items-center gap-1.5 text-amber-500 text-[10.5px] font-bold font-sans">
                  <AlertTriangle size={13} />
                  <span>هشدار قطعی لیکوئیدی پیش از استاپ شما! 🔴</span>
                </div>
                <p className="text-[9.5px] text-[#aeafb4] leading-relaxed">
                  به علت اهرم بالا ({leverage}x)، قیمت لیکوئیدی شما ({liquidationPrice.toLocaleString()}) بسیار نزدیکتر از نقطه استاپ لاس ({stopLoss.toLocaleString()}) است. در سناریوی منفی، <strong>کل مارجین شما حتما پیش از استاپ لاس سوخت خواهد شد (لیکوئید زودرس)!</strong>
                </p>
                <div className="text-[9px] text-amber-400 font-bold leading-normal pt-0.5">
                  💡 راه‌حل: کاهش سرعت لیکوئیدی با پایین آوردن لوریج (مثلاً {Math.floor(80 / slDistPercent)}x یا کمتر) یا تنگ‌تر کردن فاصله استاپ لاس به نقطه ورود.
                </div>
              </div>
            )}

            {isLossExceedingMargin && !willLiquidateBeforeSL && !isMarginExceedingBalance && (
              <div className="p-2.5 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-right dir-rtl text-[9px] text-[#aeafb4] leading-normal font-sans">
                ⚠️ ضرر محاسباتی استاپ لاس ({rawLossUsd.toFixed(1)}$) از کل مارجین اختصاص داده شده ({marginUsd.toFixed(1)}$) بیشتر است! در مارجین مجزا صرافی، معامله شما دقیقا در قیمت لیکوئیدی بسته می‌شود و ضرر شما محدود به همان مارجین به عنوان فاند منفی خواهد شد.
              </div>
            )}

            {!isMarginExceedingBalance && !willLiquidateBeforeSL && !isLossExceedingMargin && (
              <div className="p-3 bg-[#089981]/10 border border-[#089981]/30 rounded-lg text-right dir-rtl space-y-1">
                <div className="flex items-center gap-1.5 text-[#089981] text-[10.5px] font-bold font-sans">
                  <CheckCircle2 size={13} />
                  <span>پوزیشن متعادل و مهندسی شده است 🛡️</span>
                </div>
                <p className="text-[9.5px] text-[#aeafb4] leading-relaxed">
                  حدضرر شما به درستی خارج از محوطه لیکوئید قرار دارد. ریسک حساب مهار شده است و در صورت حرکت بازار به سمت مخالف، تنها ضرر از پیش تعیین شده از بالانس کسر خواهد شد و لیکوئید رخ نمی‌دهد.
                </p>
              </div>
            )}

          </div>

        </div>

      </div>

    </div>
  );
}
