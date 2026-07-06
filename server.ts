import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Enable CORS for mobile WebViews (such as Capacitor/Android running on https://localhost or http://localhost)
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, x-api-key, anthropic-version");
  res.setHeader("Access-Control-Max-Age", "86400"); // 1 day cache
  
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});

// Initialize Gemini SDK with telemetry header
const getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Warning: GEMINI_API_KEY is not defined in the environment.");
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// System instruction for accurate cryptocurrency signal extraction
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

// Helper to strip markdown formatting and parse JSON safely
function cleanAndParseJson(text: string) {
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
}

// Map a provider model to its execution logic
async function executeProviderParse(providerConfig: any, signalText: string): Promise<any> {
  const { provider, model, apiKey, baseUrl } = providerConfig;
  const prompt = `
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
  `;

  if (provider === "gemini") {
    // Dynamically require GoogleGenAI to ensure dynamic api key handling in same session
    const aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    
    const response = await aiInstance.models.generateContent({
      model: model || "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      }
    });

    if (!response.text) throw new Error("Empty response received from Gemini custom API");
    return cleanAndParseJson(response.text);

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
          { role: "system", content: systemInstruction + "\nYou MUST return standard pure JSON matching the requested schema." },
          { role: "user", content: prompt }
        ],
        temperature: 0.1,
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API returned status ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("No completion content received");
    return cleanAndParseJson(content);

  } else if (provider === "anthropic") {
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
        system: systemInstruction + "\nYou MUST output standard pure JSON conforming to the structural specifications. No markdown block wrapper or side talk.",
        messages: [
          { role: "user", content: prompt }
        ],
        temperature: 0.1,
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic returned status ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    const content = data.content?.[0]?.text;
    if (!content) throw new Error("No text block received from Anthropic");
    return cleanAndParseJson(content);
  } else {
    throw new Error(`Unknown provider type: ${provider}`);
  }
}

// Verify provider connection functionality
async function testProviderConnection(providerConfig: any): Promise<{ success: boolean; error?: string }> {
  const { provider, model, apiKey, baseUrl } = providerConfig;
  const prompt = "Please respond with exactly: OK";

  try {
    if (provider === "gemini") {
      if (!apiKey) {
        return { success: false, error: "کلید API (API Key) وارد نشده است." };
      }
      const aiInstance = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await aiInstance.models.generateContent({
        model: model || "gemini-3.5-flash",
        contents: prompt,
      });
      if (response.text) {
        return { success: true };
      } else {
        return { success: false, error: "درخواست بدون پاسخ متنی بازگشت داده شد" };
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
        return { success: false, error: "پاسخ خالی (Empty response) از سرور دریافت شد." };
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
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        let fMsg = `خطای سرور Anthropic با کد ${response.status}`;
        try {
          const parsedErr = JSON.parse(errorText);
          fMsg = parsedErr.error?.message || parsedErr.message || fMsg;
        } catch(e) {
          fMsg = errorText.substring(0, 150) || fMsg;
        }
        return { success: false, error: fMsg };
      }
      const data = await response.json();
      const text = data.content?.[0]?.text;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "پاسخ متنی یافت نشد." };
      }
    }
  } catch (err: any) {
    console.error("Provider self-test direct error:", err);
    return { success: false, error: err.message || "خطای نامشخص شبکه یا ارتباط با سرور." };
  }
  
  return { success: false, error: "سرویس‌دهنده نامعتبر" };
}

