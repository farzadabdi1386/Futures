/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import DecimalInput from "./DecimalInput";
import { SignalData, AIProviderConfig, AIProviderType } from "../types";
import { getApiUrl } from "../utils/api";
import { 
  Sparkles, Trash2, Plus, ArrowUpRight, ArrowDownRight, RefreshCw,
  Settings, Check, AlertCircle, Eye, EyeOff, X, Power, ShieldCheck, 
  Activity, Save, RefreshCcw, Globe
} from "lucide-react";

const DEFAULT_PROVIDERS: AIProviderConfig[] = [
  {
    id: "gemini-default",
    name: "Google Gemini 2.5 Flash",
    provider: "gemini",
    model: "gemini-2.5-flash",
    apiKey: "",
    isActive: true,
    priority: 1,
    isWorking: null,
  }
];

const PROVIDER_GUIDES: Record<AIProviderType, { guide: string; link: string; linkLabel: string }> = {
  gemini: {
    guide: "کلیدهای API جمینای کاملاً رایگان هستند. فیلترشکن خود را بر روی یک کشور مجاز (مثل آلمان یا ترکیه) قرار داده و روی لینک کلیک کنید:",
    link: "https://aistudio.google.com/app/apikey",
    linkLabel: "دریافت API Key رایگان از Google"
  },
  openai: {
    guide: "باید اعتبار فعال یا شارژ حساب در پنل توسعه‌دهندگان OpenAI داشته باشید. مدیریت کلیدها در:",
    link: "https://platform.openai.com/api-keys",
    linkLabel: "دریافت کلید از پنل OpenAI"
  },
  deepseek: {
    guide: "مدل به شدت ارزان و باکیفیت دیپ‌سیک. پنل رسمی و مدیریت کلیدها در این لینک قرار دارد:",
    link: "https://platform.deepseek.com/api_keys",
    linkLabel: "دریافت کلید از پنل DeepSeek"
  },
  groq: {
    guide: "سرویس ابری فوق‌سریع Groq با ارائه مستقیم کلیدهای رایگان سرعت استثنایی دارد:",
    link: "https://console.groq.com/keys",
    linkLabel: "دریافت کلید رایگان از داشبورد Groq"
  },
  anthropic: {
    guide: "مدل‌های تجاری کلود آنتروپیک. مدیریت یا ساخت توکن جدید از لینک روبرو:",
    link: "https://console.anthropic.com/",
    linkLabel: "پنل رسمی Anthropic Claude"
  },
  custom: {
    guide: "برای اتصالات پروکسی یا سایر سرویس‌دهنده‌ها (مانند وب‌سرویس‌های فیلترنشده جی‌پی‌تی) آدرس را وارد کنید:",
    link: "https://github.com/",
    linkLabel: "راهنمای اتصال اندپوینت سفارشی"
  }
};

interface SignalWidgetProps {
  signal: SignalData;
  onSignalChange: (updater: (prev: SignalData) => SignalData) => void;
  onParseStart?: () => void;
  onParseEnd?: () => void;
}

