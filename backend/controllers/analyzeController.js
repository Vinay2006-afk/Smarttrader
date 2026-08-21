const { fetchWithFallback } = require("../utils/fetchStock");
const { calculateRSI, linearRegressionPrediction, generateRecommendation } = require("../utils/indicators");
const { saveToHistory } = require("./historyController");
const axios = require("axios");

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:5002";
const ML_TIMEOUT_MS  = 20000;
const BT_TIMEOUT_MS  = 30000;
const ST_TIMEOUT_MS  = 10000;

const VALID_SYMBOL = /^[A-Z0-9.\-]{1,20}$/i;

function validateSymbol(symbol) {
  if (!symbol || typeof symbol !== "string") return "Stock symbol is required.";
  const s = symbol.trim();
  if (s.length === 0)  return "Stock symbol is required.";
  if (s.length > 20)   return "Symbol too long (max 20 characters).";
  if (!VALID_SYMBOL.test(s)) return `Invalid symbol format: "${s}".`;
  return null;
}

// ── ML health (cached 60s) ─────────────────────────────────────────────────────
let mlHealthCache = { ok: null, checkedAt: 0 };
async function checkMlHealth() {
  const now = Date.now();
  if (now - mlHealthCache.checkedAt < 60_000) return mlHealthCache.ok;
  try {
    const res = await axios.get(`${ML_SERVICE_URL}/health`, { timeout: 3000 });
    mlHealthCache = { ok: res.data?.model_loaded !== false, checkedAt: now };
  } catch {
    mlHealthCache = { ok: false, checkedAt: now };
  }
  return mlHealthCache.ok;
}

// ── ML predict ─────────────────────────────────────────────────────────────────
async function fetchMlPrediction(symbol) {
  try {
    const res = await axios.post(`${ML_SERVICE_URL}/predict`, { symbol }, { timeout: ML_TIMEOUT_MS });
    return { data: res.data, error: null };
  } catch (err) {
    const message = err.response?.data?.error ||
      (err.code === "ECONNREFUSED" ? "ML service is not running" :
       err.code === "ETIMEDOUT"    ? "ML service timed out"      : err.message);
    console.warn(`[ML] predict failed for ${symbol}: ${message}`);
    return { data: null, error: message };
  }
}

// ── Backtest ───────────────────────────────────────────────────────────────────
async function fetchBacktest(symbol) {
  try {
    const res = await axios.post(`${ML_SERVICE_URL}/backtest`, { symbol }, { timeout: BT_TIMEOUT_MS });
    return { data: res.data, error: null };
  } catch (err) {
    const message = err.response?.data?.error ||
      (err.code === "ECONNREFUSED" ? "ML service is not running" :
       err.code === "ETIMEDOUT"    ? "Backtest timed out"        : err.message);
    console.warn(`[BT] backtest failed for ${symbol}: ${message}`);
    return { data: null, error: message };
  }
}

// ── Strategy filters (Stage 3) ─────────────────────────────────────────────────
async function fetchStrategy(symbol, rsiRec, mlRec, mlAvailable) {
  try {
    const res = await axios.post(
      `${ML_SERVICE_URL}/strategy`,
      { symbol, rsiRecommendation: rsiRec, mlRecommendation: mlRec, mlAvailable },
      { timeout: ST_TIMEOUT_MS }
    );
    return { data: res.data, error: null };
  } catch (err) {
    const message = err.response?.data?.error ||
      (err.code === "ECONNREFUSED" ? "ML service is not running" :
       err.code === "ETIMEDOUT"    ? "Strategy check timed out"  : err.message);
    console.warn(`[ST] strategy failed for ${symbol}: ${message}`);
    return { data: null, error: message };
  }
}

// ── Main controller ────────────────────────────────────────────────────────────
async function analyzeStock(req, res) {
  const raw = req.params.symbol || "";
  const validationError = validateSymbol(raw);
  if (validationError) return res.status(400).json({ error: validationError });

  const symbol = raw.trim().toUpperCase();

  try {
    // Step 1: run stock data + ML predict + backtest + health in parallel
    const [stockData, mlHealthOk, mlResult, btResult] = await Promise.all([
      fetchWithFallback(symbol),
      checkMlHealth(),
      fetchMlPrediction(symbol),
      fetchBacktest(symbol),
    ]);

    const { symbol: resolvedSymbol, dates, prices } = stockData;

    if (!prices || prices.length < 14) {
      return res.status(422).json({
        error: `Not enough price data for ${symbol}`,
        hint:  "Try a more actively traded symbol",
      });
    }

    const rsi = calculateRSI(prices);
    const { trend, slope, predictedNext } = linearRegressionPrediction(prices);
    const { recommendation: rsiRec, reason } = generateRecommendation(rsi, trend);

    const mlRec      = mlResult.data?.ml_recommendation || null;
    const mlAvailable = mlHealthOk && !!mlResult.data;

    // Step 2: run strategy filter AFTER we have RSI + ML signals
    const strategyResult = await fetchStrategy(resolvedSymbol, rsiRec, mlRec, mlAvailable);

    // Final recommendation: use strategy result if available, else RSI
    const finalRec = strategyResult.data?.finalRec || rsiRec;

    const mlPayload       = mlResult.data      ? { ...mlResult.data,      available: true  } : { available: false, error: mlResult.error      };
    const backtestPayload = btResult.data       ? { ...btResult.data,      available: true  } : { available: false, error: btResult.error       };
    const strategyPayload = strategyResult.data ? { ...strategyResult.data, available: true } : { available: false, error: strategyResult.error };

    saveToHistory({ symbol: resolvedSymbol, recommendation: finalRec, rsi, prediction: trend });

    return res.json({
      symbol:         resolvedSymbol,
      prices,
      dates,
      rsi,
      prediction:     trend,
      predictedNext,
      slope,
      recommendation: finalRec,        // ← now uses strategy-filtered result
      rsiRecommendation: rsiRec,        // original RSI signal (for UI comparison)
      reason,
      ml:             mlPayload,
      backtest:       backtestPayload,
      strategy:       strategyPayload,  // ← NEW: market + filter details
      mlServiceUp:    mlHealthOk,
      dataPoints:     prices.length,
    });

  } catch (error) {
    console.error(`[analyzeStock] ${symbol}:`, error.message);
    const isUserError = ["not found","No data","Empty","Only ","Invalid"].some(s => error.message?.includes(s));
    return res.status(isUserError ? 404 : 502).json({
      error: error.message,
      hint:  symbol.includes(".") ? null : "Indian stocks use .NS suffix — e.g. RELIANCE.NS, TCS.NS",
    });
  }
}

module.exports = { analyzeStock };