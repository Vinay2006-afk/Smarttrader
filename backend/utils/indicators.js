/**
 * Technical Indicators Utility
 *
 * Implements:
 * 1. RSI (Relative Strength Index) - 14-period standard
 * 2. Simple Linear Regression for price trend prediction
 */

// ─── RSI Calculation ──────────────────────────────────────────────────────────
/**
 * Calculates the RSI (Relative Strength Index) over a given period.
 *
 * HOW RSI WORKS:
 * - Measures the speed and magnitude of recent price changes
 * - Scale: 0 to 100
 * - RSI < 30 → Oversold (potential BUY signal)
 * - RSI > 70 → Overbought (potential SELL signal)
 * - Formula: RSI = 100 - (100 / (1 + RS))
 *   where RS = Average Gain / Average Loss over N periods
 *
 * @param {number[]} prices - Array of closing prices
 * @param {number} period   - Lookback period (default: 14)
 * @returns {number} RSI value rounded to 2 decimal places
 */
function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) {
    return 50; // Not enough data — return neutral RSI
  }

  // Step 1: Calculate daily price changes
  const changes = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }

  // Step 2: Separate gains and losses
  const gains = changes.map((c) => (c > 0 ? c : 0));
  const losses = changes.map((c) => (c < 0 ? Math.abs(c) : 0));

  // Step 3: Initial average gain/loss over the first `period` changes
  let avgGain =
    gains.slice(0, period).reduce((sum, g) => sum + g, 0) / period;
  let avgLoss =
    losses.slice(0, period).reduce((sum, l) => sum + l, 0) / period;

  // Step 4: Smoothed averages (Wilder's smoothing method)
  for (let i = period; i < changes.length; i++) {
    avgGain = (avgGain * (period - 1) + gains[i]) / period;
    avgLoss = (avgLoss * (period - 1) + losses[i]) / period;
  }

  // Step 5: Compute RSI
  if (avgLoss === 0) return 100; // No losses → fully overbought
  const rs = avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);

  return Math.round(rsi * 100) / 100;
}

// ─── Linear Regression Prediction ────────────────────────────────────────────
/**
 * Predicts price trend using Simple Linear Regression.
 *
 * HOW IT WORKS:
 * - Fits a straight line (y = mx + b) through the recent price data
 * - If slope (m) > 0 → prices trending UP
 * - If slope (m) < 0 → prices trending DOWN
 * - Uses the last `window` prices for recency bias
 *
 * @param {number[]} prices - Array of closing prices
 * @param {number} window   - How many recent data points to use (default: 30)
 * @returns {{ trend: "UP"|"DOWN"|"NEUTRAL", slope: number, predictedNext: number }}
 */
function linearRegressionPrediction(prices, window = 30) {
  const data = prices.slice(-window); // Use most recent `window` prices
  const n = data.length;

  if (n < 5) {
    return { trend: "NEUTRAL", slope: 0, predictedNext: data[data.length - 1] };
  }

  // x values are simply 0, 1, 2, ..., n-1 (time index)
  const xMean = (n - 1) / 2;
  const yMean = data.reduce((sum, p) => sum + p, 0) / n;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    numerator += (i - xMean) * (data[i] - yMean);
    denominator += (i - xMean) ** 2;
  }

  const slope = denominator !== 0 ? numerator / denominator : 0;
  const intercept = yMean - slope * xMean;

  // Predict the next value (index = n)
  const predictedNext = slope * n + intercept;

  // Determine trend based on slope relative to price magnitude
  // Normalize: slope as % of average price
  const slopePercent = (slope / yMean) * 100;

  let trend;
  if (slopePercent > 0.05) {
    trend = "UP";
  } else if (slopePercent < -0.05) {
    trend = "DOWN";
  } else {
    trend = "NEUTRAL";
  }

  return {
    trend,
    slope: Math.round(slope * 1000) / 1000,
    predictedNext: Math.round(predictedNext * 100) / 100,
  };
}

// ─── Decision Engine ──────────────────────────────────────────────────────────
/**
 * Generates a BUY / HOLD / SELL recommendation based on RSI + trend prediction.
 *
 * DECISION LOGIC:
 * Primary (RSI-only):
 *   RSI < 30 → BUY (oversold)
 *   RSI > 70 → SELL (overbought)
 *
 * Enhanced (RSI + Prediction):
 *   Upward trend + RSI < 40 → BUY
 *   Downward trend + RSI > 60 → SELL
 *   Otherwise → HOLD
 *
 * @param {number} rsi
 * @param {"UP"|"DOWN"|"NEUTRAL"} trend
 * @returns {{ recommendation: "BUY"|"HOLD"|"SELL", reason: string }}
 */
function generateRecommendation(rsi, trend) {
  // Strong RSI signals (take priority)
  if (rsi < 30) {
    return {
      recommendation: "BUY",
      reason: `RSI is ${rsi}, which is below 30 — a classic oversold signal. The stock may be undervalued and primed for a bounce. ${
        trend === "UP"
          ? "The upward price trend further supports a buying opportunity."
          : "Exercise caution as the price trend is not yet confirming a reversal."
      }`,
    };
  }

  if (rsi > 70) {
    return {
      recommendation: "SELL",
      reason: `RSI is ${rsi}, which is above 70 — indicating the stock is overbought. Selling pressure may increase. ${
        trend === "DOWN"
          ? "The downward price trend reinforces this sell signal."
          : "The price trend hasn't reversed yet, but consider reducing exposure."
      }`,
    };
  }

  // Enhanced: RSI in mid-range but trend adds conviction
  if (trend === "UP" && rsi < 40) {
    return {
      recommendation: "BUY",
      reason: `RSI is ${rsi} — near oversold territory — and the linear regression trend shows an upward price trajectory. This combination suggests growing momentum with room to rise.`,
    };
  }

  if (trend === "DOWN" && rsi > 60) {
    return {
      recommendation: "SELL",
      reason: `RSI is ${rsi} — approaching overbought levels — and the linear regression trend indicates a downward price trajectory. This combination warns of a potential pullback.`,
    };
  }

  // Default: Hold
  const rsiContext =
    rsi < 50
      ? "RSI is in neutral-to-low territory"
      : "RSI is in neutral-to-high territory";

  return {
    recommendation: "HOLD",
    reason: `${rsiContext} (${rsi}), and the price trend is ${trend.toLowerCase()}. No strong buy or sell signal is present. Holding is prudent until a clearer directional move emerges.`,
  };
}

module.exports = {
  calculateRSI,
  linearRegressionPrediction,
  generateRecommendation,
};