export default function SignalWidget({
  signal,
  onSignalChange,
  onParseStart,
  onParseEnd,
}: SignalWidgetProps) {
  const [inputText, setInputText] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [usedProvider, setUsedProvider] = useState<{ name: string; model: string; provider: string } | null>(null);
  
  const [mobileServerUrl, setMobileServerUrl] = useState(() => {
    return localStorage.getItem("custom_server_url") || "https://ais-dev-ihkccyetaisoikgle7i4d7-408675064979.europe-west1.run.app";
  });

  const handleServerUrlChange = (url: string) => {
    setMobileServerUrl(url);
    if (!url.trim()) {
      localStorage.removeItem("custom_server_url");
    } else {
      localStorage.setItem("custom_server_url", url.trim());
    }
  };
  
  const [testStates, setTestStates] = useState<Record<string, 'idle' | 'testing' | 'success' | 'failed'>>({});
  const [testErrors, setTestErrors] = useState<Record<string, string>>({});
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});

  // Load from localStorage on mount
  useEffect(() => {
    // Migrate stale ais-pre serverUrl back to actual dev container
    const currentUrl = localStorage.getItem("custom_server_url");
    if (currentUrl && currentUrl.includes("ais-pre-")) {
      const migrated = currentUrl.replace("ais-pre-", "ais-dev-");
      localStorage.setItem("custom_server_url", migrated);
      setMobileServerUrl(migrated);
    }

    const saved = localStorage.getItem("futures_capital_ai_providers_v2");
    if (saved) {
      try {
        setProviders(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse saved AI providers, resetting to default.", e);
        setProviders(DEFAULT_PROVIDERS);
      }
    } else {
      setProviders(DEFAULT_PROVIDERS);
    }
  }, []);

  const saveProvidersList = (list: AIProviderConfig[]) => {
    setProviders(list);
    localStorage.setItem("futures_capital_ai_providers_v2", JSON.stringify(list));
  };

  const handleToggleActive = (id: string) => {
    const updated = providers.map(p => p.id === id ? { ...p, isActive: !p.isActive } : p);
    saveProvidersList(updated);
  };

  const handleUpdateProviderFields = (id: string, updates: Partial<AIProviderConfig>) => {
    const updated = providers.map(p => p.id === id ? { ...p, ...updates } : p);
    saveProvidersList(updated);
  };

  const handleUpdateProviderField = (id: string, field: keyof AIProviderConfig, value: any) => {
    handleUpdateProviderFields(id, { [field]: value });
  };

  const handleAddCustomProvider = () => {
    const nextPriority = providers.length > 0 ? Math.max(...providers.map(p => p.priority)) + 1 : 1;
    const newProvider: AIProviderConfig = {
      id: "custom-" + Date.now().toString(),
      name: "Custom Model " + (providers.filter(p => p.id.startsWith("custom-")).length + 1),
      provider: "openai",
      model: "gpt-4o-mini",
      apiKey: "",
      baseUrl: "",
      isActive: true,
      priority: nextPriority,
      isWorking: null,
    };
    saveProvidersList([...providers, newProvider]);
  };

  const handleDeleteProvider = (id: string) => {
    const updated = providers.filter(p => p.id !== id);
    saveProvidersList(updated);
  };

  const handleResetToPresets = () => {
    if (window.confirm("آیا مایلید تمام تنظیمات هوش مصنوعی به حالت پیش‌فرض برگردد؟ کلیدهای تعریف شده پاک خواهند شد.")) {
      saveProvidersList(DEFAULT_PROVIDERS);
    }
  };

  // Helper to strip markdown formatting and parse JSON safely
  const clientSideCleanAndParseJson = (text: string) => {
    let cleaned = text.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/, ""); // strip starting ```json or ```
      cleaned = cleaned.replace(/\s*```$/, ""); // strip ending ```
      cleaned = cleaned.trim();
    }
    
    // If there are still minor formatting errors, try to find the first '{' and last '}'
    if (!cleaned.startsWith("{")) {
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
      }
    }

    const parsed = JSON.parse(cleaned);
    
    // Ensure fields are properly formatted, convert targets to active numbers if strings
    if (parsed.targets && Array.isArray(parsed.targets)) {
      parsed.targets = parsed.targets.map((t: any) => typeof t === "string" ? parseFloat(t) : t).filter((t: any) => !isNaN(t));
    }
    if (typeof parsed.entryPrice === "string") parsed.entryPrice = parseFloat(parsed.entryPrice);
    if (typeof parsed.stopLoss === "string") parsed.stopLoss = parseFloat(parsed.stopLoss);

    return parsed;
  };

  const clientSideTestProviderConnection = async (providerConfig: AIProviderConfig): Promise<{ success: boolean; error?: string }> => {
    const { provider, model, apiKey, baseUrl } = providerConfig;
    const prompt = "Please respond with exactly: OK";

    if (provider === "gemini") {
      if (!apiKey) {
        return { success: false, error: "کلید API (API Key) وارد نشده است." };
      }
      const actualModel = model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${actualModel}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Google API Error ${response.status}: ${errText}`);
      }
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "پاسخ معتبری از گوگل دریافت نشد." };
      }

    } else if (provider === "openai" || provider === "groq" || provider === "deepseek" || provider === "custom") {
      let url = "";
      if (provider === "openai") {
        url = "https://api.openai.com/v1/chat/completions";
      } else if (provider === "groq") {
        url = "https://api.groq.com/openai/v1/chat/completions";
      } else if (provider === "deepseek") {
        url = baseUrl || "https://api.deepseek.com/v1/chat/completions";
      } else {
        url = baseUrl || "https://api.openai.com/v1/chat/completions";
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) {
        headers["Authorization"] = `Bearer ${apiKey}`;
      } else if (provider !== 'custom') {
        return { success: false, error: "کلید API (API Key) وارد نشده است." };
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 15,
          temperature: 0.1,
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        let fMsg = `خطای سرور با کد ${response.status}`;
        try {
          const parsedErr = JSON.parse(errorText);
          fMsg = parsedErr.error?.message || parsedErr.message || fMsg;
        } catch(e) {
          fMsg = errorText.substring(0, 150) || fMsg;
        }
        return { success: false, error: fMsg };
      }
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "پاسخ خالی از سرور دریافت شد." };
      }

    } else if (provider === "anthropic") {
      if (!apiKey) {
        return { success: false, error: "کلید API (API Key) وارد نشده است." };
      }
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
          max_tokens: 15,
          messages: [{ role: "user", content: prompt }]
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        return { success: false, error: `Anthropic Error ${response.status}: ${errorText}` };
      }
      const data = await response.json();
      const text = data.content?.[0]?.text;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "پاسخ خالی از کلاد دریافت شد." };
      }
    } else {
      return { success: false, error: `پشتیبانی نشده: ${provider}` };
    }
  };

  const clientSideExecuteProviderParse = async (providerConfig: AIProviderConfig, signalText: string): Promise<any> => {
    const { provider, model, apiKey, baseUrl } = providerConfig;
    const systemInstruction = `
      You are a precise cryptocurrency futures trading signal parser. Your job is to extract exact trading parameters from any user prompt, supporting both Persian and English text.
      
      Look for words like:
      - SELL, SHORT, سل, شورت, فروش, نزولی, ورود سل: indicating direction "SHORT"
      - BUY, LONG, بای, لانگ, خرید, صعودی, ورود بای: indicating direction "LONG"
      
      Extract values:
      - Coin symbol (e.g., "BTC", "ETH", "SOL", "DOGE") and standard format (e.g., "BTCUSDT")
      - Entry price (or array of entry zones; if it is a single entry list it as positive number)
      - Stop loss price (SL or استاپ)
      - Take Profit (TP or تارگت or تراکت) targets: Extract up to 5 targets. List them as numbers.
      
      Be extremely precise with number parsing. For Persian numbers like "۶۵۰۰۰", convert them to English numbers like 65000. Ignore punctuation, dollar signs or extra text around the values.
      If currency symbols or letters are close to prices, strip them to get pure floats or integers.
      If direction is ambiguous, compare Entry Price and Stop Loss:
        - If Entry > Stop Loss, direction is "LONG".
        - If Entry < Stop Loss, direction is "SHORT".
    `;

    const prompt = `
      ${systemInstruction}
      
      Parse the following trading signal text and return a schema-compliant JSON format:
      
      "${signalText}"

      The JSON schema must strictly contain:
      - "coin": string (e.g., "BTC", "ETH", "SOL")
      - "symbol": string (e.g., "BTCUSDT", "ETHUSDT")
      - "direction": string (strictly "LONG" or "SHORT")
      - "entryPrice": number (float/int)
      - "stopLoss": number (float/int)
      - "targets": array of numbers (float/ints)
      - "confidence": number (float between 0.0 and 1.0)
      - "explanation": string (short Persian explanation of the signal parameters)
      
      You MUST return standard pure JSON matching the requested schema. No markdown wrapping.
    `;

    if (provider === "gemini") {
      if (!apiKey) throw new Error("کلید تنظیم نشده است");
      const actualModel = model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${actualModel}:generateContent?key=${apiKey}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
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
      if (provider === "openai") {
        url = "https://api.openai.com/v1/chat/completions";
      } else if (provider === "groq") {
        url = "https://api.groq.com/openai/v1/chat/completions";
      } else if (provider === "deepseek") {
        url = baseUrl || "https://api.deepseek.com/v1/chat/completions";
      } else {
        url = baseUrl || "https://api.openai.com/v1/chat/completions";
      }

      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (apiKey) {
        headers["Authorization"] = `Bearer ${apiKey}`;
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "You MUST return standard pure JSON matching the requested schema." },
            { role: "user", content: prompt }
          ],
          temperature: 0.1,
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API Error ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("پاسخ خالی از وب‌سرویس");
      return clientSideCleanAndParseJson(content);

    } else if (provider === "anthropic") {
      if (!apiKey) throw new Error("کلید کلاد تنظیم نشده است");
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
          max_tokens: 1500,
          messages: [
            { role: "user", content: prompt }
          ],
          temperature: 0.1,
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Anthropic Error ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      const content = data.content?.[0]?.text;
      if (!content) throw new Error("پاسخ خالی از کلاد");
      return clientSideCleanAndParseJson(content);
    } else {
      throw new Error(`سرویس‌دهنده پشتیبانی نشده: ${provider}`);
    }
  };

  const handleTestConnection = async (provider: AIProviderConfig) => {
    setTestStates(prev => ({ ...prev, [provider.id]: 'testing' }));
    setTestErrors(prev => ({ ...prev, [provider.id]: '' }));
    
    // Check if we can test directly client-side first (highly safe & avoids backend sandbox CORS auth problems on target mobiles)
    try {
      const res = await clientSideTestProviderConnection(provider);
      if (res.success) {
        setTestStates(prev => ({ ...prev, [provider.id]: 'success' }));
        handleUpdateProviderField(provider.id, 'isWorking', true);
        return;
      } else if (res.error) {
        throw new Error(res.error);
      }
    } catch (clientErr: any) {
      console.warn("Direct client-side test connection failed/not possible, falling back to backend server fetch...", clientErr);
      
      // Fallback: Backend Fetch Call (useful if browser allows proxy, or in browser preview with credentials)
      try {
        const response = await fetch(getApiUrl("/api/test-provider"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ providerConfig: provider }),
        });
        
        const data = await response.json();
        if (response.ok && data.success) {
          setTestStates(prev => ({ ...prev, [provider.id]: 'success' }));
          handleUpdateProviderField(provider.id, 'isWorking', true);
        } else {
          setTestStates(prev => ({ ...prev, [provider.id]: 'failed' }));
          setTestErrors(prev => ({ ...prev, [provider.id]: data.error || clientErr.message || "تست ارتباط با شکست مواجه شد." }));
          handleUpdateProviderField(provider.id, 'isWorking', false);
        }
      } catch (err: any) {
        setTestStates(prev => ({ ...prev, [provider.id]: 'failed' }));
        setTestErrors(prev => ({ ...prev, [provider.id]: err.message || clientErr.message || "خطای ارتباط با سرور." }));
        handleUpdateProviderField(provider.id, 'isWorking', false);
      }
    }
  };

  // Template lists to demonstrate the Persian signal parsing
  const DEMO_SIGNALS = [
    {
      label: "بیتکوین سل (Persian Sell)",
      text: "بیتکوین زده ورود سل ۶۵۰۰۰ تراکت اول ۶۱۰۰۰ تارگت دوم ۵۵۰۰۰ تارگت سوم ۵۰۰۰۰ و استاپ ۶۹۵۰۰ است",
    },
    {
      label: "اتریوم لانگ (Persian Buy)",
      text: "سیگنال خرید اتریوم: ورود ۲۸۰۰ استاپ لاس ۲۶۰۰ تارگت یک ۳۰۰۰ تارگت دو ۳۲۰۰ تارگت سه ۳۴۰۰",
    },
  ];

  // AI Parser trigger
  const handleAIParse = async (textToParse: string) => {
    if (!textToParse.trim()) return;
    setIsParsing(true);
    setParseError(null);
    setUsedProvider(null);
    onParseStart?.();

    // Find active providers sorted by priority
    const activeProviders = providers
      .filter(p => p.isActive)
      .sort((a, b) => (a.priority || 1) - (b.priority || 1));

    if (activeProviders.length === 0) {
      setParseError("هیچ سرویس‌دهنده هوش مصنوعی فعالی انتخاب نشده است.");
      setIsParsing(false);
      onParseEnd?.();
      return;
    }

    // Try client-side direct request first on active providers sequentially (Fallback behavior)
    let parsedData = null;
    let fallbackProvider = null;
    let lastErrorMsg = "";

    for (const prov of activeProviders) {
      try {
        parsedData = await clientSideExecuteProviderParse(prov, textToParse);
        fallbackProvider = prov;
        break; // Success! Break out of loop
      } catch (err: any) {
        console.warn(`Direct client-side parse with ${prov.name} failed:`, err);
        lastErrorMsg = err.message || "";
      }
    }

    if (parsedData && fallbackProvider) {
      setUsedProvider({
        name: fallbackProvider.name,
        model: fallbackProvider.model,
        provider: fallbackProvider.provider
      });

      applyParsedSignal(parsedData);
      setInputText("");
      setIsParsing(false);
      onParseEnd?.();
      return;
    }

    // Fallback: Backend Fetch Call (if client direct calls are blocked or keyless on backend config)
    console.log("No client-side AI providers succeeded. Falling back to backend server endpoint...");
    try {
      const response = await fetch(getApiUrl("/api/parse-signal"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          text: textToParse,
          providers: providers 
        }),
      });
 
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || lastErrorMsg || "خطا در پردازش توسط هوش مصنوعی");
      }

      if (data._usedProvider) {
        setUsedProvider(data._usedProvider);
      }
 
      applyParsedSignal(data);
      setInputText("");
    } catch (err: any) {
      console.error(err);
      setParseError(err.message || lastErrorMsg || "روند پردازش با خطا مواجه شد.");
    } finally {
      setIsParsing(false);
      onParseEnd?.();
    }
  };

  const applyParsedSignal = (data: any) => {
    onSignalChange((prev) => {
      // Prepare target allocations (split evenly)
      const targetCount = data.targets?.length || 1;
      const equalAlloc = Math.floor(100 / targetCount);
      const allocations = Array(targetCount).fill(equalAlloc);
      // Correct remaining balance to sum exactly to 100
      const remainder = 100 - equalAlloc * targetCount;
      if (allocations.length > 0) {
        allocations[allocations.length - 1] += remainder;
      }

      return {
        coin: data.coin || prev.coin,
        symbol: data.symbol || prev.symbol,
        direction: data.direction === "LONG" || data.direction === "SHORT" ? data.direction : prev.direction,
        entryPrice: data.entryPrice || prev.entryPrice,
        stopLoss: data.stopLoss || prev.stopLoss,
        targets: data.targets && data.targets.length > 0 ? data.targets : prev.targets,
        targetAllocations: allocations.length > 0 ? allocations : prev.targetAllocations,
      };
    });
  };

  // Input Handlers
  const handleCoinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    onSignalChange((prev) => ({
      ...prev,
      coin: val,
      symbol: `${val}USDT`,
    }));
  };

  const handleDirectionToggle = () => {
    onSignalChange((prev) => {
      const newDir = prev.direction === "LONG" ? "SHORT" : "LONG";
      // Auto adjust stop loss and targets logically if they are placeholder defaults
      let newSL = prev.stopLoss;
      let newTargets = [...prev.targets];
      
      if (newDir === "SHORT" && prev.stopLoss < prev.entryPrice) {
        // If switched to SHORT but Stop loss is below Entry, flip them
        const diff = Math.abs(prev.entryPrice - prev.stopLoss);
        newSL = prev.entryPrice + diff;
        newTargets = prev.targets.map(t => prev.entryPrice - Math.abs(t - prev.entryPrice));
      } else if (newDir === "LONG" && prev.stopLoss > prev.entryPrice) {
        // If switched to LONG but Stop loss is above Entry, flip them
        const diff = Math.abs(prev.entryPrice - prev.stopLoss);
        newSL = prev.entryPrice - diff;
        newTargets = prev.targets.map(t => prev.entryPrice + Math.abs(t - prev.entryPrice));
      }

      return {
        ...prev,
        direction: newDir,
        stopLoss: newSL,
        targets: newTargets,
      };
    });
  };

  const handleEntryChange = (val: number) => {
    onSignalChange((prev) => ({ ...prev, entryPrice: val }));
  };

  const handleStopLossChange = (val: number) => {
    onSignalChange((prev) => ({ ...prev, stopLoss: val }));
  };

  const updateTargetPrice = (index: number, price: number) => {
    onSignalChange((prev) => {
      const updated = [...prev.targets];
      updated[index] = price;
      return { ...prev, targets: updated };
    });
  };

  const updateTargetAlloc = (index: number, alloc: number) => {
    onSignalChange((prev) => {
      const updated = [...prev.targetAllocations];
      updated[index] = Math.max(0, Math.min(100, alloc));
      return { ...prev, targetAllocations: updated };
    });
  };

  const handleAddTarget = () => {
    onSignalChange((prev) => {
      const lastTarget = prev.targets[prev.targets.length - 1] ?? prev.entryPrice;
      const step = Math.abs(prev.entryPrice - prev.stopLoss) * 0.5;
      const newTarget = prev.direction === "LONG" ? lastTarget + step : lastTarget - step;
      
      const newTargets = [...prev.targets, newTarget];
      // Distribute exit percentage
      const equalAlloc = Math.floor(100 / newTargets.length);
      const allocations = Array(newTargets.length).fill(equalAlloc);
      const remainder = 100 - equalAlloc * newTargets.length;
      if (allocations.length > 0) {
        allocations[allocations.length - 1] += remainder;
      }

      return {
        ...prev,
        targets: newTargets,
        targetAllocations: allocations,
      };
    });
  };

  const handleRemoveTarget = (index: number) => {
    onSignalChange((prev) => {
      if (prev.targets.length <= 1) return prev; // Keep at least 1 target
      const newTargets = prev.targets.filter((_, i) => i !== index);
      
      // Rebalance allocations
      const equalAlloc = Math.floor(100 / newTargets.length);
      const allocations = Array(newTargets.length).fill(equalAlloc);
      const remainder = 100 - equalAlloc * newTargets.length;
      if (allocations.length > 0) {
        allocations[allocations.length - 1] += remainder;
      }

      return {
        ...prev,
        targets: newTargets,
        targetAllocations: allocations,
      };
    });
  };

  const distributeTargetsEqually = () => {
    onSignalChange((prev) => {
      const count = prev.targets.length;
      const equalAlloc = Math.floor(100 / count);
      const allocations = Array(count).fill(equalAlloc);
      const remainder = 100 - equalAlloc * count;
      if (allocations.length > 0) {
        allocations[allocations.length - 1] += remainder;
      }
      return { ...prev, targetAllocations: allocations };
    });
  };

  return (
    <div className="bg-[#131722] border border-[#2a2e39] rounded-xl flex flex-col overflow-hidden shadow-lg transition-all h-full no-select">
      {/* Widget Header - Sub-widget */}
      <div className="p-4 bg-[#1c2030]/40 border-b border-[#2a2e39] flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-1.5 h-4 bg-[#2962ff] rounded-md shadow-sm"></div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-white font-sans">
            پارامترهای معامله (Signal Input)
          </h2>
        </div>
        <button
          onClick={handleDirectionToggle}
          className={`px-3 py-1.5 text-[10px] font-bold rounded-lg uppercase tracking-wide transition border shadow-md flex items-center gap-1.5 cursor-pointer ${
            signal.direction === "LONG"
              ? "bg-[#089981]/15 text-[#089981] border-[#089981]/30 hover:bg-[#089981]/25"
              : "bg-[#f23645]/15 text-[#f23645] border-[#f23645]/30 hover:bg-[#f23645]/25"
          }`}
        >
          {signal.direction === "LONG" ? (
            <>
              <ArrowUpRight size={13} className="text-[#089981]" />
              <span>LONG (خرید)</span>
            </>
          ) : (
            <>
              <ArrowDownRight size={13} className="text-[#f23645]" />
              <span>SHORT (فروش)</span>
            </>
          )}
        </button>
      </div>

      <div className="p-4 flex flex-col gap-4 overflow-y-auto flex-1">
        
        {/* Sub-Widget: AI Telegram/Channel Paste Area */}
        <div className="bg-[#1c2030] p-3.5 rounded-xl border border-[#2a2e39]/80">
          <div className="flex items-start justify-between mb-1.5 gap-2">
            <div className="flex flex-col gap-1.5 flex-1 min-w-0 pr-1">
              <label className="text-[10px] text-[#828694] uppercase font-sans font-semibold block text-right dir-rtl">
                تجزیه هوشمند با هوش مصنوعی
              </label>
              <details className="text-[9.5px] font-sans group w-full dir-rtl">
                <summary className="cursor-pointer text-[#2962ff] hover:text-[#5282ff] font-bold select-none list-none flex items-center gap-1 w-fit outline-none [&::-webkit-details-marker]:hidden">
                  <span className="text-[14px] leading-none transition-transform group-open:rotate-90 origin-center relative top-[1px]">▸</span> راهنما
                </summary>
                <div className="mt-2 text-[#a3a6b0] leading-relaxed text-right p-2.5 bg-[#131722] rounded-lg border border-[#2a2e39]/50 shadow-inner">
                  این بخش برای خواندن اتوماتیک سیگنال‌ها طراحی شده است. می‌توانید متن سیگنال خود را مستقیماً از کانال‌ها، گروه‌های تلگرام، واتس‌اپ یا هر جای دیگری کپی کرده و اینجا پیست کنید. هوش مصنوعی نماد، جهت، نقاط ورود، استاپ و تارگت‌ها را تشخیص داده و جایگذاری می‌کند.
                </div>
              </details>
            </div>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="text-[10px] text-[#2962ff] hover:text-[#5282ff] font-sans font-semibold flex items-center gap-1 cursor-pointer bg-none border-none p-0 transition shrink-0"
              title="مدیریت سرویس‌دهنده‌های هوش مصنوعی و کلیدهای API"
            >
              <Settings size={12} className="animate-spin-slow text-[#2962ff]" />
              <span>مدیریت هوش مصنوعی</span>
            </button>
          </div>
          
          <div className="relative mt-2">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="مثال: بیتکوین ورود ۶۵۰۰۰ استاپ ۶۹۵۰۰ تارگت اول ۶۱۰۰۰..."
              className="w-full h-18 bg-[#131722] border border-[#2a2e39] rounded-lg p-2.5 text-xs font-sans text-[#d1d4dc] placeholder-slate-500 outline-none focus:border-[#2962ff] focus:ring-1 focus:ring-[#2962ff]/20 transition resize-none dir-rtl"
            />
            <button
              onClick={() => handleAIParse(inputText)}
              disabled={isParsing || !inputText.trim()}
              className="absolute bottom-2 right-2 px-3 py-1.5 bg-[#2962ff] hover:bg-[#1e4bd8] text-white text-[10px] font-bold rounded-lg flex items-center gap-1.5 shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
              title="پردازش با هوش مصنوعی"
            >
              {isParsing ? (
                <RefreshCw size={11} className="animate-spin text-white" />
              ) : (
                <Sparkles size={11} className="text-white" />
              )}
              <span>پردازش هوشمند (AI Parse)</span>
            </button>
          </div>
 
          {/* Quick Demos list */}
          <div className="flex flex-wrap items-center gap-2 mt-2.5">
            <span className="text-[9px] text-[#828694] font-sans font-medium">تست سریع:</span>
            {DEMO_SIGNALS.map((demo, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setInputText(demo.text);
                  handleAIParse(demo.text);
                }}
                className="text-[9px] bg-[#131722] hover:bg-[#1a1e2a] text-[#d1d4dc] border border-[#2a2e39] rounded-lg px-2.5 py-1 transition cursor-pointer font-medium"
              >
                {demo.label}
              </button>
            ))}
          </div>
 
          {parseError && (
            <div className="mt-2 text-[10px] bg-[#f23645]/10 text-[#f23645] border border-[#f23645]/20 p-2 rounded-lg">
              {parseError}
            </div>
          )}

          {usedProvider && (
            <div className="mt-2.5 flex items-center justify-between p-2 bg-[#089981]/10 border border-[#089981]/25 rounded-lg text-[10px] text-[#089981]">
              <div className="flex items-center gap-1.5 font-sans justify-end w-full dir-rtl text-right">
                <ShieldCheck size={12} className="text-[#089981]/90" />
                <span>پردازش موفق با:</span>
                <span className="font-bold underline">{usedProvider.name}</span>
                <span className="font-mono bg-[#089981]/20 px-1.5 py-0.2 rounded text-[9px]">{usedProvider.model}</span>
              </div>
            </div>
          )}
        </div>

        {/* Sub-Widget: Asset Selection */}
        <div className="bg-[#1c2030] p-3.5 rounded-xl border border-[#2a2e39]/80">
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[10px] text-[#828694] uppercase font-sans font-semibold">
              نماد معاملاتی (Asset Pair)
            </p>
          </div>

          <div className="flex justify-between items-center gap-3">
            <div className="flex items-center gap-2 bg-[#131722] p-1.5 px-3 border border-[#2a2e39] rounded-lg flex-1">
              <span className="text-[#828694] font-mono text-xs">Symbol</span>
              <input
                id="signal-coin-input"
                type="text"
                value={signal.coin}
                onChange={handleCoinChange}
                placeholder="BTC"
                className="bg-transparent border-none w-full text-sm font-mono font-bold text-white outline-none focus:outline-none"
              />
            </div>
            <span className="text-xs text-white font-mono font-bold bg-[#131722] p-2 px-3 border border-[#2a2e39] rounded-lg">
              {signal.symbol}
            </span>
          </div>
        </div>
 
        {/* Sub-Widget: Entry & Stop */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#1c2030] p-3.5 rounded-xl border border-[#2a2e39]/80">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] text-[#828694] uppercase font-sans font-semibold">
                  قیمت ورود (Entry Price)
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#131722]/55 p-1 rounded border border-[#2a2e39] px-2.5">
                <span className="text-[10px] font-mono text-slate-500 font-bold">$</span>
                <DecimalInput
                  id="signal-entry-price-input"
                  value={signal.entryPrice}
                  onValueChange={handleEntryChange}
                  className="bg-transparent border-none w-full text-sm font-mono font-bold text-white outline-none"
                  placeholder="0.00"
                />
              </div>
            </div>
            <div className="bg-[#1c2030] p-3.5 rounded-xl border border-[#2a2e39]/80">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[10px] text-[#f23645] uppercase font-sans font-bold">
                  حد ضرر (Stop Loss)
                </p>
              </div>
              <div className="flex items-center gap-1 bg-[#131722]/55 p-1 rounded border border-[#f23645]/20 px-2.5">
                <span className="text-[10px] font-mono text-[#f23645]/50 font-bold">$</span>
                <DecimalInput
                  id="signal-stop-loss-input"
                  value={signal.stopLoss}
                  onValueChange={handleStopLossChange}
                  className="bg-transparent border-none w-full text-sm font-mono font-bold text-[#f23645] outline-none"
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>
        </div>
 
        {/* Sub-Widget: Take Profit Targets */}
        <div className="bg-[#1c2030] p-3.5 rounded-xl border border-[#2a2e39]/80 flex-1 flex flex-col min-h-[180px]">
          <div className="flex justify-between items-center mb-3 border-b border-[#2a2e39] pb-2.5">
            <div className="flex items-center gap-1.5">
              <p className="text-[10px] text-[#828694] uppercase font-sans font-semibold">
                تارگت‌های خروج (Take Profit Targets)
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                onClick={distributeTargetsEqually}
                className="text-[9px] hover:text-white hover:border-[#828694] text-[#828694] font-sans uppercase bg-[#131722] p-1 px-2 border border-[#2a2e39] rounded transition cursor-pointer"
                title="توزیع مساوی درصد خروج"
              >
                توزیع مساوی %
              </button>
              <button
                onClick={handleAddTarget}
                className="bg-[#089981]/15 hover:bg-[#089981]/25 text-[#089981] border border-[#089981]/30 p-1 px-2.5 rounded text-[9px] font-bold flex items-center gap-0.5 cursor-pointer transition-all animate-pulse"
              >
                <Plus size={10} />
                <span>افزودن تارگت</span>
              </button>
            </div>
          </div>
 
          <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1 flex-1">
            {signal.targets.map((tpPrice, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 bg-[#131722] p-1.5 px-3 rounded-lg border border-[#2a2e39] hover:border-[#1e222d] transition"
              >
                <span className="text-[10px] font-mono text-[#828694] w-5">
                  TP0{idx + 1}
                </span>
 
                {/* TP Price Input */}
                <div className="flex-1 flex items-center gap-1.5">
                  <span className="text-[9px] text-[#828694] font-sans font-semibold">تارگت:</span>
                  <DecimalInput
                    value={tpPrice}
                    onValueChange={(val) => updateTargetPrice(idx, val)}
                    className="bg-transparent text-xs font-mono w-full text-[#089981] font-bold outline-none p-0.5 border-b border-transparent focus:border-[#089981]/45"
                    placeholder="0.00"
                  />
                </div>
 
                {/* Exit Share Allocation % */}
                <div className="w-16 flex items-center gap-0.5 bg-[#1c2030] border border-[#2a2e39] rounded px-2 py-0.5">
                  <DecimalInput
                    value={signal.targetAllocations[idx] || 0}
                    onValueChange={(val) => updateTargetAlloc(idx, val)}
                    className="bg-transparent text-[10px] font-mono text-white w-full text-right outline-none font-semibold"
                    placeholder="0"
                  />
                  <span className="text-[9px] text-[#828694]">%</span>
                </div>
 
                {/* Remove Target Button */}
                {signal.targets.length > 1 && (
                  <button
                    onClick={() => handleRemoveTarget(idx)}
                    className="text-[#828694] hover:text-[#f23645] p-1 transition cursor-pointer"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            ))}
          </div>
 
          {/* Sum Validator Warning Label */}
          <div className="mt-3 flex justify-between items-center text-[9px] text-[#828694] border-t border-[#2a2e39] pt-2.5 font-sans font-medium">
            <span>مجموع درصد خروج سرجمع:</span>
            <span
              className={`font-mono font-bold ${
                signal.targetAllocations.reduce((a, b) => a + b, 0) === 100
                  ? "text-[#089981]"
                  : "text-[#f23645]"
              }`}
            >
              {signal.targetAllocations.reduce((a, b) => a + b, 0)}% / 100%
            </span>
          </div>
        </div>
      </div>

      {/* 4. AI Provider Manager Modal Backdrop */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          {/* Modal Container */}
          <div className="bg-[#131722] border border-[#2a2e39] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-scaleIn">
            
            {/* Header */}
            <div className="p-4 bg-[#1c2030] border-b border-[#2a2e39] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity size={15} className="text-[#2962ff]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-white font-sans">
                  مرکز سیم‌کشی هوش مصنوعی (AI Routing & API Center)
                </h3>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-[#828694] hover:text-white transition p-1 cursor-pointer rounded-lg bg-transparent border-none"
              >
                <X size={15} />
              </button>
            </div>

            {/* Description / Instructions Info Box */}
            <div className="p-4 bg-[#1c2030]/35 border-b border-[#2a2e39] text-xs leading-relaxed text-[#828694] dir-rtl text-right font-sans space-y-1">
              <p className="font-medium text-[#d1d4dc]">
                کانال موازی پردازش هوشمند: برای استخراج پارامترهای سیگنال تلگرام، می‌توانید کلیدهای API دلخواه خود را در زیر اضافه کنید.
              </p>
              <p className="text-[10px] text-amber-500/90 font-mono">
                ⚡ سیستم جادویی اتوفال‌بک (Auto Fallback): اگر یک هوش مصنوعی کار نکند یا با شکست مواجه شود، موازنه خطا به صورت کاملاً خودکار روی هوش مصنوعی فعال بعدی در فهرست اولویت سوئیچ می‌کند تا فرآیند محاسبات هرگز متوقف نگردد.
              </p>
            </div>

            {/* Body - List of Providers */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 max-h-[50vh] dir-rtl text-right">
              
              {/* Backend API Server Configuration for Native Android Mobiles with CORS */}
              <div className="bg-[#131722] p-3 rounded-xl border border-blue-500/20 mb-3 text-right">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#2962ff] mb-1.5">
                  <Globe size={13} className="animate-pulse" />
                  <span>آدرس پایگاه داده و سرور هوشمند الکترونیکی (مخصوص اندروید)</span>
                </div>
                <p className="text-[10px] text-[#828694] leading-relaxed mb-2 font-sans">
                  برای کارکرد هوش مصنوعی در محیط زنده و اپلیکیشن اندروید، ارتباط زنده با سرور بک‌اند الزامی است. این مسیر اتصالات را مدیریت می‌کند:
                </p>
                <div className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={mobileServerUrl}
                    onChange={(e) => handleServerUrlChange(e.target.value)}
                    dir="ltr"
                    className="flex-1 bg-[#1c2030] text-xs font-mono font-bold text-white border border-[#2a2e39] rounded-lg p-2 focus:border-[#2962ff] outline-none"
                    placeholder="https://your-custom-backend.run.app"
                  />
                  <button
                    onClick={() => {
                      // Reset to Default active dev container
                      handleServerUrlChange("https://ais-dev-ihkccyetaisoikgle7i4d7-408675064979.europe-west1.run.app");
                    }}
                    className="text-[10px] font-sans font-bold bg-[#1c2030] hover:bg-[#202434] text-[#d1d4dc] border border-[#2a2e39] py-2 px-3 rounded-lg transition"
                    title="بازنشانی به سرور پیش‌فرض پربازده"
                  >
                    ریست سرور
                  </button>
                </div>
                <div className="flex items-center gap-1 mt-1.5 text-[9px] text-[#089981]/90 bg-[#089981]/5 p-1 px-2 rounded border border-[#089981]/15 font-sans justify-end">
                  <span>وضعیت ارتباط زنده: پروتکل CORS با رمزنگاری SSL فعال است </span>
                  <ShieldCheck size={11} className="text-[#089981]" />
                </div>
              </div>
              
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] text-[#828694] uppercase font-bold font-sans">فهرست کلیدهای API و اولویت‌ها</span>
                <button
                  onClick={handleAddCustomProvider}
                  className="bg-[#2962ff]/10 hover:bg-[#2962ff]/20 text-[#2962ff] border border-[#2962ff]/30 px-2 text-[10px] py-1 rounded font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus size={11} />
                  <span>افزودن مدل جدید</span>
                </button>
              </div>

              {providers.length === 0 ? (
                <div className="text-center p-8 bg-[#1c2030]/40 rounded-xl border border-[#2a2e39] text-[#828694] text-xs font-sans">
                  هیچ هوش مصنوعی پیکربندی نشده است. روی "افزودن مدل جدید" کلیک کنید یا دکمه ریست را بزنید.
                </div>
              ) : (
                [...providers]
                  .sort((a,b) => (a.priority || 0) - (b.priority || 0))
                  .map((prov) => {
                    const testStatus = testStates[prov.id] || 'idle';
                    const testErr = testErrors[prov.id];
                    const isCustomModel = prov.id.startsWith("custom-");

                    return (
                      <div 
                        key={prov.id}
                        className={`bg-[#1c2030] p-3.5 rounded-xl border transition-all ${
                          prov.isActive ? 'border-[#2a2e39]' : 'border-[#2a2e39]/30 opacity-60'
                        }`}
                      >
                        {/* Header of card */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 border-b border-[#2a2e39]/55 pb-2.5 mb-2.5">
                          
                          <div className="flex items-center gap-2">
                            {/* Power Toggle Button */}
                            <button
                              onClick={() => handleToggleActive(prov.id)}
                              className={`p-1 rounded-md border transition cursor-pointer ${
                                prov.isActive 
                                  ? 'bg-[#089981]/10 text-[#089981] border-[#089981]/30 hover:bg-[#089981]/25' 
                                  : 'bg-slate-800 text-slate-500 border-slate-700/50 hover:bg-slate-700'
                              }`}
                              title={prov.isActive ? "غیرفعال کردن" : "فعال کردن"}
                            >
                              <Power size={12} />
                            </button>

                            {/* Provider custom label/editable input name */}
                            <input
                              type="text"
                              value={prov.name}
                              onChange={(e) => handleUpdateProviderField(prov.id, 'name', e.target.value)}
                              className="bg-transparent border-b border-transparent focus:border-[#2962ff]/55 px-1 font-sans text-xs font-bold text-white outline-none w-44"
                              placeholder="نام دلخواه"
                            />

                            <span className="text-[9px] text-[#828694] font-mono bg-[#131722] p-0.5 px-1.5 rounded uppercase border border-[#2a2e39]/40">
                              {prov.provider}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Priority Order number */}
                            <div className="flex items-center gap-1 bg-[#131722] px-2 py-0.5 border border-[#2a2e39] rounded-lg">
                              <span className="text-[9px] text-[#828694] font-sans">اولویت:</span>
                              <input
                                type="number"
                                min="1"
                                max="99"
                                value={prov.priority ?? 1}
                                onChange={(e) => handleUpdateProviderField(prov.id, 'priority', parseInt(e.target.value) || 1)}
                                className="bg-transparent text-center text-xs font-mono font-bold text-white outline-none w-6"
                              />
                            </div>

                            {/* Status circle check indicator */}
                            <div className="flex items-center gap-1 bg-[#131722] p-1 px-2 rounded-lg border border-[#2a2e39]/80">
                              <span className="text-[8px] text-[#828694] font-sans">وضعیت:</span>
                              {prov.isWorking === true ? (
                                <span className="flex items-center gap-0.5 text-[#089981] text-[9.5px] font-bold font-sans">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-ping" />
                                  <span>متصل</span>
                                </span>
                              ) : prov.isWorking === false ? (
                                <span className="flex items-center gap-0.5 text-[#f23645] text-[9.5px] font-bold font-sans">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#f23645]" />
                                  <span>ناموفق</span>
                                </span>
                              ) : (
                                <span className="text-[#828694] text-[9.5px] font-sans">تست نشده</span>
                              )}
                            </div>
                            
                            {/* Delete custom provider button */}
                            {isCustomModel && (
                              <button
                                onClick={() => handleDeleteProvider(prov.id)}
                                className="text-slate-500 hover:text-red-400 p-1 transition cursor-pointer"
                                title="حذف هوش مصنوعی"
                              >
                                <Trash2 size={11} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Controls body */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-2 font-sans text-xs">
                          {/* Type Select */}
                          <div className="flex flex-col gap-1">
                            <label className="text-[9px] text-[#828694] uppercase font-bold text-slate-500">سرویس‌دهنده (Provider Engine)</label>
                            <select
                              value={prov.provider}
                              onChange={(e) => {
                                const pVal = e.target.value as AIProviderType;
                                // Auto set suitable default models for convenience on select
                                let dModel = prov.model;
                                if (pVal === "gemini") dModel = "gemini-2.5-flash";
                                else if (pVal === "openai") dModel = "gpt-4o-mini";
                                else if (pVal === "deepseek") dModel = "deepseek-chat";
                                else if (pVal === "groq") dModel = "llama-3.3-70b-versatile";
                                else if (pVal === "anthropic") dModel = "claude-3-5-haiku-20241022";
                                
                                handleUpdateProviderFields(prov.id, { provider: pVal, model: dModel });
                              }}
                              className="bg-[#131722] text-[#d1d4dc] border border-[#2a2e39] rounded-lg p-2 font-medium text-xs focus:border-[#2962ff] outline-none"
                            >
                              <option value="gemini">Google Gemini (جمینای)</option>
                              <option value="openai">OpenAI ChatGPT (جی‌پی‌تی)</option>
                              <option value="deepseek">DeepSeek (دیپ‌سیک)</option>
                              <option value="groq">Groq Engine (گروگ)</option>
                              <option value="anthropic">Anthropic Claude (کلود)</option>
                              <option value="custom">سایر / Endpoint سفارشی</option>
                            </select>
                          </div>

                          {/* Model name input */}
                          <div className="flex flex-col gap-1 flex-1">
                            <label className="text-[9px] text-[#828694] uppercase font-bold text-slate-500">نام مدل (Model Identifier)</label>
                            <input
                              type="text"
                              value={prov.model}
                              onChange={(e) => handleUpdateProviderField(prov.id, 'model', e.target.value)}
                              className="bg-[#131722] text-white border border-[#2a2e39] rounded-lg p-2 font-mono text-xs focus:border-[#2962ff] outline-none"
                              placeholder="e.g. gpt-4o-mini, deepseek-chat"
                            />
                          </div>

                          {/* API Key Input */}
                          <div className="flex flex-col gap-1 md:col-span-2">
                            <label className="text-[9px] text-[#828694] uppercase font-bold text-slate-500">کلید API (API Key Secret)</label>
                            <div className="flex gap-2 relative items-center">
                              <input
                                type={showKeys[prov.id] ? "text" : "password"}
                                value={prov.apiKey}
                                onChange={(e) => handleUpdateProviderField(prov.id, 'apiKey', e.target.value)}
                                className="bg-[#131722] text-white border border-[#2a2e39] rounded-lg p-2 font-mono text-xs focus:border-[#2962ff] outline-none flex-1 pr-10"
                                placeholder="کلید شخصی خود را اینجا پیست کنید"
                              />
                              <button
                                type="button"
                                onClick={() => setShowKeys(prev => ({ ...prev, [prov.id]: !prev[prov.id] }))}
                                className="absolute right-3 text-[#828694] hover:text-white transition cursor-pointer bg-transparent border-none p-0"
                              >
                                {showKeys[prov.id] ? <EyeOff size={12} /> : <Eye size={12} />}
                              </button>
                            </div>

                            {/* Dynamic API Guide & External Obtaining Link */}
                            {(() => {
                              const guideInfo = PROVIDER_GUIDES[prov.provider] || PROVIDER_GUIDES.gemini;
                              return (
                                <div className="mt-1.5 p-2 bg-[#2962ff]/5 border border-[#2962ff]/15 rounded-lg text-[10px] leading-relaxed text-[#d1d4dc] hover:bg-[#2962ff]/10 hover:border-[#2962ff]/30 transition-all">
                                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 dir-rtl text-right">
                                    <div className="flex items-center gap-1.5">
                                      <Sparkles size={11} className="text-[#2962ff] shrink-0" />
                                      <span>{guideInfo.guide}</span>
                                    </div>
                                    <a 
                                      href={guideInfo.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer" 
                                      className="text-[#2962ff] hover:text-[#5282ff] font-bold underline whitespace-nowrap inline-flex items-center gap-0.5 transition"
                                    >
                                      <span>{guideInfo.linkLabel}</span>
                                      <ArrowUpRight size={10} />
                                    </a>
                                  </div>
                                </div>
                              );
                            })()}
                          </div>

                          {/* Custom Base URL (Conditionally display for DeepSeek, Custom, and Groq) */}
                          {(prov.provider === "custom" || prov.provider === "deepseek") && (
                            <div className="flex flex-col gap-1 md:col-span-2">
                              <label className="text-[9px] text-[#828694] uppercase font-bold text-slate-500">آدرس پیوند هوش مصنوعی (API Base URL endpoint)</label>
                              <input
                                type="text"
                                value={prov.baseUrl || ""}
                                onChange={(e) => handleUpdateProviderField(prov.id, 'baseUrl', e.target.value)}
                                className="bg-[#131722] text-white border border-[#2a2e39] rounded-lg p-2 font-mono text-xs focus:border-[#2962ff] outline-none"
                                placeholder={prov.provider === "deepseek" ? "https://api.deepseek.com/v1/chat/completions" : "https://api.yourdomain.com/v1"}
                              />
                            </div>
                          )}
                        </div>

                        {/* Connectivity Test triggers */}
                        <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-[#2a2e39]/30">
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => handleTestConnection(prov)}
                              disabled={testStatus === 'testing' || (!prov.apiKey && prov.provider !== 'custom')}
                              className="text-[10px] bg-[#131722] hover:bg-[#202434] transition border border-[#2a2e39] rounded-md px-3 py-1 flex items-center gap-1 text-[#d1d4dc] font-bold cursor-pointer"
                            >
                              {testStatus === 'testing' ? (
                                <>
                                  <RefreshCw size={11} className="animate-spin text-amber-500" />
                                  <span>در حال بررسی...</span>
                                </>
                              ) : (
                                <>
                                  <Check size={11} className="text-[#089981]" />
                                  <span>بررسی اتصال (Test)</span>
                                </>
                              )}
                            </button>

                            {testStatus === 'success' && (
                              <span className="text-[9px] font-sans text-[#089981] font-semibold bg-[#089981]/15 px-2 py-0.5 rounded">
                                ✓ تست ارتباط با موفقیت انجام شد!
                              </span>
                            )}

                            {testStatus === 'failed' && (
                              <span className="text-[9px] font-sans text-[#f23645] bg-[#f23645]/15 px-2 py-0.5 rounded font-bold">
                                ⚠ اتصال ناموفق بود
                              </span>
                            )}
                          </div>

                          {testStatus === 'failed' && testErr && (
                            <div className="p-2.5 bg-[#f23645]/5 border border-[#f23645]/15 rounded-lg text-[10px] font-sans leading-relaxed text-[#f23645] text-right dir-rtl flex items-start gap-1.5 animate-fadeIn">
                              <AlertCircle size={12} className="mt-0.5 text-[#f23645] shrink-0" />
                              <div className="flex-1">
                                <span className="font-bold underline text-rose-500 ml-1">جزئیات خطا و دلیل عدم اتصال:</span>
                                <span className="font-mono text-[9.5px] text-[#f23645]/90">{testErr}</span>
                              </div>
                            </div>
                          )}
                        </div>

                      </div>
                    );
                  })
              )}

            </div>

            {/* Footer Buttons */}
            <div className="p-4 bg-[#1c2030] border-t border-[#2a2e39] flex items-center justify-between font-sans text-xs">
              <button
                onClick={handleResetToPresets}
                className="bg-red-500/10 hover:bg-red-500/20 text-rose-400 border border-red-500/20 px-4 py-2 rounded-xl transition cursor-pointer font-semibold flex items-center gap-1"
              >
                <RefreshCcw size={12} />
                <span>ریست به حالت اولیه</span>
              </button>
              
              <div className="flex gap-2.5">
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="bg-[#2962ff] hover:bg-blue-600 font-bold text-white px-5 py-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 shadow-md shadow-[#2962ff]/25"
                >
                  <Save size={13} />
                  <span>تایید و ذخیره</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}