// Helper for custom providers to suggest leverage strategies
async function executeProviderSuggestLeverage(providerConfig: any, tradeDetails: any): Promise<any> {
  const { provider, model, apiKey, baseUrl } = providerConfig;
  const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;

  const prompt = `
    Analyze the following cryptocurrency futures trade parameters and propose exactly 3 diverse Leverage and Margin allocation strategies (Conservative, Balanced, and Aggressive/Tactical) in a structured JSON response.

    Trade Setup:
    - Coin Symbol or Name: ${coin || 'Unknown'}
    - Trade Direction: ${direction || 'LONG'}
    - Entry Price: $${entryPrice}
    - Stop Loss Price: $${stopLoss}
    - Stop Loss Percentage Distance: ${stopLossPercentage}%
    - Portfolio Total Capital: $${totalCapital}
    - Calculated Position Size (USD): $${positionSizeUsd}
    - Maximum Risk Loss Amount (USD): $${actualRiskUsd}

    You MUST return a schema-compliant JSON format containing exactly these fields:
    - "suggestions": An array of exactly 3 objects (one for Conservative/کم ریسک, one for Balanced/متعادل, and one for Aggressive/پرریسک). Each object must look like:
      {
        "id": "CONSERVATIVE" | "BALANCED" | "TACTICAL",
        "title": "فارسی",  // e.g., "محافظه‌کارانه (حفظ سرمایه)", "متعادل (ریسک منطقی)", "جسورانه (اسکالپینگ سریع)"
        "englishTitle": "English", // e.g., "Conservative (Capital Protection)", "Balanced (Standard)", "Tactical (Aggressive Scalp)"
        "description": "Short explanation in Persian clarifying why this leverage is suited for current setup",
        "leverage": number, // an integer recommendation between 1 and 125 representing the multiplier (X)
        "marginUsd": number, // exact recommended dollar margin required (i.e. positionSizeUsd / leverage)
        "liqPriceEst": number, // estimated liquidation price as a float/number
        "riskLevel": number // risk rating out of 5 stars (1 to 5)
      }
    - "bestPickId": string, // must match one of the suggestion IDs above (e.g. "CONSERVATIVE", "BALANCED", or "TACTICAL")
    - "rationale": "Explanation in standard polite Persian detailing why this specific option is the premium and safest selection among the three options for this setup."
  `;

  if (provider === "gemini") {
    const aiInstance = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    
    const response = await aiInstance.models.generateContent({
      model: model || "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      }
    });

    if (!response.text) throw new Error("Empty response received from Gemini custom API");
    return cleanAndParseJson(response.text);

  } else if (provider === "openai" || provider === "groq" || provider === "deepseek" || provider === "custom") {
    let url = "";
    if (provider === "openai") url = "https://api.openai.com/v1/chat/completions";
    else if (provider === "groq") url = "https://api.groq.com/openai/v1/chat/completions";
    else if (provider === "deepseek") url = baseUrl || "https://api.deepseek.com/v1/chat/completions";
    else url = baseUrl || "https://api.openai.com/v1/chat/completions";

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
          { role: "system", content: "You MUST return a standard pure JSON object matching the requested schema. No conversational prose." },
          { role: "user", content: prompt }
        ],
        temperature: 0.1,
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Provider API failed with status ${response.status}: ${errorText.substring(0, 150)}`);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error("Empty completion returned from Custom OpenAI-compatible API");
    return cleanAndParseJson(text);

  } else if (provider === "anthropic") {
    const url = "https://api.anthropic.com/v1/messages";
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-api-key": apiKey || "",
      "anthropic-version": "2023-06-01"
    };

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: model,
        max_tokens: 1800,
        messages: [
          { role: "user", content: prompt + "\nRemember: Output only raw JSON." }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Anthropic API failed with status ${response.status}: ${errorText.substring(0, 150)}`);
    }

    const data = await response.json();
    const text = data.content?.[0]?.text;
    if (!text) throw new Error("Empty text returned from Anthropic Claude");
    return cleanAndParseJson(text);
  }

  throw new Error("Invalid provider type specified");
}

