var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json());
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, x-api-key, anthropic-version");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }
  next();
});
var getGeminiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Warning: GEMINI_API_KEY is not defined in the environment.");
    return null;
  }
  return new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
};
var systemInstruction = `
  You are a precise cryptocurrency futures trading signal parser. Your job is to extract exact trading parameters from any user prompt, supporting both Persian and English text.
  
  Look for words like:
  - SELL, SHORT, \u0633\u0644, \u0634\u0648\u0631\u062A, \u0641\u0631\u0648\u0634, \u0646\u0632\u0648\u0644\u06CC, \u0648\u0631\u0648\u062F \u0633\u0644: indicating direction "SHORT"
  - BUY, LONG, \u0628\u0627\u06CC, \u0644\u0627\u0646\u06AF, \u062E\u0631\u06CC\u062F, \u0635\u0639\u0648\u062F\u06CC, \u0648\u0631\u0648\u062F \u0628\u0627\u06CC: indicating direction "LONG"
  
  Extract values:
  - Coin symbol (e.g., "BTC", "ETH", "SOL", "DOGE") and standard format (e.g., "BTCUSDT")
  - Entry price (or array of entry zones; if it is a single entry list it as positive number)
  - Stop loss price (SL or \u0627\u0633\u062A\u0627\u067E)
  - Take Profit (TP or \u062A\u0627\u0631\u06AF\u062A or \u062A\u0631\u0627\u06A9\u062A) targets: Extract up to 5 targets. List them as numbers.
  
  Be extremely precise with number parsing. For Persian numbers like "\u06F6\u06F5\u06F0\u06F0\u06F0", convert them to English numbers like 65000. Ignore punctuation, dollar signs or extra text around the values.
  If currency symbols or letters are close to prices, strip them to get pure floats or integers.
  If direction is ambiguous, compare Entry Price and Stop Loss:
    - If Entry > Stop Loss, direction is "LONG".
    - If Entry < Stop Loss, direction is "SHORT".
`;
function cleanAndParseJson(text) {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/, "");
    cleaned = cleaned.replace(/\s*```$/, "");
    cleaned = cleaned.trim();
  }
  if (!cleaned.startsWith("{")) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
  }
  const parsed = JSON.parse(cleaned);
  if (parsed.targets && Array.isArray(parsed.targets)) {
    parsed.targets = parsed.targets.map((t) => typeof t === "string" ? parseFloat(t) : t).filter((t) => !isNaN(t));
  }
  if (typeof parsed.entryPrice === "string") parsed.entryPrice = parseFloat(parsed.entryPrice);
  if (typeof parsed.stopLoss === "string") parsed.stopLoss = parseFloat(parsed.stopLoss);
  return parsed;
}
async function executeProviderParse(providerConfig, signalText) {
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
    const aiInstance = new import_genai.GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    const response = await aiInstance.models.generateContent({
      model: model || "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json"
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
    const headers = {
      "Content-Type": "application/json"
    };
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    }
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemInstruction + "\nYou MUST return standard pure JSON matching the requested schema." },
          { role: "user", content: prompt }
        ],
        temperature: 0.1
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
    const headers = {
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
        temperature: 0.1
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
async function testProviderConnection(providerConfig) {
  const { provider, model, apiKey, baseUrl } = providerConfig;
  const prompt = "Please respond with exactly: OK";
  try {
    if (provider === "gemini") {
      if (!apiKey) {
        return { success: false, error: "\u06A9\u0644\u06CC\u062F API (API Key) \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
      }
      const aiInstance = new import_genai.GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } }
      });
      const response = await aiInstance.models.generateContent({
        model: model || "gemini-3.5-flash",
        contents: prompt
      });
      if (response.text) {
        return { success: true };
      } else {
        return { success: false, error: "\u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0628\u062F\u0648\u0646 \u067E\u0627\u0633\u062E \u0645\u062A\u0646\u06CC \u0628\u0627\u0632\u06AF\u0634\u062A \u062F\u0627\u062F\u0647 \u0634\u062F" };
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
      const headers = {
        "Content-Type": "application/json"
      };
      if (apiKey) {
        headers["Authorization"] = `Bearer ${apiKey}`;
      } else if (provider !== "custom") {
        return { success: false, error: "\u06A9\u0644\u06CC\u062F API (API Key) \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
      }
      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 15,
          temperature: 0.1
        })
      });
      if (!response.ok) {
        const errorText = await response.text();
        let fMsg = `\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u0631 \u0628\u0627 \u06A9\u062F ${response.status}`;
        try {
          const parsedErr = JSON.parse(errorText);
          fMsg = parsedErr.error?.message || parsedErr.message || fMsg;
        } catch (e) {
          fMsg = errorText.substring(0, 150) || fMsg;
        }
        return { success: false, error: fMsg };
      }
      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "\u067E\u0627\u0633\u062E \u062E\u0627\u0644\u06CC (Empty response) \u0627\u0632 \u0633\u0631\u0648\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F." };
      }
    } else if (provider === "anthropic") {
      if (!apiKey) {
        return { success: false, error: "\u06A9\u0644\u06CC\u062F API (API Key) \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
      }
      const url = "https://api.anthropic.com/v1/messages";
      const headers = {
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
          temperature: 0.1
        })
      });
      if (!response.ok) {
        const errorText = await response.text();
        let fMsg = `\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u0631 Anthropic \u0628\u0627 \u06A9\u062F ${response.status}`;
        try {
          const parsedErr = JSON.parse(errorText);
          fMsg = parsedErr.error?.message || parsedErr.message || fMsg;
        } catch (e) {
          fMsg = errorText.substring(0, 150) || fMsg;
        }
        return { success: false, error: fMsg };
      }
      const data = await response.json();
      const text = data.content?.[0]?.text;
      if (text) {
        return { success: true };
      } else {
        return { success: false, error: "\u067E\u0627\u0633\u062E \u0645\u062A\u0646\u06CC \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." };
      }
    }
  } catch (err) {
    console.error("Provider self-test direct error:", err);
    return { success: false, error: err.message || "\u062E\u0637\u0627\u06CC \u0646\u0627\u0645\u0634\u062E\u0635 \u0634\u0628\u06A9\u0647 \u06CC\u0627 \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0633\u0631\u0648\u0631." };
  }
  return { success: false, error: "\u0633\u0631\u0648\u06CC\u0633\u200C\u062F\u0647\u0646\u062F\u0647 \u0646\u0627\u0645\u0639\u062A\u0628\u0631" };
}
async function executeProviderSuggestLeverage(providerConfig, tradeDetails) {
  const { provider, model, apiKey, baseUrl } = providerConfig;
  const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;
  const prompt = `
    Analyze the following cryptocurrency futures trade parameters and propose exactly 3 diverse Leverage and Margin allocation strategies (Conservative, Balanced, and Aggressive/Tactical) in a structured JSON response.

    Trade Setup:
    - Coin Symbol or Name: ${coin || "Unknown"}
    - Trade Direction: ${direction || "LONG"}
    - Entry Price: $${entryPrice}
    - Stop Loss Price: $${stopLoss}
    - Stop Loss Percentage Distance: ${stopLossPercentage}%
    - Portfolio Total Capital: $${totalCapital}
    - Calculated Position Size (USD): $${positionSizeUsd}
    - Maximum Risk Loss Amount (USD): $${actualRiskUsd}

    You MUST return a schema-compliant JSON format containing exactly these fields:
    - "suggestions": An array of exactly 3 objects (one for Conservative/\u06A9\u0645 \u0631\u06CC\u0633\u06A9, one for Balanced/\u0645\u062A\u0639\u0627\u062F\u0644, and one for Aggressive/\u067E\u0631\u0631\u06CC\u0633\u06A9). Each object must look like:
      {
        "id": "CONSERVATIVE" | "BALANCED" | "TACTICAL",
        "title": "\u0641\u0627\u0631\u0633\u06CC",  // e.g., "\u0645\u062D\u0627\u0641\u0638\u0647\u200C\u06A9\u0627\u0631\u0627\u0646\u0647 (\u062D\u0641\u0638 \u0633\u0631\u0645\u0627\u06CC\u0647)", "\u0645\u062A\u0639\u0627\u062F\u0644 (\u0631\u06CC\u0633\u06A9 \u0645\u0646\u0637\u0642\u06CC)", "\u062C\u0633\u0648\u0631\u0627\u0646\u0647 (\u0627\u0633\u06A9\u0627\u0644\u067E\u06CC\u0646\u06AF \u0633\u0631\u06CC\u0639)"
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
    const aiInstance = new import_genai.GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    const response = await aiInstance.models.generateContent({
      model: model || "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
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
    const headers = {
      "Content-Type": "application/json"
    };
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    }
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "You MUST return a standard pure JSON object matching the requested schema. No conversational prose." },
          { role: "user", content: prompt }
        ],
        temperature: 0.1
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
    const headers = {
      "content-type": "application/json",
      "x-api-key": apiKey || "",
      "anthropic-version": "2023-06-01"
    };
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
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
async function executeDefaultGeminiSuggestLeverage(tradeDetails, ai) {
  const { coin, direction, entryPrice, stopLoss, stopLossPercentage, totalCapital, positionSizeUsd, actualRiskUsd } = tradeDetails;
  const prompt = `
    Analyze the following cryptocurrency futures trade parameters and propose exactly 3 diverse Leverage and Margin allocation strategies (Conservative, Balanced, and Aggressive/Tactical) in a structured JSON response.

    Trade Setup:
    - Coin Symbol or Name: ${coin || "Unknown"}
    - Trade Direction: ${direction || "LONG"}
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
        type: import_genai.Type.OBJECT,
        properties: {
          suggestions: {
            type: import_genai.Type.ARRAY,
            items: {
              type: import_genai.Type.OBJECT,
              properties: {
                id: { type: import_genai.Type.STRING },
                title: { type: import_genai.Type.STRING },
                englishTitle: { type: import_genai.Type.STRING },
                description: { type: import_genai.Type.STRING },
                leverage: { type: import_genai.Type.NUMBER },
                marginUsd: { type: import_genai.Type.NUMBER },
                liqPriceEst: { type: import_genai.Type.NUMBER },
                riskLevel: { type: import_genai.Type.NUMBER }
              },
              required: ["id", "title", "englishTitle", "description", "leverage", "marginUsd", "liqPriceEst", "riskLevel"]
            }
          },
          bestPickId: { type: import_genai.Type.STRING },
          rationale: { type: import_genai.Type.STRING }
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
async function executeDefaultGemini(text, ai) {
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
        type: import_genai.Type.OBJECT,
        properties: {
          coin: { type: import_genai.Type.STRING },
          symbol: { type: import_genai.Type.STRING },
          direction: { type: import_genai.Type.STRING },
          entryPrice: { type: import_genai.Type.NUMBER },
          stopLoss: { type: import_genai.Type.NUMBER },
          targets: {
            type: import_genai.Type.ARRAY,
            items: { type: import_genai.Type.NUMBER }
          },
          confidence: { type: import_genai.Type.NUMBER },
          explanation: { type: import_genai.Type.STRING }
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
app.post("/api/parse-signal", async (req, res) => {
  try {
    const { text, providers } = req.body;
    if (!text || typeof text !== "string") {
      return res.status(400).json({ error: "No signal text provided or format is invalid" });
    }
    if (Array.isArray(providers) && providers.length > 0) {
      let lastError = null;
      const activeProviders = providers.filter((p) => p.isActive).sort((a, b) => (a.priority || 0) - (b.priority || 0));
      for (const provider of activeProviders) {
        try {
          console.log(`Attempting signal parsing with custom provider: ${provider.name} (${provider.provider} - ${provider.model})`);
          const parsedData2 = await executeProviderParse(provider, text);
          return res.json({
            ...parsedData2,
            _usedProvider: {
              id: provider.id,
              name: provider.name,
              provider: provider.provider,
              model: provider.model
            }
          });
        } catch (err) {
          console.error(`Failed parsing with provider ${provider.name}:`, err.message);
          lastError = err;
        }
      }
      console.warn("All custom active providers failed. Trying fallback to system default Gemini key if defined.");
    }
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
  } catch (err) {
    console.error("Signal parsing general error:", err);
    return res.status(500).json({
      error: "Failed to parse trading signal. Raw error: " + err.message
    });
  }
});
app.post("/api/suggest-leverage", async (req, res) => {
  try {
    const { tradeDetails, providers } = req.body;
    if (!tradeDetails) {
      return res.status(400).json({ error: "No trade details provided for leverage analysis" });
    }
    if (Array.isArray(providers) && providers.length > 0) {
      let lastError = null;
      const activeProviders = providers.filter((p) => p.isActive).sort((a, b) => (a.priority || 0) - (b.priority || 0));
      for (const provider of activeProviders) {
        try {
          console.log(`Attempting leverage suggest with custom provider: ${provider.name} (${provider.provider} - ${provider.model})`);
          const suggestionsData2 = await executeProviderSuggestLeverage(provider, tradeDetails);
          return res.json({
            ...suggestionsData2,
            _usedProvider: {
              id: provider.id,
              name: provider.name,
              provider: provider.provider,
              model: provider.model
            }
          });
        } catch (err) {
          console.error(`Failed suggesting with provider ${provider.name}:`, err.message);
          lastError = err;
        }
      }
      console.warn("All custom active providers failed suggestion execution. Trying fallback to default system Gemini client.");
    }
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
  } catch (err) {
    console.error("Leverage recommendation API general error:", err);
    return res.status(500).json({
      error: "Failed to generate leverage suggestions. Error details: " + err.message
    });
  }
});
app.post("/api/test-provider", async (req, res) => {
  try {
    const { providerConfig } = req.body;
    if (!providerConfig) {
      return res.status(400).json({ error: "No provider config specified" });
    }
    const result = await testProviderConnection(providerConfig);
    return res.json(result);
  } catch (err) {
    return res.json({ success: false, error: err.message });
  }
});
var startServer = async () => {
  if (process.env.NODE_ENV !== "production") {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path.default.join(process.cwd(), "dist");
    app.use(import_express.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Futures Capital Master] Server running on http://localhost:${PORT}`);
  });
};
startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
//# sourceMappingURL=server.cjs.map
