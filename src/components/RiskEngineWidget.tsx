/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import DecimalInput from "./DecimalInput";
import { RiskParams, CalculatedResults, RiskMode, SignalData } from "../types";
import { getApiUrl } from "../utils/api";
import { 
  AlertTriangle, ShieldCheck, Info, Sparkles, RefreshCcw, 
  Star, ArrowUpRight, Activity, Check, AlertCircle, RefreshCw, ListChecks, Zap, CheckCircle2
} from "lucide-react";

interface RiskEngineWidgetProps {
  signal: SignalData;
  params: RiskParams;
  results: CalculatedResults;
  onParamsChange: (updater: (prev: RiskParams) => RiskParams) => void;
  onRecalculate?: () => void;
  totalCapital: number;
  onCapitalChange: (cap: number) => void;
  futuresCapital: number;
  onFuturesCapitalChange: (cap: number) => void;
}

export default function RiskEngineWidget({
  signal,
  params,
  results,
  onParamsChange,
  onRecalculate,
  totalCapital,
  onCapitalChange,
  futuresCapital,
  onFuturesCapitalChange,
}: RiskEngineWidgetProps) {
  
  // AI Suggestions states
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<{
    suggestions: Array<{
      id: string;
      title: string;
      englishTitle: string;
      description: string;
      leverage: number;
      marginUsd: number;
      liqPriceEst: number;
      riskLevel: number;
    }>;
    bestPickId: string;
    rationale: string;
    realGuide?: string[];
    optimalGuide?: string[];
    _usedProvider?: {
      id: string;
      name: string;
      provider: string;
      model: string;
    };
  } | null>(null);

  // Handlers
  const [transferAmount, setTransferAmount] = useState<string>('');

  // Liquidation Rescue States
  const [rescueTab, setRescueTab] = useState<"APP" | "AI">("APP");
  const [selectedAppFix, setSelectedAppFix] = useState<number | null>(null);
  const [aiRescueLoading, setAiRescueLoading] = useState(false);
  const [aiRescueResult, setAiRescueResult] = useState<any | null>(null);
  const [aiRescueError, setAiRescueError] = useState<string | null>(null);

  const handleTransfer = () => {
    const amount = parseFloat(transferAmount);
    if (!isNaN(amount) && amount > 0 && amount <= totalCapital) {
      onCapitalChange(totalCapital - amount);
      onFuturesCapitalChange(futuresCapital + amount);
      setTransferAmount('');
    }
  };

  const handleModeChange = (mode: RiskMode) => {
    onParamsChange((prev) => ({ ...prev, riskMode: mode }));
  };

  const handlePercentChange = (val: number) => {
    onParamsChange((prev) => ({ ...prev, riskPercent: val }));
  };

  const handleFixedUsdChange = (val: number) => {
    onParamsChange((prev) => ({ ...prev, riskFixedUsd: val }));
  };

  const handleLeverageChange = (val: number) => {
    onParamsChange((prev) => ({ ...prev, leverage: val, autoLeverageMode: 'NONE' }));
  };

  const handleMarginTypeChange = (type: 'ISOLATED' | 'CROSS') => {
    onParamsChange((prev) => ({ ...prev, marginType: type }));
  };

  const handleFeePresetChange = (presetId: string) => {
    const defaultPresets = [
      { id: "BINANCE_TAKER", open: 0.05, close: 0.05 },
      { id: "BINANCE_MAKER", open: 0.02, close: 0.02 },
      { id: "BYBIT_TAKER", open: 0.055, close: 0.055 },
      { id: "BINGX_TAKER", open: 0.05, close: 0.05 },
      { id: "COINEX_TAKER", open: 0.05, close: 0.05 },
      { id: "MANUAL", open: params.feeRateOpen || 0.05, close: params.feeRateClose || 0.05 }
    ];
    const found = defaultPresets.find(p => p.id === presetId);
    if (found) {
      onParamsChange((prev) => ({
        ...prev,
        feePreset: presetId,
        feeRateOpen: found.open,
        feeRateClose: found.close
      }));
    }
  };

  const handleFeeRateOpenChange = (val: number) => {
    onParamsChange((prev) => ({
      ...prev,
      feeRateOpen: val,
      feePreset: "MANUAL"
    }));
  };

  const handleFeeRateCloseChange = (val: number) => {
    onParamsChange((prev) => ({
      ...prev,
      feeRateClose: val,
      feePreset: "MANUAL"
    }));
  };

  const clientSideCleanAndParseJson = (text: string) => {
    try {
      if (!text) return null;
      let cl = text.replace(/```json/g, "").replace(/```/g, "").trim();
      return JSON.parse(cl);
    } catch (e) {
      console.error("Client JSON parse error:", e);
      return null;
    }
  };

  const handleAiRescue = async () => {
    if (aiRescueLoading) return;
    setAiRescueLoading(true);
    setAiRescueError(null);
    setAiRescueResult(null);

    let savedProviders = [];
    try {
      const saved = localStorage.getItem("futures_capital_ai_providers_v2");
      if (saved) savedProviders = JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    
    const tradeParamsForAi = {
      coin: signal.coin || "BNB",
      direction: signal.direction || "LONG",
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      stopLossPercentage: results.stopLossPercentage,
      totalCapital: futuresCapital,
      positionSizeUsd: results.positionSizeUsd,
      actualRiskUsd: results.actualRiskUsd,
    };

    let fallbackToBackend = true;
    if (savedProviders && savedProviders.length > 0) {
      const activeProviders = savedProviders
        .filter((p: any) => p.isActive)
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));

      if (activeProviders.length > 0) {
        for (const providerConfig of activeProviders) {
          try {
             const rescueData = await clientSideExecuteProviderSuggestLeverage(providerConfig, tradeParamsForAi, "RESCUE");
             if (!rescueData || !rescueData.suggestions || !Array.isArray(rescueData.suggestions)) {
               throw new Error("Invalid AI Rescue format");
             }
             setAiRescueResult({ ...rescueData, _usedProvider: providerConfig });
             fallbackToBackend = false;
             break;
          } catch(e: any) {
             console.error("AI Rescue Error:", e);
             // proceed to next provider
          }
        }
      }
    }

    if (fallbackToBackend) {
      try {
        const response = await fetch(getApiUrl("/api/suggest-rescue"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tradeDetails: tradeParamsForAi,
            providers: savedProviders,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "خطای ارتباط با سرور");
        }
        if (!data.suggestions || !Array.isArray(data.suggestions)) {
          throw new Error("پاسخ دریافتی از هوش مصنوعی نامعتبر است. فرمت صحیح بازگردانده نشد. لطفاً دوباره تلاش کنید.");
        }
        setAiRescueResult(data);
      } catch (err: any) {
        setAiRescueError(err.message || "خطا در دریافت پیشنهاد نجات هوش مصنوعی.");
      }
    }
    
    setAiRescueLoading(false);
  }

  const clientSideExecuteProviderSuggestLeverage = async (providerConfig: any, tradeDetails: any, mode: "SUGGEST"|"RESCUE" = "SUGGEST"): Promise<any> => {
    const { provider, model, apiKey, apiBaseUrl } = providerConfig;
    const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;

    const baseUrl = apiBaseUrl && apiBaseUrl.startsWith('//') ? `https:${apiBaseUrl}` : apiBaseUrl;

    const promptSuggest = `
      Analyze the following cryptocurrency futures trade parameters and propose Leverage and Margin allocation strategies.

      Trade Setup:
      - Coin Symbol or Name: ${coin || 'Unknown'}
      - Trade Direction: ${direction || 'LONG'}
      - Entry Price: $${entryPrice}
      - Stop Loss Price: $${stopLoss}
      - Stop Loss Percentage Distance: ${stopLossPercentage}%
      - Current Futures Capital: $${totalCapital}
      - Calculated Position Size (USD): $${positionSizeUsd}
      - Maximum Risk Loss Amount (USD): $${actualRiskUsd}

      Context Constraints & "All-in" Scenarios:
      1. If the Risk amount ($${actualRiskUsd}) equals or is very close to the Futures Capital ($${totalCapital}), the user is effectively doing a "100% risk / full liquidation" strategy. In your Aggressive/Tactical option, suggest a leverage where the Required Margin fits within the Futures Capital, meaning Liquidation Price will act similarly to the Stop Loss.
      2. If Required Margin (Position Size / Leverage) is greater than Futures Capital, the trade is IMPOSSIBLE as setup. You MUST suggest a higher leverage so the margin falls below $${totalCapital}.

      You MUST return a schema-compliant JSON format containing exactly these fields:
      - "suggestions": An array of exactly 3 objects (one for Conservative/کم ریسک, one for Balanced/متعادل, and one for Aggressive/پرریسک). Each object must look like:
        {
          "id": "CONSERVATIVE" | "BALANCED" | "TACTICAL",
          "title": "فارسی",
          "englishTitle": "English",
          "description": "Short explanation in Persian clarifying why this leverage is suited for current setup",
          "leverage": number,
          "marginUsd": number,
          "liqPriceEst": number,
          "riskLevel": number
        }
      - "bestPickId": string,
      - "rationale": "Explanation in standard polite Persian detailing why this option is best."
      - "realGuide": An array of strings (max 5). A step-by-step Persian guide based purely on their CURRENT Futures Capital ($${totalCapital}). Explain EXACTLY what to do in reality right now. If Risk ($${actualRiskUsd}) > Futures Capital, tell them "با موجودی فعلی امکان‌پذیر نیست" و explain why. If Risk equals Futures Capital (100%), explain how to go all-in (with max leverage so margin matches capital and liquidation matches stop loss).
      - "optimalGuide": An array of strings (max 5). A step-by-step Persian guide for the OPTIMAL logical scenario. E.g., "اگر بتوانید X دلار به فیوچرز منتقل کنید، می‌توانید با اهرم Y به صورت ایمن معامله کنید..." giving them the healthiest mathematical advice for this setup.
    `;

    const promptRescue = `
      FATAL TRADE ERROR: The user's trade setup results in a Liquidation Price that activates BEFORE their Stop Loss. This means they will lose their entire capital maliciously.
      Provide exactly 3 diverse Rescue Strategies (راه‌کار نجات) to fix this.
      
      Trade Setup:
      - Direction: ${direction}
      - Entry: $${entryPrice}
      - Stop Loss: $${stopLoss} (Distance: ${stopLossPercentage}%)
      - Current Risk: $${actualRiskUsd}
      - Available Capital: $${totalCapital}
      
      You MUST return a JSON matching this exact schema:
      {
         "suggestions": [
            {
               "id": "LOWER_LEVERAGE" | "LOWER_RISK" | "ADD_FUNDS",
               "title": "عنوان فارسی (مثلا کاهش اهرم)",
               "englishTitle": "English Title",
               "description": "Persian explanation of the fix",
               "leverage": number, 
               "marginUsd": number,
               "liqPriceEst": number,
               "riskLevel": number
            }
         ],
         "bestPickId": "LOWER_LEVERAGE",
         "rationale": "Best explanation to fix current state",
         "realGuide": ["Step 1", "Step 2", "Step 3 (Guide to execute this specific fix in the exchange)"]
      }
    `;

    const finalPrompt = mode === "RESCUE" ? promptRescue : promptSuggest;

    if (provider === "gemini") {
      if (!apiKey) throw new Error("کلید تنظیم نشده است");
      const actualModel = model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${actualModel}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: finalPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json"
          }
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Google API Error ${response.status}: ${errText}`);
      }
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error("پاسخ متنی خالی از گوگل وب‌سرویس");
      return clientSideCleanAndParseJson(text);

    } else if (provider === "openai" || provider === "groq" || provider === "deepseek" || provider === "custom") {
      let url = "";
      if (provider === "openai") url = "https://api.openai.com/v1/chat/completions";
      else if (provider === "groq") url = "https://api.groq.com/openai/v1/chat/completions";
      else if (provider === "deepseek") url = baseUrl || "https://api.deepseek.com/v1/chat/completions";
      else url = baseUrl || "https://api.openai.com/v1/chat/completions";

      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "You MUST return standard pure JSON matching the requested schema. No conversational prose." },
            { role: "user", content: finalPrompt }
          ],
          temperature: 0.1,
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Provider API failed with status ${response.status}: ${errorText.substring(0, 150)}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("Empty completion returned from Custom OpenAI-compatible API");
      return clientSideCleanAndParseJson(content);

    } else if (provider === "anthropic") {
      if (!apiKey) throw new Error("کلید تنظیم نشده است");
      const url = "https://api.anthropic.com/v1/messages";
      const headers: Record<string, string> = {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      };

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: model || "claude-3-5-sonnet-20241022",
          max_tokens: 1800,
          messages: [
            { role: "user", content: finalPrompt + "\nRemember: Output only raw JSON." }
          ]
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Anthropic API failed with status ${response.status}: ${errorText.substring(0, 150)}`);
      }

      const data = await response.json();
      const content = data.content?.[0]?.text;
      if (!content) throw new Error("Empty response returned from Anthropic");
      return clientSideCleanAndParseJson(content);
    } else {
      throw new Error(`سرویس‌دهنده پشتیبانی نشده: ${provider}`);
    }
  };

  const fetchAISuggestions = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);

    // Read active key configurations directly from localstorage
    let savedProviders = [];
    try {
      const saved = localStorage.getItem("futures_capital_ai_providers_v2");
      if (saved) {
        savedProviders = JSON.parse(saved);
      }
    } catch (e) {
      console.error("Failed to parse providers list from localStorage:", e);
    }
    
    const tradeParamsForAi = {
      coin: signal.coin || "BNB",
      direction: signal.direction || "LONG",
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss,
      stopLossPercentage: results.stopLossPercentage,
      totalCapital: futuresCapital,
      positionSizeUsd: results.positionSizeUsd,
      actualRiskUsd: results.actualRiskUsd,
    };

    // Client-side execution loop (bypasses CORS/proxy sandbox)
    if (savedProviders && savedProviders.length > 0) {
      const activeProviders = savedProviders
        .filter((p: any) => p.isActive)
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));

      for (const provider of activeProviders) {
        try {
          console.log(`Attempting Client-Side Leverage suggest with: ${provider.name}`);
          const parsedData = await clientSideExecuteProviderSuggestLeverage(provider, tradeParamsForAi);
          
          if (parsedData) {
            setAiResult({
              ...parsedData,
              _usedProvider: {
                name: provider.name,
                model: provider.model,
                provider: provider.provider
              }
            });
            setAiLoading(false);
            return;
          }
        } catch (err: any) {
          console.warn(`Direct client AI Suggestion failed for ${provider.name}:`, err);
        }
      }
    }

    // Fallback: Backend Fetch
    console.log("No client-side AI providers succeeded (or none active). Falling back to backend server endpoint...");
    try {
      const response = await fetch(getApiUrl("/api/suggest-leverage"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tradeDetails: tradeParamsForAi,
          providers: savedProviders,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "خطای ارتباط با هسته منطقی هوش مصنوعی");
      }
      setAiResult(data);
    } catch (err: any) {
      console.error("Leverage suggestion retrieval failure:", err);
      setAiError(err.message || "خطا در پردازش هوشمند استراتژی توسط هوش مصنوعی.");
    } finally {
      setAiLoading(false);
    }
  };

  // Quick select helper values
  const QUICK_PERCENTS = [0.5, 1, 2, 5];
  const QUICK_FIXED = [10, 25, 50, 100];

  const FEE_PRESETS = [
    { id: "BINANCE_TAKER", name: "بایننس / بای‌بیت (Taker 0.05%)", open: 0.05, close: 0.05 },
    { id: "BINANCE_MAKER", name: "بایننس / بای‌بیت (Maker 0.02%)", open: 0.02, close: 0.02 },
    { id: "BYBIT_TAKER", name: "بای‌بیت (Taker 0.055%)", open: 0.055, close: 0.055 },
    { id: "BINGX_TAKER", name: "بینگ‌اکس (Taker 0.05%)", open: 0.05, close: 0.05 },
    { id: "COINEX_TAKER", name: "کوینکس (Taker 0.05%)", open: 0.05, close: 0.05 },
    { id: "MANUAL", name: "تنظیم دستی (Manual)", open: params.feeRateOpen !== undefined ? params.feeRateOpen : 0.05, close: params.feeRateClose !== undefined ? params.feeRateClose : 0.05 },
  ];

  return (
    <div className="bg-[#131722] border border-[#2a2e39] rounded-xl flex flex-col overflow-hidden shadow-lg h-full no-select">
      {/* Widget Header - Action buttons sub-widget */}
      <div className="p-4 bg-[#1c2030]/40 border-b border-[#2a2e39] flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-4 bg-[#2962ff] rounded-md animate-pulse"></div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white font-sans">
            محاسبه و ارزیابی ریسک (Risk Analytics)
          </h2>
        </div>
        <button
          onClick={onRecalculate}
          className="px-3 py-1.5 bg-[#2962ff] hover:bg-[#1e4bd8] text-white text-[10px] rounded-lg font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md active:scale-95"
        >
          <RefreshCcw size={11} />
          <span>محاسبه مجدد</span>
        </button>
      </div>

      <div className="p-4 flex flex-col gap-5 overflow-y-auto flex-1">
        
        {/* موجودی و سرمایه حساب (Portfolio Sizing Setup) */}
        <div className="bg-[#1c2030] border border-[#2a2e39]/80 p-3.5 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-[#828694] uppercase font-sans font-bold">
              موجودی و سرمایه حساب (Portfolio Sizing Setup)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Total Capital */}
            <div className="bg-[#131722] p-2.5 border border-[#2a2e39] rounded-lg">
              <label className="text-[9px] text-[#828694] uppercase font-sans font-semibold block mb-1">
                سرمایه کل (Total)
              </label>
              <div className="flex items-center gap-1">
                <span className="text-slate-500 font-mono text-xs font-bold">$</span>
                <DecimalInput
                  value={totalCapital}
                  onValueChange={onCapitalChange}
                  className="bg-transparent border-none text-xs font-mono font-bold text-white focus:ring-0 outline-none w-full p-0"
                  placeholder="0"
                />
              </div>
            </div>

            {/* Futures Capital */}
            <div className="bg-[#131722] p-2.5 border border-[#2a2e39] rounded-lg shadow-[0_0_8px_rgba(8,153,129,0.15)] relative overflow-hidden">
              <div className="absolute top-0 right-0 w-8 h-8 bg-[#089981]/10 rounded-bl-full pointer-events-none"></div>
              <label className="text-[9px] text-[#089981] uppercase font-sans font-extrabold block mb-1 drop-shadow-md">
                موجودی فیوچرز (Futures)
              </label>
              <div className="flex items-center gap-1 relative z-10">
                <span className="text-slate-500 font-mono text-xs font-bold">$</span>
                <DecimalInput
                  value={futuresCapital}
                  onValueChange={onFuturesCapitalChange}
                  className="bg-transparent border-none text-xs font-mono font-bold text-white focus:ring-0 outline-none w-full p-0"
                  placeholder="0"
                />
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2 mt-1">
            <div className="relative flex-1 bg-[#131722] border border-[#2a2e39] rounded-lg flex items-center h-8">
              <span className="absolute left-2 text-[#828694] text-[10px] font-mono">$</span>
              <input
                type="text"
                inputMode="decimal"
                value={transferAmount}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^-?\d*\.?\d*$/.test(val)) setTransferAmount(val);
                }}
                placeholder="مبلغ انتقال"
                className="w-full h-full bg-transparent border-none text-[10px] font-mono text-center text-white focus:ring-0 outline-none placeholder:font-sans placeholder:text-[#828694]"
              />
            </div>
            <button
              onClick={handleTransfer}
              disabled={!transferAmount || isNaN(parseFloat(transferAmount)) || parseFloat(transferAmount) <= 0 || parseFloat(transferAmount) > totalCapital}
              className="bg-[#2962ff] hover:bg-[#1e4bd8] disabled:bg-[#2a2e39] disabled:text-[#828694] text-white px-3 py-1.5 rounded-lg text-[10px] font-bold font-sans h-8 transition-colors"
            >
              انتقال به فیوچرز ←
            </button>
          </div>
        </div>

        {/* Sub-Widget: Risk Preferences Configuration */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10px] text-[#828694] uppercase font-sans font-bold">
              ۱. انتخاب متد ریسک (Risk Specification Mode)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Mode A: Percent risk */}
            <div
              onClick={() => handleModeChange("PERCENT")}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                params.riskMode === "PERCENT"
                  ? "bg-[#089981]/10 border-[#089981]/50 text-[#d1d4dc] shadow-sm"
                  : "bg-[#1c2030] border-[#2a2e39] opacity-70 hover:opacity-100"
              }`}
            >
              <p className={`text-[10px] font-bold uppercase ${params.riskMode === "PERCENT" ? "text-[#089981]" : "text-[#828694]"}`}>
                ریسک درصدی (Percent Risk)
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <DecimalInput
                  id="risk-percent-input"
                  value={params.riskPercent}
                  onValueChange={handlePercentChange}
                  onBlur={() => {
                    // Safe boundaries normalization on losing focus
                    const valClean = Math.max(0.1, Math.min(100, params.riskPercent || 1));
                    handlePercentChange(valClean);
                  }}
                  disabled={params.riskMode !== "PERCENT"}
                  className="bg-transparent border-none text-2xl font-mono text-white font-bold focus:ring-0 outline-none w-16 p-0"
                  placeholder="0"
                />
                <span className="text-xs opacity-60 font-mono font-bold text-white">%</span>
              </div>
            </div>

            {/* Mode B: Fixed USD value */}
            <div
              onClick={() => handleModeChange("FIXED")}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                params.riskMode === "FIXED"
                  ? "bg-[#089981]/10 border-[#089981]/50 text-[#d1d4dc] shadow-sm"
                  : "bg-[#1c2030] border-[#2a2e39] opacity-70 hover:opacity-100"
              }`}
            >
              <p className={`text-[10px] font-bold uppercase ${params.riskMode === "FIXED" ? "text-[#089981]" : "text-[#828694]"}`}>
                ریسک دلاری ثابت (Fixed USD)
              </p>
              <div className="flex items-baseline gap-1 mt-1">
                <span className="text-sm opacity-60 font-mono font-bold text-white">$</span>
                <DecimalInput
                  id="risk-fixed-usd-input"
                  value={params.riskFixedUsd}
                  onValueChange={handleFixedUsdChange}
                  onBlur={() => {
                    // Safe boundaries normalization on losing focus
                    const valClean = Math.max(1, params.riskFixedUsd || 10);
                    handleFixedUsdChange(valClean);
                  }}
                  disabled={params.riskMode !== "FIXED"}
                  className="bg-transparent border-none text-2xl font-mono text-white font-bold focus:ring-0 outline-none w-20 p-0"
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          {/* Quick selectors row */}
          <div className="flex items-center gap-2 mt-1 px-1">
            <span className="text-[9px] text-[#828694] font-sans font-medium">انتخاب سریع:</span>
            {params.riskMode === "PERCENT"
              ? QUICK_PERCENTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => handlePercentChange(p)}
                    className={`text-[9px] font-mono rounded px-2.5 py-0.5 border cursor-pointer transition ${
                      params.riskPercent === p
                        ? "bg-[#089981]/15 border-[#089981] text-[#089981] font-bold"
                        : "bg-[#131722] border-[#2a2e39] hover:bg-[#1a1e2a] text-[#d1d4dc]"
                    }`}
                  >
                    {p}%
                  </button>
                ))
              : QUICK_FIXED.map((f) => (
                  <button
                    key={f}
                    onClick={() => handleFixedUsdChange(f)}
                    className={`text-[9px] font-mono rounded px-2.5 py-0.5 border cursor-pointer transition ${
                      params.riskFixedUsd === f
                        ? "bg-[#089981]/15 border-[#089981] text-[#089981] font-bold"
                        : "bg-[#131722] border-[#2a2e39] hover:bg-[#1a1e2a] text-[#d1d4dc]"
                    }`}
                  >
                    ${f}
                  </button>
                ))}
          </div>

          {results.stopLossPercentage > 0 && (() => {
            const maxSafeLev = Math.min(125, Math.max(1, Math.floor(1 / ((results.stopLossPercentage / 100) + 0.005))));
            const maxSafeRiskUsd = futuresCapital > 0 ? (futuresCapital * maxSafeLev * (results.stopLossPercentage / 100)) : 0;
            const maxSafeRiskPercent = futuresCapital > 0 ? (maxSafeRiskUsd / futuresCapital) * 100 : 0;
            const currentRisk = results.actualRiskUsd;
            const isOverSafeRisk = currentRisk > maxSafeRiskUsd + 0.05 && futuresCapital > 0;

            return (
              <div className={`p-2.5 rounded-lg border ${isOverSafeRisk ? "border-[#f23645]/40 bg-[#f23645]/10 animate-pulse" : "border-[#089981]/20 bg-[#089981]/5"} text-right dir-rtl space-y-1.5`}>
                <div className="flex justify-between items-center flex-row-reverse text-xs">
                  <div className="flex items-center gap-1.5 text-white font-sans font-bold text-[10.5px]">
                    <span>محاسبه حداکثر ریسک ایمن (سقف مجاز)</span>
                    <ShieldCheck size={14} className={isOverSafeRisk ? "text-[#f23645]" : "text-[#089981]"} />
                  </div>
                  {isOverSafeRisk && (
                    <button
                      type="button"
                      onClick={() => {
                        if (params.riskMode === 'PERCENT') {
                          onParamsChange(prev => ({ ...prev, riskPercent: parseFloat(Math.min(100, maxSafeRiskPercent).toFixed(1)) }));
                        } else {
                          onParamsChange(prev => ({ ...prev, riskFixedUsd: parseFloat(maxSafeRiskUsd.toFixed(1)) }));
                        }
                      }}
                      className="text-[9.5px] bg-[#f23645]/20 hover:bg-[#f23645]/35 text-white font-bold px-2 py-0.5 rounded transition cursor-pointer"
                    >
                      تعدیل خودکار ریسک به حد ایمن 🛡️
                    </button>
                  )}
                </div>
                <div className="flex justify-between items-center text-[10px] text-[#aeafb4] font-sans">
                  <div>
                    حداکثر ریسک ایمن (دلاری): <strong className="text-white font-mono">${maxSafeRiskUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong>
                  </div>
                  <div>
                    حداکثر درصد ریسک ایمن: <strong className="text-white font-mono">{Math.min(100, maxSafeRiskPercent).toLocaleString(undefined, { maximumFractionDigits: 1 })}%</strong>
                  </div>
                </div>
                {isOverSafeRisk && (
                  <p className="text-[9.5px] text-[#f23645] leading-relaxed font-sans font-medium">
                    ⚠️ ریسک فعلی شما ({currentRisk.toFixed(1)}$) بیش از حد ایمن است! به خاطر فاصله حدضرر شما، اگر این معامله را باز کنید، قبل از رسیدن به قیمت استاپ به علت کمبود مارجین لیکوئید خواهید شد.
                  </p>
                )}
              </div>
            );
          })()}
        </div>

        {/* Sub-Widget: Exchange Trading Fees */}
        <div className="bg-[#1c2030] border border-[#2a2e39]/80 p-3.5 rounded-xl space-y-3">
          <div className="flex justify-between items-center flex-row-reverse">
            <div className="flex items-center gap-1.5 flex-row-reverse">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2962ff]" />
              <p className="text-[10px] text-[#d1d4dc] uppercase font-sans font-bold text-right">
                ۱.۵. تنظیم کارمزد صرافی (Exchange Fees)
              </p>
            </div>
            <span className="text-[9px] text-[#828694] font-sans">آنلاین و دستی</span>
          </div>

          <p className="text-[10px] text-[#828694] leading-relaxed text-right dir-rtl font-sans font-medium">
            براساس نوع صرافی یا کارمزد سفارش گذار (Maker / Taker) مدل کارمزد را تنظیم و بصورت تفکیک شده دریافت کنید:
          </p>

          {/* Fee Preset Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-right dir-rtl">
            {FEE_PRESETS.map((preset) => (
              <button
                type="button"
                key={preset.id}
                onClick={() => handleFeePresetChange(preset.id)}
                className={`text-[9.5px] rounded p-2 border transition cursor-pointer flex flex-col justify-between h-10 ${
                  params.feePreset === preset.id
                    ? "bg-[#2962ff]/10 border-[#2962ff] text-white font-bold"
                    : "bg-[#131722] border-[#2a2e39] text-[#828694] hover:bg-[#1a1e2a] hover:text-[#d1d4dc]"
                }`}
              >
                <span className="truncate w-full font-medium font-sans">{preset.name}</span>
                <span className="font-mono text-[8.5px] opacity-70">
                  Open: {preset.open}% / Close: {preset.close}%
                </span>
              </button>
            ))}
          </div>

          {/* Manual Fee inputs */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="bg-[#131722] border border-[#2a2e39] p-2.5 rounded-lg space-y-1">
              <span className="text-[9px] text-[#828694] block text-right">کارمزد خروج / بستن (%)</span>
              <div className="flex items-center justify-end">
                <DecimalInput
                  id="fee-rate-close-input"
                  value={params.feeRateClose}
                  onValueChange={handleFeeRateCloseChange}
                  onBlur={() => {
                    const cleanValue = Math.max(0, Math.min(10, params.feeRateClose || 0.05));
                    handleFeeRateCloseChange(cleanValue);
                  }}
                  className="bg-transparent border-none text-right text-sm font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                  placeholder="0.05"
                />
                <span className="text-[10px] text-[#828694] font-mono ml-1">%</span>
              </div>
            </div>

            <div className="bg-[#131722] border border-[#2a2e39] p-2.5 rounded-lg space-y-1">
              <span className="text-[9px] text-[#828694] block text-right">کارمزد ورود / بازکردن (%)</span>
              <div className="flex items-center justify-end">
                <DecimalInput
                  id="fee-rate-open-input"
                  value={params.feeRateOpen}
                  onValueChange={handleFeeRateOpenChange}
                  onBlur={() => {
                    const cleanValue = Math.max(0, Math.min(10, params.feeRateOpen || 0.05));
                    handleFeeRateOpenChange(cleanValue);
                  }}
                  className="bg-transparent border-none text-right text-sm font-mono text-white font-bold focus:ring-0 outline-none w-full p-0"
                  placeholder="0.05"
                />
                <span className="text-[10px] text-[#828694] font-mono ml-1">%</span>
              </div>
            </div>
          </div>

          {/* Fee estimates real-time summary */}
          {results.positionSizeUsd > 0 && (
            <div className="p-2.5 rounded-lg border border-[#2a2e39] bg-[#131722]/60 text-right dir-rtl space-y-1.5 text-[9.5px]">
              <div className="flex justify-between items-center text-white">
                <span className="font-sans text-[#828694]">سهم کارمزد باز کردن (ورود):</span>
                <span className="font-mono text-[#f23645] font-bold">${results.openFeeUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center text-white">
                <span className="font-sans text-[#828694]">سهم کارمزد بستن (Stop Loss):</span>
                <span className="font-mono text-[#f23645] font-bold">${results.closeFeeStopLossUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              </div>
              <div className="border-t border-[#2a2e39]/50 my-1"></div>
              <div className="flex justify-between items-center text-white">
                <span className="font-sans text-[#828694]">مجموع کارمزد صرافی در استاپ خوردن:</span>
                <span className="font-mono text-[#f23645] font-bold">${(results.openFeeUsd + results.closeFeeStopLossUsd).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between items-center text-white">
                <span className="font-sans text-[#aeafb4]">جمع کل ریسک واقعی (ریسک + کارمزدها):</span>
                <span className="font-mono text-[#f23645] font-extrabold text-xs">
                  ${results.netLossStopLossUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })} (یا {futuresCapital > 0 ? ((results.netLossStopLossUsd / futuresCapital) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 }) : 0}% از مارجین حساب)
                </span>
              </div>
              {results.netLossStopLossUsd > futuresCapital && futuresCapital > 0 && (
                <div className="text-[9px] text-[#f23645] mt-1 bg-[#f23645]/5 p-2 rounded border border-[#f23645]/10 leading-relaxed font-semibold">
                  🔴 هشدار: مجموع ضرر استاپ لاس به همراه کارمزدها (${results.netLossStopLossUsd.toFixed(1)}) از کل سرمایه فیوچرز فاندینگ شما (${futuresCapital}) بیشتر است و پیش از استاپ لاس واقعی، قطعا لیکویید خواهید شد! حتما حجم معامله یا درصد ریسک را کاهش دهید.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sub-Widget: Leverage and Margins configuration */}
        <div className="bg-[#1c2030] border border-[#2a2e39]/80 p-3.5 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <p className="text-[10px] text-[#828694] uppercase font-sans font-bold">
                ۲. اهرم و نوع مارجین (Leverage & Collateral)
              </p>
            </div>
            <div className="flex gap-1 bg-[#131722] p-0.5 rounded border border-[#2a2e39]">
              <button
                onClick={() => handleMarginTypeChange("ISOLATED")}
                className={`text-[9px] font-bold px-2 py-0.5 rounded cursor-pointer transition ${
                  params.marginType === "ISOLATED"
                    ? "bg-[#2962ff] text-white"
                    : "text-[#828694] hover:text-white"
                }`}
              >
                ISOLATED
              </button>
              <button
                onClick={() => handleMarginTypeChange("CROSS")}
                className={`text-[9px] font-bold px-2 py-0.5 rounded cursor-pointer transition ${
                  params.marginType === "CROSS"
                    ? "bg-[#2962ff] text-white"
                    : "text-[#828694] hover:text-white"
                }`}
              >
                CROSS
              </button>
            </div>
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between font-mono text-xs text-[#828694]">
              <span className="font-sans font-medium text-[11px] flex gap-2 items-center">میزان اهرم (Leverage):</span>
               <div className="flex items-center gap-3">
                 <span className={`font-extrabold text-sm ${params.autoLeverageMode && params.autoLeverageMode !== 'NONE' ? 'text-[#089981]' : 'text-white'}`}>
                   {params.leverage}x
                 </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="risk-leverage-slider"
                type="range"
                min="1"
                max="125"
                value={params.leverage || 1}
                onChange={(e) => handleLeverageChange(parseInt(e.target.value) || 1)}
                className="flex-1 accent-[#089981] h-2 w-full appearance-none bg-[#131722] rounded-lg cursor-pointer"
                style={{ touchAction: 'none' }}
              />
              <input
                id="risk-leverage-number"
                type="number"
                min="1"
                max="125"
                value={params.leverage === 0 ? "" : params.leverage}
                onChange={(e) => {
                  const val = e.target.value;
                  handleLeverageChange(val === "" ? 0 : parseInt(val) || 0);
                }}
                onBlur={() => {
                  const valClean = Math.max(1, Math.min(125, params.leverage || 10));
                  handleLeverageChange(valClean);
                }}
                className="w-14 text-center bg-[#131722] text-xs font-mono font-bold text-white border border-[#2a2e39] rounded py-[5px] focus:border-[#089981] outline-none"
              />
            </div>
          </div>

          {/* Educational Leverage Note */}
          <div className="text-[9px] text-[#828694] leading-normal flex gap-1.5 bg-[#131722]/60 p-2.5 rounded border border-[#2a2e39]/60">
            <Info size={11} className="shrink-0 text-[#828694] mt-0.5" />
            <p className="font-sans">
              توجه: تغییر اهرم فقط <strong className="text-[#d1d4dc]">مارجین مورد نیاز</strong> را کاهش می‌دهد و تاثیری در میزان کل ریسک دلاری واقعی معامله ندارد.
            </p>
          </div>
        </div>

        {/* Margin/Risk Validation Warnings */}
        {futuresCapital > 0 && (results.actualRiskUsd > futuresCapital || results.requiredMargin > futuresCapital) && (
          <div className="bg-[#f23645]/10 border border-[#f23645]/30 p-3 rounded-lg mb-4 flex items-start gap-2.5 animate-fadeIn">
            <AlertCircle className="text-[#f23645] shrink-0 mt-0.5" size={16} />
            <div className="space-y-1">
              <h4 className="text-white font-sans text-[11px] font-bold">معامله با این تنظیمات امکان‌پذیر نیست</h4>
              {results.actualRiskUsd > futuresCapital && (
                <p className="text-[#f23645]/90 font-sans text-[10px] leading-relaxed">
                  میزان حدضرر (ریسک) شما (<span className="font-mono font-bold">{results.actualRiskUsd.toFixed(2)}$</span>) از موجودی حساب فیوچرز (<span className="font-mono font-bold">{futuresCapital.toFixed(2)}$</span>) بیشتر است! شما باید ریسک دلاری خود را کاهش دهید.
                </p>
              )}
               {results.requiredMargin > futuresCapital && (
                <p className="text-[#f23645]/90 font-sans text-[10px] leading-relaxed">
                  حاشیه مورد نیاز (<span className="font-mono font-bold">{results.requiredMargin.toFixed(2)}$</span>) جهت انجام معامله در این اهرم، از موجودی فیوچرز بیشتر است. باید اهرم خود را <strong>افزایش</strong> دهید تا به حاشیه کمتری نیاز باشد یا از سرمایه کل مبلغی را انتقال دهید.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Sub-Widget: Smart Leverage & Margin Advisor */}
        <div className="bg-[#1c2030] border border-[#2a2e39]/80 p-3.5 rounded-xl space-y-3">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#089981]" />
              <p className="text-[10px] text-[#d1d4dc] uppercase font-sans font-bold">
                ۳. پیشنهاد دهنده اهرم هوشمند
              </p>
            </div>
            <span className="text-[9px] text-[#828694] font-sans">بر اساس ریسک {params.riskMode === "PERCENT" ? `${params.riskPercent}%` : `$${params.riskFixedUsd}`}</span>
          </div>

          <p className="text-[10px] text-[#828694] leading-relaxed dir-rtl font-sans font-medium">
            برنامه با توجه به سرمایه و ریسک شما، حداقل اهرم مورد نیاز و حداکثر اهرم مجاز را پیشنهاد می‌دهد:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {results.stopLossPercentage > 0 ? (
              (() => {
                // Find maximum safe leverage: mathematically calculate liquidation distance to safely clear Stop Loss + 0.5% MMR + small buffer
                const maxSafeLev = Math.min(125, Math.max(1, Math.floor(0.95 / ((results.stopLossPercentage / 100) + 0.005))));
                const marginNeededMaxSafe = results.positionSizeUsd / maxSafeLev;
                const isTooExpensiveMaxSafe = futuresCapital > 0 && marginNeededMaxSafe > futuresCapital;
                
                // Lowest required leverage (do not clamp to maxSafeLev to show actual required to cover margin)
                let lowestLevRaw = 1;
                if (futuresCapital > 0) {
                    lowestLevRaw = Math.max(1, Math.ceil(results.positionSizeUsd / futuresCapital));
                }
                
                const lowestLevApplied = Math.min(125, lowestLevRaw);
                const marginNeededLowest = results.positionSizeUsd / lowestLevApplied;
                const isTooExpensiveLowest = futuresCapital > 0 && marginNeededLowest > futuresCapital;

                return (
                  <>
                  {/* Option 2: Min Required Leverage (Highest Margin) */}
                  <button
                    onClick={() => onParamsChange((prev) => ({ ...prev, leverage: lowestLevApplied, autoLeverageMode: 'MIN_SAFE' }))}
                    className={`p-3 rounded-lg border text-left flex flex-col justify-between items-start transition cursor-pointer hover:border-[#2962ff]/60 active:scale-[0.98] ${
                      params.autoLeverageMode === 'MIN_SAFE' || (params.autoLeverageMode !== 'MAX_SAFE' && params.leverage === lowestLevApplied)
                        ? "bg-[#1e222d] border-[#2962ff] shadow-md shadow-[#2962ff]/10"
                        : "bg-[#131722] border-[#2a2e39] hover:bg-[#1a1e2a]"
                    }`}
                  >
                    <div className="flex w-full justify-between items-center mb-2">
                       <span className="text-[11px] font-bold text-white font-sans flex items-center gap-1.5 flex-wrap">
                          <CheckCircle2 size={12} className={params.autoLeverageMode === 'MIN_SAFE' || (params.autoLeverageMode !== 'MAX_SAFE' && params.leverage === lowestLevApplied) ? "text-[#2962ff]" : "text-[#828694]"} />
                          حداقل اهرم مورد نیاز (پوشش مارجین)
                       </span>
                       <div className={`px-1.5 py-0.5 rounded ${lowestLevRaw > 125 ? "bg-[#f23645]/10 border border-[#f23645]/20" : "bg-[#2962ff]/10 border border-[#2962ff]/20"}`}>
                         <span className={`font-mono text-[10px] font-extrabold ${lowestLevRaw > 125 ? "text-[#f23645]" : "text-[#2962ff]"}`}>
                           {lowestLevRaw > 125 ? `${lowestLevApplied}x (نیاز به ${lowestLevRaw}x)` : `${lowestLevApplied}x`}
                         </span>
                       </div>
                    </div>
                    <span className="text-[9px] text-[#828694] mt-auto font-mono">
                       Required Margin: <strong className={isTooExpensiveLowest ? "text-[#f23645]" : "text-[#d1d4dc]"}>${marginNeededLowest.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong>
                    </span>
                  </button>

                  {/* Option 1: Max Safe Leverage (Lowest Margin) */}
                  <button
                    onClick={() => onParamsChange((prev) => ({ ...prev, leverage: maxSafeLev, autoLeverageMode: 'MAX_SAFE' }))}
                    className={`p-3 rounded-lg border text-left flex flex-col justify-between items-start transition cursor-pointer hover:border-[#089981]/60 active:scale-[0.98] ${
                      params.autoLeverageMode === 'MAX_SAFE' || params.leverage === maxSafeLev
                        ? "bg-[#1e222d] border-[#089981] shadow-md shadow-[#089981]/10"
                        : "bg-[#131722] border-[#2a2e39] hover:bg-[#1a1e2a]"
                    }`}
                  >
                    <div className="flex w-full justify-between items-center mb-2">
                       <span className="text-[11px] font-bold text-white font-sans flex items-center gap-1.5">
                          <CheckCircle2 size={12} className={params.autoLeverageMode === 'MAX_SAFE' || params.leverage === maxSafeLev ? "text-[#089981]" : "text-[#828694]"} />
                          حداکثر اهرم مجاز (ایمن)
                       </span>
                       <div className="px-1.5 py-0.5 rounded bg-[#089981]/10 border border-[#089981]/20">
                         <span className="font-mono text-xs font-extrabold text-[#089981]">{maxSafeLev}x</span>
                       </div>
                    </div>
                    <span className="text-[9px] text-[#828694] mt-auto font-mono">
                       Required Margin: <strong className={isTooExpensiveMaxSafe ? "text-[#f23645]" : "text-[#d1d4dc]"}>${marginNeededMaxSafe.toLocaleString(undefined, { maximumFractionDigits: 1 })}</strong>
                    </span>
                  </button>
                  </>

                );
              })()
            ) : (
              <div className="col-span-1 md:col-span-2 text-center py-4 text-[10px] text-[#828694] font-sans">
                لطفاً ابتدا جفت ارز، قیمت ورود و حد ضرر را معتبر انتخاب نمایید
              </div>
            )}
          </div>

          {results.stopLossPercentage > 0 && (() => {
            const maxSafeLev = Math.min(125, Math.max(1, Math.floor(0.95 / ((results.stopLossPercentage / 100) + 0.005))));
            let lowestLevRaw = 1;
            if (futuresCapital > 0) {
                 lowestLevRaw = Math.max(1, Math.ceil(results.positionSizeUsd / futuresCapital));
            }
            if (lowestLevRaw > maxSafeLev) {
              return (
                <div className="mt-2.5 p-3 rounded-lg border border-[#f23645]/20 bg-[#f23645]/5 text-right dir-rtl space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[#f23645]">
                     <AlertTriangle size={14} />
                     <span className="font-sans font-bold text-[11px] uppercase">ناسازگاری اهرم و ریسک (نیاز به مدیریت مجدد)</span>
                  </div>
                  <p className="text-[10px] text-[#cfd1d8] leading-relaxed font-sans font-medium">
                     توجه: به دلیل بالا بودن حجم معامله نسبت به موجودی حساب شما (<span className="font-mono font-bold text-white">${futuresCapital}</span>)، برای تأمین مارجین این پوزیشن حداقل به اهرم <strong className="text-white font-mono">{lowestLevRaw}x</strong> نیاز دارید تا بتوانید پوزیشن را باز کنید. اما حداکثر اهرم مجاز ایمن برای جلوگیری از لیکوئیدی زودرس <strong className="text-white font-mono">{maxSafeLev}x</strong> است. اهرمی که هردو شرط را برقرار کند وجود ندارد!
                  </p>
                  <div className="text-[9.5px] text-[#828694] leading-relaxed pr-2 list-disc font-sans font-medium flex flex-col gap-1 mt-1">
                     <span>💡 راه‌حل ۱: افزایش موجودی حساب فیوچرز به حداقل <strong className="text-[#089981] font-mono">${(results.positionSizeUsd / maxSafeLev).toFixed(1)}</strong> دلار (جهت معامله با اهرم ایمن یا کمتر).</span>
                     <span>💡 راه‌حل ۲: کاهش مبلغ یا درصد ریسک دلاری (در بخش ۲ بالا) یا تنگ‌تر کردن حدضرر.</span>
                  </div>
                </div>
              );
            }
            return null;
          })()}

          {/* AI Advanced Section */}
          {results.stopLossPercentage > 0 && (
            <div className="pt-3.5 border-t border-[#2a2e39]/50 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[#828694] font-medium font-sans">
                  مشاور هوش مصنوعی اهرم و استراتژی:
                </span>
                <button
                  type="button"
                  onClick={fetchAISuggestions}
                  disabled={aiLoading}
                  className="bg-[#2962ff]/10 hover:bg-[#2962ff]/20 text-[#2962ff] border border-[#2962ff]/30 px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-55 shadow-sm"
                >
                  {aiLoading ? (
                    <>
                      <RefreshCw size={11} className="animate-spin text-[#2962ff]" />
                      <span>در حال آنالیز پارامترها...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={11} className="text-[#2962ff] animate-pulse" />
                      <span>{aiResult ? "مشاوره مجدد هوش مصنوعی" : "پیشنهاد پیشرفته هوش مصنوعی"}</span>
                    </>
                  )}
                </button>
              </div>

              {aiError && (
                <div className="p-3 bg-red-500/5 border border-red-500/15 rounded-lg text-[10px] leading-relaxed text-[#f23645] text-right dir-rtl flex items-start gap-1.5 animate-fadeIn">
                  <AlertTriangle size={12} className="mt-0.5 shrink-0 text-red-500" />
                  <div className="flex-1">
                    <span className="font-bold underline text-red-400 ml-1">انجام نشد:</span>
                    <span>{aiError}</span>
                  </div>
                </div>
              )}

              {aiResult && (
                <div className="space-y-3.5 mt-1 border-t border-[#2a2e39]/30 pt-3 animate-fadeIn">
                  {/* Title / Badge info */}
                  <div className="flex justify-between items-center bg-[#131722] p-2 rounded-lg border border-[#2a2e39]/60">
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck size={12} className="text-[#089981]" />
                      <span className="text-[10px] text-[#089981] font-bold font-sans">پیشنهاد هوش مصنوعی فعال شد</span>
                    </div>
                    {aiResult._usedProvider && (
                      <span className="text-[8.5px] font-mono text-[#828694] bg-[#1c2030] px-2 py-0.5 rounded border border-[#2a2e39]/40">
                        سرویس‌دهنده: {aiResult._usedProvider.name}
                      </span>
                    )}
                  </div>

                  {/* 3 AI Suggested Packages */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {aiResult.suggestions.map((opt) => {
                      const isBestPick = opt.id === aiResult.bestPickId;
                      const isSelected = params.leverage === opt.leverage;
                      const marginNeeded = opt.marginUsd || (results.positionSizeUsd / opt.leverage);
                      const marginPct = (marginNeeded / futuresCapital) * 100;
                      
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onParamsChange((prev) => ({ ...prev, leverage: opt.leverage }))}
                          className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition cursor-pointer relative ${
                            isSelected
                              ? "bg-[#1e222d] border-[#2962ff] shadow-[#2962ff]/10 shadow-md"
                              : isBestPick
                              ? "bg-[#131722] border-[#089981]/50 hover:bg-[#1c2030]"
                              : "bg-[#131722] border-[#2a2e39] hover:border-[#828694]"
                          }`}
                        >
                          {/* Best choice glowing ribbon */}
                          {isBestPick && (
                            <span className="absolute -top-1.5 right-2 bg-[#089981] text-[7.5px] font-sans font-extrabold text-white px-1.5 py-0.2 rounded-full shadow border border-[#089981]/30">
                              پیشنهاد برتر ★
                            </span>
                          )}

                          <div className="w-full">
                            <div className="flex justify-between items-center">
                              <span className="text-[9.5px] font-bold font-sans text-white">{opt.title}</span>
                              <span className={`text-[7.5px] font-mono uppercase ${isSelected ? "text-[#089981]" : "text-[#828694]"}`}>
                                {opt.englishTitle || opt.id}
                              </span>
                            </div>
                            
                            {/* Stars Risk Rating */}
                            <div className="flex gap-0.5 my-1">
                              {Array.from({ length: 5 }).map((_, idx) => (
                                <Star 
                                  key={idx} 
                                  size={8.5} 
                                  className={idx < opt.riskLevel ? "fill-amber-400 text-amber-400" : "text-[#2a2e39]"} 
                                />
                              ))}
                            </div>

                            <p className="text-[8.5px] text-[#828694] leading-relaxed text-right dir-rtl mt-1 select-none font-sans">
                              {opt.description}
                            </p>
                          </div>

                          <div className="mt-2.5 pt-1.5 border-t border-[#2a2e39]/50 space-y-1 w-full font-mono">
                            <div className="flex justify-between items-center">
                              <span className="text-[8.5px] text-[#828694]">اهرم پیشنهادی:</span>
                              <span className="font-mono text-[11px] font-bold text-white">{opt.leverage}x</span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-[8.5px] text-[#828694]">مارجین مورد نیاز:</span>
                              <span className="font-mono text-[10px] font-extrabold text-[#089981]">
                                ${marginNeeded.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                              </span>
                            </div>
                            {opt.liqPriceEst > 0 && (
                              <div className="flex justify-between items-center">
                                <span className="text-[8.5px] text-[#828694]">حدود قیمت لیکوئید:</span>
                                <span className="font-mono text-[9px] text-[#f23645]">
                                  ${opt.liqPriceEst.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between items-center">
                              <span className="text-[8.5px] text-[#828694]">سهم حساب فیوچرز:</span>
                              <span className="text-[8.5px] px-1 rounded bg-[#1c2030] text-[#828694]">
                                {marginPct.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Best Pick Premium Rationalization Box */}
                  <div className="p-3 bg-[#089981]/5 border border-[#089981]/15 rounded-xl space-y-1.5 text-right dir-rtl animate-fadeIn">
                    <div className="flex items-center gap-1.5 text-[#089981] font-bold text-[10px]">
                      <Sparkles size={12} className="animate-bounce" />
                      <span>چرا هوش مصنوعی این استراتژی را بهترین گزینه می‌داند؟</span>
                    </div>
                    <p className="text-[9.5px] text-[#d1d4dc] leading-relaxed font-sans font-medium">
                      {aiResult.rationale}
                    </p>
                  </div>

                  {/* AI Step-by-Step Execution Guides */}
                  {(aiResult.realGuide || aiResult.optimalGuide) && (
                    <div className="space-y-3 mt-4 pt-3 border-t border-[#2a2e39]/50 w-full animate-fadeIn">
                      {aiResult.realGuide && aiResult.realGuide.length > 0 && (
                        <div className="bg-[#131722] p-3 rounded-xl border border-[#2a2e39]/80 text-right dir-rtl">
                          <h4 className="text-[10px] text-[#828694] font-bold mb-2 flex items-center gap-1.5">
                            <ListChecks size={12} className="text-[#2962ff]" />
                            راهنمای گام به گام (بر اساس موجودی فعلی فیوچرز):
                          </h4>
                          <ul className="space-y-2">
                            {aiResult.realGuide.map((step, idx) => (
                              <li key={idx} className="flex gap-2 items-start text-[9.5px] text-[#d1d4dc]">
                                <span className="bg-[#2a2e39] text-[#828694] w-4 h-4 rounded-full flex items-center justify-center shrink-0 font-mono text-[8px] mt-0.5">{idx + 1}</span>
                                <span className="leading-relaxed font-sans">{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      
                      {aiResult.optimalGuide && aiResult.optimalGuide.length > 0 && (
                        <div className="bg-[#089981]/5 p-3 rounded-xl border border-[#089981]/20 text-right dir-rtl">
                          <h4 className="text-[10px] text-[#089981] font-bold mb-2 flex items-center gap-1.5">
                            <Activity size={12} className="text-[#089981]" />
                            راهنمای بهینه و منطقی (حالت ایده‌آل):
                          </h4>
                          <ul className="space-y-2">
                            {aiResult.optimalGuide.map((step, idx) => (
                              <li key={idx} className="flex gap-2 items-start text-[9.5px] text-[#d1d4dc]">
                                <span className="bg-[#089981]/20 text-[#089981] w-4 h-4 rounded-full flex items-center justify-center shrink-0 font-mono text-[8px] mt-0.5">{idx + 1}</span>
                                <span className="leading-relaxed font-sans">{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sub-Widget: Position Sizing Results Card - Styled with highly legible dual tone dark card */}
        <div className="bg-[#1c2030] border border-[#2a2e39] rounded-xl p-4.5 relative overflow-hidden flex-1 flex flex-col justify-between text-[#d1d4dc] shadow-xl">
          <div className="absolute top-0 right-0 w-24 h-24 bg-[#089981]/5 blur-[40px] pointer-events-none"></div>

          <div className="space-y-4">
            <div className="flex justify-between items-center pb-2.5 border-b border-[#2a2e39]">
              <span className="text-[10px] text-[#828694] uppercase tracking-wider font-sans font-bold">
                نتایج محاسبه حجم معامله (Position Sizing Results)
              </span>
              <span className="text-[10px] bg-[#089981]/15 text-[#089981] px-2.5 py-0.5 rounded border border-[#089981]/30 font-mono font-bold">
                R:R = {results.combinedRiskRewardRatio.toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Max Risk USD */}
              <div>
                <p className="text-[10px] text-[#828694]">حداکثر ضرر احتمالی (Max Loss)</p>
                <p className="text-2xl font-mono font-extrabold text-[#f23645] mt-0.5">
                  ${results.actualRiskUsd.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </p>
                <p className="text-[9px] text-[#828694]">مبلغ قطعی ضربه به کل ولت</p>
              </div>

              {/* Position Size Coin */}
              <div className="text-right">
                <p className="text-[10px] text-[#828694] font-sans">حجم دقیق پوزیشن (Position Size)</p>
                <p className="text-2xl font-mono font-extrabold text-[#089981] mt-0.5">
                  {results.positionSizeCrypto.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </p>
                <p className="text-[9px] text-slate-400 font-mono">یا {results.positionSizeCrypto > 0 ? (results.positionSizeCrypto * results.liquidationPrice).toLocaleString(undefined, { maximumFractionDigits: 0 }) : 0} کلاترال</p>
              </div>
            </div>

            <div className="h-px bg-[#2a2e39]"></div>

            <div className="grid grid-cols-2 gap-4">
              {/* Required margin with leverage */}
              <div>
                <p className="text-[10px] text-[#828694] font-sans">مارجین درگیر (Required Margin)</p>
                <p className="text-base font-mono text-white font-extrabold mt-0.5">
                  ${results.requiredMargin.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </p>
                <p className="text-[9px] text-[#828694]">با اهرم {params.leverage}x [{params.marginType}]</p>
              </div>

              {/* Total contract value */}
              <div className="text-right">
                <p className="text-[10px] text-[#828694] uppercase font-sans">ارزش کل پوزیشن (Contract Value)</p>
                <p className="text-base font-mono text-white font-extrabold mt-0.5">
                  ${results.positionSizeUsd.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </p>
                <p className="text-[9px] text-[#828694]">فاصله تا استاپ: {results.stopLossPercentage.toFixed(2)}%</p>
              </div>
            </div>

            <div className="h-px bg-[#2a2e39]"></div>

            <div className="grid grid-cols-2 gap-4">
              {/* Estimated Liquidation Price */}
              <div>
                <p className="text-[10px] text-[#828694] font-sans">قیمت لیکوئید احتمالی (Liquidation Price)</p>
                <p className={`text-sm font-mono font-extrabold mt-0.5 ${results.isLiquidationBeforeStopLoss ? "text-[#f23645] animate-pulse glow-active" : "text-[#828694]"}`}>
                  ${results.liquidationPrice.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                </p>
              </div>

              {/* Avg exit TP */}
              <div className="text-right">
                <p className="text-[10px] text-[#828694] uppercase font-sans">سود ناخالص کل (Gross Profit)</p>
                <p className="text-sm font-mono text-[#089981] font-bold mt-0.5">
                  +${results.totalExpectedProfitUsd.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                </p>
                <div className="mt-1">
                  <p className="text-[9px] text-[#828694] font-sans">سود خالص بعد از کارمزدها (Net Profit):</p>
                  <p className="text-[11px] font-mono text-[#089981] font-extrabold">
                    +${(results.netProfitUsd ?? results.totalExpectedProfitUsd).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                  </p>
                  <span className="text-[8px] text-[#828694] block">(کارمزد کل تارگت‌ها: ${(results.openFeeUsd + results.closeFeeTargetsUsd).toFixed(1)}$)</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-Widget: Liquidation Rescue Engine */}
          {results.isLiquidationBeforeStopLoss ? (
            <div className="mt-4 p-3 bg-[#f23645]/10 border border-[#f23645]/30 rounded-xl flex flex-col gap-3 shadow-lg shadow-[#f23645]/5 animate-flicker dir-rtl">
              <div className="flex gap-2">
                <AlertTriangle className="text-[#f23645] shrink-0 mt-0.5" size={18} />
                <div className="text-right">
                  <h4 className="text-[11px] font-bold uppercase text-[#f23645]">خطر لیکوئید زودرس! (Liquidation Breach)</h4>
                  <p className="text-[10px] text-[#f23645]/90 mt-1 leading-relaxed font-sans">
                    قیمت لیکوئید شما <strong>({results.liquidationPrice.toLocaleString(undefined, { maximumFractionDigits: 1 })})</strong> پیش از استاپ‌لاس فعال می‌شود. ساختار فعلی معامله خطرناک است. لطفا نحوه رفع مشکل را انتخاب کنید:
                  </p>
                </div>
              </div>

              {/* Tabs: System / AI */}
              <div className="bg-[#131722]/50 p-1 rounded-lg flex gap-1 mt-1 border border-[#2a2e39]/50">
                <button onClick={() => setRescueTab("APP")} className={`flex-1 text-[10px] py-1.5 rounded-md font-bold transition-all flex justify-center items-center gap-1.5 ${rescueTab === "APP" ? "bg-[#f23645]/20 text-[#f23645] border border-[#f23645]/30" : "text-[#828694] hover:text-[#d1d4dc] border border-transparent"}`}>
                  <Zap size={12} className={rescueTab === "APP" ? "text-[#f23645]" : ""} />
                  راهکارهای نرم‌افزار
                </button>
                <button onClick={() => { setRescueTab("AI"); handleAiRescue(); }} className={`flex-1 text-[10px] py-1.5 rounded-md font-bold transition-all flex justify-center items-center gap-1.5 ${rescueTab === "AI" ? "bg-[#d4b439]/20 text-[#d4b439] border border-[#d4b439]/30" : "text-[#828694] hover:text-[#d1d4dc] border border-transparent"}`}>
                  <Sparkles size={12} className={rescueTab === "AI" ? "text-[#d4b439]" : ""} />
                  نجات با هوش مصنوعی
                </button>
              </div>

              {rescueTab === "APP" && (
                <div className="space-y-2.5 mt-1">
                  <button onClick={() => setSelectedAppFix(1)} className={`w-full text-right p-2.5 rounded-lg border transition-all text-right flex items-start gap-2.5 ${selectedAppFix === 1 ? "bg-[#2962ff]/10 border-[#2962ff]/40" : "bg-[#1c2030] border-[#2a2e39] hover:bg-[#1a1e2a]"}`}>
                     <div className="w-5 h-5 rounded bg-[#2962ff]/20 flex items-center justify-center text-[#2962ff] shrink-0 font-bold text-xs mt-0.5">۱</div>
                     <div>
                       <h5 className="text-[10px] text-white font-bold">راهکار اول: کاهش اهرم فعلی</h5>
                       <p className="text-[9px] text-[#828694] mt-1 leading-relaxed">
                         اهرم شما به <strong>{Math.max(1, Math.floor(0.9 * (100 / results.stopLossPercentage)))}x</strong> تغییر پیدا میکند که باعث میشود قیمت لیکوئید بعد از استاپ قرار گیرد. <span className="text-[#2962ff] font-bold">پیشنهاد ایمن</span>
                       </p>
                     </div>
                  </button>
                  <button onClick={() => setSelectedAppFix(2)} className={`w-full text-right p-2.5 rounded-lg border transition-all flex items-start gap-2.5 ${selectedAppFix === 2 ? "bg-[#089981]/10 border-[#089981]/40" : "bg-[#1c2030] border-[#2a2e39] hover:bg-[#1a1e2a]"}`}>
                     <div className="w-5 h-5 rounded bg-[#089981]/20 flex items-center justify-center text-[#089981] shrink-0 font-bold text-xs mt-0.5">۲</div>
                     <div>
                       <h5 className="text-[10px] text-white font-bold">راهکار دوم: کاهش ریسک (پوزیشن سایز)</h5>
                       <p className="text-[9px] text-[#828694] mt-1 leading-relaxed">
                         ریسک از مقدار خطرناک فعلی کاهش پیدا میکند تا مارجین باقی‌مانده از شما محافظت کند. مارجین مورد نیاز کمتر خواهد شد.
                       </p>
                     </div>
                  </button>
                  <button onClick={() => setSelectedAppFix(3)} className={`w-full text-right p-2.5 rounded-lg border transition-all flex items-start gap-2.5 ${selectedAppFix === 3 ? "bg-[#f23645]/10 border-[#f23645]/40" : "bg-[#1c2030] border-[#2a2e39] hover:bg-[#1a1e2a]"}`}>
                     <div className="w-5 h-5 rounded bg-[#f23645]/20 flex items-center justify-center text-[#f23645] shrink-0 font-bold text-xs mt-0.5">۳</div>
                     <div>
                       <h5 className="text-[10px] text-white font-bold">راهکار سوم: نادیده گرفتن سیگنال</h5>
                       <p className="text-[9px] text-[#828694] mt-1 leading-relaxed">
                         از انجام این معامله خودداری میکنید زیرا در شرایط فعلی مارجین شما در خطر جدی قرار دارد.
                       </p>
                     </div>
                  </button>

                  {/* Actions for App Fix */}
                  {selectedAppFix !== null && (
                     <div className="pt-2 border-t border-[#f23645]/20 mt-2">
                       {selectedAppFix === 1 && (
                         <div className="space-y-3">
                           <button onClick={() => onParamsChange((prev) => ({...prev, leverage: Math.max(1, Math.floor(0.9 * (100 / results.stopLossPercentage)))}))} className="w-full bg-[#2962ff] hover:bg-[#1e4bd8] text-white py-2 rounded-lg text-[10px] font-bold shadow-md shadow-[#2962ff]/20">
                             اعمال اهرم ایمن ({Math.max(1, Math.floor(0.9 * (100 / results.stopLossPercentage)))}x) و محاسبه مجدد
                           </button>
                         </div>
                       )}
                       {selectedAppFix === 2 && (
                         <div className="space-y-3">
                           <div className="bg-[#089981]/10 border border-[#089981]/20 p-3 rounded-lg text-right flex flex-col gap-3">
                             <span className="text-[10px] text-[#089981] font-bold border-b border-[#089981]/10 pb-1">پیشنهادات درصد ریسک (درصد از سرمایه)</span>
                             <div className="flex gap-2">
                               {[1, 2, 3].map((pct, idx) => (
                                 <button key={"pct-"+idx} onClick={() => {
                                    onParamsChange((prev) => ({...prev, leverage: Math.max(1, Math.floor(0.9 * (100 / results.stopLossPercentage))), riskMode: 'PERCENT', riskPercent: pct }));
                                 }} className="flex-1 bg-[#131722] hover:bg-[#1c2030] border border-[#089981]/30 py-2 rounded text-[11px] font-mono font-bold text-white transition-colors">
                                   اعمال {pct}% ریسک
                                 </button>
                               ))}
                             </div>
                             
                             <span className="text-[10px] text-[#089981] font-bold border-b border-[#089981]/10 pb-1 mt-1">پیشنهادات مبلغ ریسک (ثابت دلاری)</span>
                             <div className="flex gap-2">
                               {[
                                  Math.max(1, Math.floor(futuresCapital * 0.01)),
                                  Math.max(1, Math.floor(futuresCapital * 0.03)),
                                  Math.max(1, Math.floor(futuresCapital * 0.05))
                               ].map((usd, idx) => (
                                 <button key={"usd-"+idx} onClick={() => {
                                    onParamsChange((prev) => ({...prev, leverage: Math.max(1, Math.floor(0.9 * (100 / results.stopLossPercentage))), riskMode: 'FIXED', riskFixedUsd: usd }));
                                 }} className="flex-1 bg-[#131722] hover:bg-[#1c2030] border border-[#089981]/30 py-2 rounded text-[11px] font-mono font-bold text-white transition-colors">
                                   اعمال ${usd}
                                 </button>
                               ))}
                             </div>
                           </div>
                         </div>
                       )}
                       {selectedAppFix === 3 && (
                         <div className="bg-[#1c2030] p-3 rounded-lg text-center border border-[#2a2e39]">
                            <span className="text-[#828694] text-[10px] font-bold">این سیگنال پرخطر، نادیده گرفته شد.</span>
                         </div>
                       )}
                     </div>
                  )}
                </div>
              )}

              {rescueTab === "AI" && (
                <div className="mt-1">
                   {aiRescueLoading ? (
                     <div className="flex justify-center items-center py-6 text-[#d4b439] opacity-80 gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        <span className="text-[10px] font-mono animate-pulse">در حال تحلیل بحران توسط هوش مصنوعی...</span>
                     </div>
                   ) : aiRescueError ? (
                     <div className="bg-[#1c2030] rounded-lg p-3 border border-[#f23645]/20 text-center">
                        <p className="text-[10px] text-[#f23645]">{aiRescueError}</p>
                        <button onClick={handleAiRescue} className="mt-2 text-[#d1d4dc] text-[9px] underline">تلاش مجدد</button>
                     </div>
                   ) : aiRescueResult && aiRescueResult.suggestions ? (
                     <div className="space-y-3">
                       {/* AI Rationale */}
                       <div className="bg-[#d4b439]/5 border border-[#d4b439]/20 p-3 rounded-xl text-right">
                         <div className="flex gap-2">
                            <Sparkles size={14} className="text-[#d4b439] shrink-0 mt-0.5" />
                            <p className="text-[10px] text-[#d1d4dc] leading-relaxed font-sans">{aiRescueResult.rationale}</p>
                         </div>
                         {aiRescueResult._usedProvider && (
                           <p className="text-[8px] text-[#828694] mt-2 font-mono ml-5 border-t border-[#d4b439]/10 pt-2">
                             Analysis provided by {aiRescueResult._usedProvider.name}
                           </p>
                         )}
                       </div>

                       {/* AI Suggestions Cards */}
                       <div className="grid grid-cols-1 gap-2.5">
                          {aiRescueResult.suggestions.map((opt: any) => {
                            const isBestPick = opt.id === aiRescueResult.bestPickId;
                            const marginNeeded = opt.marginUsd || (results.positionSizeUsd / opt.leverage);
                            const isSelected = selectedAppFix === opt.id;
                            return (
                               <button 
                                 key={opt.id}
                                 onClick={() => {
                                    if(isSelected) {
                                      // apply fix
                                      onParamsChange((prev) => ({...prev, leverage: opt.leverage, riskMode: opt.marginUsd ? "FIXED" : prev.riskMode}));
                                    } else {
                                      setSelectedAppFix(opt.id);
                                    }
                                 }}
                                 className={`w-full text-right p-3 rounded-xl border transition-all ${isSelected ? "bg-[#d4b439]/10 border-[#d4b439]/40" : "bg-[#1c2030] border-[#2a2e39] hover:bg-[#1a1e2a]"}`}
                               >
                                 <div className="flex justify-between items-start mb-1.5">
                                   <div className="flex bg-[#131722] rounded overflow-hidden border border-[#2a2e39]">
                                      <span className="text-[9px] bg-[#2a2e39] px-1.5 py-0.5 font-bold text-white uppercase">{opt.id.replace("_", " ")}</span>
                                      <span className="text-[9px] px-1.5 py-0.5 text-[#828694] font-bold">{opt.title}</span>
                                   </div>
                                   {isBestPick && (
                                     <span className="flex items-center gap-1 text-[8px] uppercase tracking-wider font-extrabold text-[#d4b439] bg-[#d4b439]/10 px-1.5 py-0.5 rounded">
                                       <Star fill="currentColor" size={8} /> بهترین گزینه نجات
                                     </span>
                                   )}
                                 </div>
                                 <p className="text-[9px] text-[#828694] leading-relaxed mb-3">{opt.description}</p>
                                 
                                 <div className="flex justify-between items-center bg-[#131722] p-2 rounded-lg border border-[#2a2e39]">
                                   <div className="text-center">
                                      <p className="text-[8px] text-[#828694]">اهرم پیشنهادی</p>
                                      <p className="text-[11px] font-mono font-bold text-white">{opt.leverage}x</p>
                                   </div>
                                   <div className="w-px h-6 bg-[#2a2e39]"></div>
                                   <div className="text-center">
                                      <p className="text-[8px] text-[#828694]">مارجین مورد نیاز</p>
                                      <p className="text-[11px] font-mono font-bold text-[#d4b439]">${marginNeeded.toLocaleString(undefined, { maximumFractionDigits:1 })}</p>
                                   </div>
                                 </div>

                                 {isSelected && (
                                   <div className="mt-3 text-center">
                                     <span className="inline-block bg-[#d4b439] text-[#131722] px-4 py-1.5 rounded text-[10px] font-bold">
                                       برای اعمال رفع مشکل، مجددا کلیک کنید
                                     </span>
                                   </div>
                                 )}
                               </button>
                            );
                          })}
                       </div>

                       {/* Rescue Real Guide */}
                       {aiRescueResult.realGuide && aiRescueResult.realGuide.length > 0 && (
                          <div className="bg-[#131722] p-3 rounded-xl border border-[#2a2e39]/80 text-right dir-rtl mt-2">
                             <h4 className="text-[10px] text-[#d4b439] font-bold mb-2 flex items-center gap-1.5">
                                <ListChecks size={12} className="text-[#d4b439]" />
                                راهنمای گام به گام خروج از بحران:
                             </h4>
                             <ul className="space-y-2">
                               {aiRescueResult.realGuide.map((step: string, idx: number) => (
                                 <li key={idx} className="flex gap-2 items-start text-[9.5px] text-[#d1d4dc]">
                                   <span className="bg-[#d4b439]/20 text-[#d4b439] w-4 h-4 rounded-full flex items-center justify-center shrink-0 font-mono text-[8px] mt-0.5">{idx + 1}</span>
                                   <span className="leading-relaxed font-sans">{step}</span>
                                 </li>
                               ))}
                             </ul>
                          </div>
                       )}
                     </div>
                   ) : (
                     <div className="text-center p-4">
                       <button onClick={handleAiRescue} className="bg-[#d4b439]/10 text-[#d4b439] border border-[#d4b439]/30 px-4 py-2 rounded-lg text-[10px] font-bold">دریافت پیشنهادات نجات هوش مصنوعی</button>
                     </div>
                   )}
                </div>
              )}
            </div>
          ) : results.positionSizeCrypto > 0 ? (
            <div className="mt-4 p-2.5 bg-[#089981]/10 border border-[#089981]/20 rounded-lg flex items-center gap-2">
              <ShieldCheck className="text-[#089981]" size={14} />
              <span className="text-[9px] text-[#089981] font-sans font-medium">
                سیفتی گارد: قیمت حد ضرر با فاصله مطمئن بالاتر از قیمت لیکوئید شدن قرار دارد. ریسک مهار گردیده است.
              </span>
            </div>
          ) : null}

          {/* Sub-Widget: Trade Execution Guide */}
          {results.positionSizeUsd > 0 && !results.isLiquidationBeforeStopLoss && (
            <div className="mt-4 bg-[#131722]/80 border border-[#2962ff]/20 rounded-xl p-3.5 space-y-3 relative overflow-hidden text-right dir-rtl">
              {/* background accent */}
              <div className="absolute -left-10 -bottom-10 w-24 h-24 bg-[#2962ff]/5 blur-2xl pointer-events-none"></div>
              
              <div className="flex items-center gap-2 mb-1 border-b border-[#2a2e39]/50 pb-2">
                <ListChecks size={14} className="text-[#2962ff]" />
                <h4 className="text-[10.5px] font-bold text-white font-sans">
                  راهنمای گام‌به‌گام ثبت سفارش در صرافی (Futures)
                </h4>
              </div>

              <ul className="space-y-3.5 text-[10px] text-[#828694] font-sans pr-1">
                <li className="flex items-start gap-2.5">
                  <div className="w-4 h-4 rounded-full bg-[#2962ff]/10 text-[#2962ff] border border-[#2962ff]/20 flex items-center justify-center font-bold text-[9px] shrink-0 mt-0.5">۱</div>
                  <div className="leading-relaxed">
                    <span className="text-[#d1d4dc] font-bold">شارژ حساب و اهرم: </span>
                    ابتدا اهرم (لوریج) خود را روی <span className="text-[#2962ff] font-mono font-bold mx-0.5">{params.leverage}x</span> در حالت <span className="text-[#d1d4dc] font-mono font-bold lg:mx-0.5">{params.marginType}</span> تنظیم کنید. اطمینان حاصل کنید حداقل <span className="text-white font-mono font-bold border-b border-[#089981]/50">${results.requiredMargin.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span> در حساب فیوچرز خود موجودی دارید.
                  </div>
                </li>
                
                <li className="flex items-start gap-2.5">
                  <div className="w-4 h-4 rounded-full bg-[#2962ff]/10 text-[#2962ff] border border-[#2962ff]/20 flex items-center justify-center font-bold text-[9px] shrink-0 mt-0.5">۲</div>
                  <div className="space-y-1.5 w-full">
                    <span className="text-[#d1d4dc] font-bold">مقدار سفارش (Amount/Size): </span>
                    در بخش پوزیشن سایز، بر اساس تنظیمات صرافی، یکی از مقادیر زیر را وارد کنید:
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
                      <div className="bg-[#1c2030] border border-[#2a2e39] py-1.5 px-2 rounded-lg font-mono flex flex-col justify-center">
                        <span className="text-[8px] text-[#828694]">بر اساس ارز (Coin)</span>
                        <span className="text-[11px] font-bold text-white mt-0.5">
                          {results.positionSizeCrypto.toLocaleString(undefined, { maximumFractionDigits: 4 })} <span className="text-[#828694] text-[9.5px]">{signal.coin || "Asset"}</span>
                        </span>
                      </div>
                      <div className="bg-[#1c2030] border border-[#2a2e39] py-1.5 px-2 rounded-lg font-mono flex flex-col justify-center">
                        <span className="text-[8px] text-[#828694]">بر اساس تتر (USDT)</span>
                        <span className="text-[11px] font-bold text-white mt-0.5">
                          ${results.positionSizeUsd.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                        </span>
                      </div>
                      <div className="bg-[#1c2030] border border-[#2a2e39] py-1.5 px-2 rounded-lg font-mono flex flex-col justify-center">
                        <span className="text-[8px] text-[#828694]">درصد (نوار لغزان)</span>
                        <span className="text-[11px] font-bold text-white mt-0.5">
                          ~{futuresCapital > 0 ? Math.min(100, (results.requiredMargin / futuresCapital) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 }) : 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <div className="w-4 h-4 rounded-full bg-[#2962ff]/10 text-[#2962ff] border border-[#2962ff]/20 flex items-center justify-center font-bold text-[9px] shrink-0 mt-0.5">۳</div>
                  <div className="leading-relaxed">
                    <span className="text-[#d1d4dc] font-bold">مارجین درگیر (Cost/Margin): </span>
                    با وارد کردن حجم بالا، صرافی دقیقاً <span className="text-[#089981] font-mono font-bold bg-[#089981]/10 px-1 rounded mx-0.5">${results.requiredMargin.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span> از دارایی شما (معادل <span className="font-mono text-[#828694] mx-0.5">{futuresCapital > 0 ? ((results.requiredMargin / futuresCapital) * 100).toFixed(1) : 0}%</span> موجودی فیوچرز) را به‌ عنوان مارجین رزرو می‌کند.
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <div className="w-4 h-4 rounded-full bg-[#2962ff]/10 text-[#2962ff] border border-[#2962ff]/20 flex items-center justify-center font-bold text-[9px] shrink-0 mt-0.5">۴</div>
                  <div className="leading-relaxed">
                     <span className="text-[#d1d4dc] font-bold">تنظیم حد ضرر: </span>
                     حد ضرر (Stop Loss) را روی قیمت <span className="text-[#f23645] font-mono font-bold bg-[#f23645]/10 px-1 mx-0.5 rounded">${signal.stopLoss}</span> ست کنید. در این حالت، اگر بازار برگردد تنها دقیقاً <span className="text-[#f23645] font-mono font-bold mx-0.5 border-b border-[#f23645]/40">${results.actualRiskUsd.toLocaleString(undefined, { maximumFractionDigits: 1 })}</span> (ریسک مجاز شما) از کل سرمایه‌تان کم خواهد شد.
                  </div>
                </li>
              </ul>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