// Helper for default system client Gemini to suggest leverage strategies
async function executeDefaultGeminiSuggestLeverage(tradeDetails: any, ai: any): Promise<any> {
  const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;

  const prompt = `
    Analyze the following cryptocurrency futures trade parameters and propose exactly 3 diverse Leverage and Margin allocation strategies (Conservative, Balanced, and Aggressive/Tactical) in a structured JSON response.

    Trade Setup:
    - Coin Symbol or Name: ${coin || 'Unknown'}
    - Trade Direction: ${direction || 'LONG'}
    - Entry Price: $${entryPrice}
    - Stop Loss Price: $${stopLoss}
    - Stop Loss Percentage Distance: ${stopLossPercentage}%
    - Portfolio Total Capital: $${totalCapital}
    - Calculated Position Size (USD): $${positionSizeUsd}
    - Maximum Risk Loss Amount (USD): $${actualRiskUsd}
  `;

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: prompt,
    config: {
      systemInstruction: "You are a professional cryptocurency risk management expert. Propose exactly 3 diverse strategic leverage/margin options in standard JSON, ranking them and explaining which is best and why in luxurious, polite, professional Persian.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          suggestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                englishTitle: { type: Type.STRING },
                description: { type: Type.STRING },
                leverage: { type: Type.NUMBER },
                marginUsd: { type: Type.NUMBER },
                liqPriceEst: { type: Type.NUMBER },
                riskLevel: { type: Type.NUMBER }
              },
              required: ["id", "title", "englishTitle", "description", "leverage", "marginUsd", "liqPriceEst", "riskLevel"]
            }
          },
          bestPickId: { type: Type.STRING },
          rationale: { type: Type.STRING }
        },
        required: ["suggestions", "bestPickId", "rationale"]
      }
    }
  });

  const resultText = response.text;
  if (!resultText) {
    throw new Error("Empty response received from default Gemini engine for leverage suggestion");
  }

  return JSON.parse(resultText.trim());
}

// Executes fallback parsing on default server Gemini system client
async function executeDefaultGemini(text: string, ai: any) {
  const prompt = `
    Parse the following trading signal text and return a schema-compliant JSON:
    
    "${text}"
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash",
    contents: prompt,
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          coin: { type: Type.STRING },
          symbol: { type: Type.STRING },
          direction: { type: Type.STRING },
          entryPrice: { type: Type.NUMBER },
          stopLoss: { type: Type.NUMBER },
          targets: {
            type: Type.ARRAY,
            items: { type: Type.NUMBER }
          },
          confidence: { type: Type.NUMBER },
          explanation: { type: Type.STRING }
        },
        required: ["coin", "symbol", "direction", "entryPrice", "stopLoss"]
      }
    }
  });

  const resultText = response.text;
  if (!resultText) {
    throw new Error("Empty response received from default Gemini engine");
  }

  return JSON.parse(resultText.trim());
}

// API endpoint to parse trading signals text with sequential AI fallback config
app.post("/api/parse-signal", async (req, res) => {
  try {
    const { text, providers } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "No signal text provided or format is invalid" });
    }

    // Attempt custom configured providers in priority order
    if (Array.isArray(providers) && providers.length > 0) {
      let lastError = null;
      // Sort active providers by priority
      const activeProviders = providers
        .filter((p: any) => p.isActive)
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));

      for (const provider of activeProviders) {
        try {
          console.log(`Attempting signal parsing with custom provider: ${provider.name} (${provider.provider} - ${provider.model})`);
          const parsedData = await executeProviderParse(provider, text);
          return res.json({
            ...parsedData,
            _usedProvider: {
              id: provider.id,
              name: provider.name,
              provider: provider.provider,
              model: provider.model
            }
          });
        } catch (err: any) {
          console.error(`Failed parsing with provider ${provider.name}:`, err.message);
          lastError = err;
        }
      }

      console.warn("All custom active providers failed. Trying fallback to system default Gemini key if defined.");
    }

    // Default Fallback
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ 
        error: "No active custom providers succeeded, and system Gemini Client is not configured. Please add your API keys in the AI Management section." 
      });
    }

    const parsedData = await executeDefaultGemini(text, ai);
    return res.json({
      ...parsedData,
      _usedProvider: {
        id: "default-gemini",
        name: "Gemini 3.5 (System)",
        provider: "gemini",
        model: "gemini-3.5-flash"
      }
    });
  } catch (err: any) {
    console.error("Signal parsing general error:", err);
    return res.status(500).json({ 
      error: "Failed to parse trading signal. Raw error: " + err.message 
    });
  }
});

// API endpoint to suggest rescue strategies based on risk parameter outputs with fallback support
app.post("/api/suggest-rescue", async (req, res) => {
  try {
    const { tradeDetails, providers } = req.body;
    if (!tradeDetails) {
      return res.status(400).json({ error: "No trade details provided for rescue analysis" });
    }

    const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;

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

    // Attempt custom configured providers in priority order
    if (Array.isArray(providers) && providers.length > 0) {
      const activeProviders = providers
        .filter((p: any) => p.isActive)
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));

      for (const provider of activeProviders) {
        try {
          console.log(`Attempting rescue suggest with custom provider: ${provider.name}`);
          const aiInstance = new GoogleGenAI({
            apiKey: provider.apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          
          const response = await aiInstance.models.generateContent({
            model: "gemini-2.5-flash",
            contents: promptRescue,
            config: { responseMimeType: "application/json" }
          });
          const parsedData = cleanAndParseJson(response.text || "{}");
          return res.json({
            ...parsedData,
            _usedProvider: {
              id: provider.id,
              name: provider.name,
              provider: provider.provider,
              model: provider.model
            }
          });
        } catch (err: any) {
          console.error(`Failed rescue with provider ${provider.name}:`, err.message);
        }
      }
    }

    // Default Fallback
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ 
        error: "No active custom providers succeeded, and system Gemini Client is not configured. Please add your API keys in the AI Management section." 
      });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: promptRescue,
      config: { responseMimeType: "application/json" }
    });
    
    if (!response.text) throw new Error("Empty text");
    const parsedData = cleanAndParseJson(response.text);

    return res.json({
      ...parsedData,
      _usedProvider: {
        id: "default-gemini",
        name: "Gemini 3.5 (System)",
        provider: "gemini",
        model: "gemini-3.5-flash"
      }
    });

  } catch (err: any) {
    console.error("Rescue recommendation API general error:", err);
    return res.status(500).json({
      error: "Failed to generate rescue suggestions. Error details: " + err.message
    });
  }
});

// API endpoint to suggest leverage strategies based on risk parameter outputs with fallback support
app.post("/api/suggest-leverage", async (req, res) => {
  try {
    const { tradeDetails, providers } = req.body;
    if (!tradeDetails) {
      return res.status(400).json({ error: "No trade details provided for leverage analysis" });
    }

    // Attempt custom configured providers in priority order
    if (Array.isArray(providers) && providers.length > 0) {
      let lastError = null;
      const activeProviders = providers
        .filter((p: any) => p.isActive)
        .sort((a: any, b: any) => (a.priority || 0) - (b.priority || 0));

      for (const provider of activeProviders) {
        try {
          console.log(`Attempting leverage suggest with custom provider: ${provider.name} (${provider.provider} - ${provider.model})`);
          const suggestionsData = await executeProviderSuggestLeverage(provider, tradeDetails);
          return res.json({
            ...suggestionsData,
            _usedProvider: {
              id: provider.id,
              name: provider.name,
              provider: provider.provider,
              model: provider.model
            }
          });
        } catch (err: any) {
          console.error(`Failed suggesting with provider ${provider.name}:`, err.message);
          lastError = err;
        }
      }

      console.warn("All custom active providers failed suggestion execution. Trying fallback to default system Gemini client.");
    }

    // Default Fallback
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({ 
        error: "No active custom providers succeeded, and system Gemini Client is not configured. Please add your API keys in the AI Management section." 
      });
    }

    const suggestionsData = await executeDefaultGeminiSuggestLeverage(tradeDetails, ai);
    return res.json({
      ...suggestionsData,
      _usedProvider: {
        id: "default-gemini",
        name: "Gemini 3.5 (System)",
        provider: "gemini",
        model: "gemini-3.5-flash"
      }
    });

  } catch (err: any) {
    console.error("Leverage recommendation API general error:", err);
    return res.status(500).json({
      error: "Failed to generate leverage suggestions. Error details: " + err.message
    });
  }
});

// Endpoint to verify a specific provider configuration
app.post("/api/test-provider", async (req, res) => {
  try {
    const { providerConfig } = req.body;
    if (!providerConfig) {
      return res.status(400).json({ error: "No provider config specified" });
    }

    const result = await testProviderConnection(providerConfig);
    return res.json(result);
  } catch (err: any) {
    return res.json({ success: false, error: err.message });
  }
});


// Configure Vite or Static Assets handling
const startServer = async () => {
  if (process.env.NODE_ENV !== "production") {
    // Development mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production mode
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Futures Capital Master] Server running on http://localhost:${PORT}`);
  });
};

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
