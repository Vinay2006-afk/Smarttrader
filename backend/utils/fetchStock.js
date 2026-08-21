/**
 * fetchStock.js
 *
 * Fetches historical OHLCV data directly from Yahoo Finance's
 * download/v8 API using axios with browser-like headers.
 *
 * Yahoo Finance blocked the npm library (yahoo-finance2) via
 * bot detection on their v7 endpoint. This module hits the v8
 * chart endpoint which still works with proper User-Agent headers.
 */

const axios = require("axios");

// Browser-like headers to avoid Yahoo's bot block
const YF_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif," +
    "image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.5",
  "Accept-Encoding": "gzip, deflate, br",
  Origin: "https://finance.yahoo.com",
  Referer: "https://finance.yahoo.com/",
  Connection: "keep-alive",
};

/**
 * Fetch 90-day daily historical prices for a given symbol.
 *
 * Uses Yahoo Finance Chart API v8:
 *   https://query1.finance.yahoo.com/v8/finance/chart/{symbol}
 *   ?range=3mo&interval=1d
 *
 * @param {string} symbol  Ticker symbol e.g. "AAPL", "RELIANCE.NS"
 * @returns {Promise<{ dates: string[], prices: number[] }>}
 */
async function fetchHistoricalPrices(symbol) {
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=3mo&interval=1d&includeAdjustedClose=true`;

  let response;
  try {
    response = await axios.get(url, {
      headers: YF_HEADERS,
      timeout: 20000,
    });
  } catch (err) {
    // Axios throws on non-2xx — rethrow with cleaner message
    const status = err.response?.status;
    if (status === 404 || status === 400) {
      throw new Error(`Symbol "${symbol}" not found on Yahoo Finance.`);
    }
    if (status === 403 || status === 401) {
      throw new Error(
        `Yahoo Finance blocked the request (${status}). ` +
          "Try again in a few seconds."
      );
    }
    throw new Error(`Network error fetching "${symbol}": ${err.message}`);
  }

  // Parse the v8 chart response structure
  const result = response.data?.chart?.result?.[0];
  if (!result) {
    const errMsg = response.data?.chart?.error?.description;
    throw new Error(
      errMsg || `No data returned for "${symbol}". Check the symbol.`
    );
  }

  const timestamps = result.timestamp; // Unix seconds
  const closePrices = result.indicators?.quote?.[0]?.close;

  if (!timestamps || !closePrices || timestamps.length === 0) {
    throw new Error(`Empty price data for "${symbol}".`);
  }

  // Zip timestamps + closes, filter out null/undefined closes
  const pairs = timestamps
    .map((ts, i) => ({
      date: new Date(ts * 1000).toISOString().split("T")[0],
      price: closePrices[i],
    }))
    .filter((p) => p.price != null && !isNaN(p.price));

  if (pairs.length < 15) {
    throw new Error(
      `Only ${pairs.length} valid data points found for "${symbol}". ` +
        "Need at least 15 days of data."
    );
  }

  return {
    dates: pairs.map((p) => p.date),
    prices: pairs.map((p) => parseFloat(p.price.toFixed(2))),
  };
}

/**
 * Try fetching a symbol, auto-appending .NS for Indian stocks on failure.
 *
 * @param {string} rawSymbol  e.g. "RELIANCE" or "AAPL"
 * @returns {Promise<{ symbol: string, dates: string[], prices: number[] }>}
 */
async function fetchWithFallback(rawSymbol) {
  const symbol = rawSymbol.trim().toUpperCase();

  // First attempt: symbol as-is
  try {
    const data = await fetchHistoricalPrices(symbol);
    return { symbol, ...data };
  } catch (firstErr) {
    // If it already has a suffix (contains "."), don't retry
    if (symbol.includes(".")) {
      throw firstErr;
    }

    // Second attempt: try NSE suffix for Indian stocks
    const nsSymbol = `${symbol}.NS`;
    try {
      const data = await fetchHistoricalPrices(nsSymbol);
      return { symbol: nsSymbol, ...data };
    } catch {
      // Throw the original error (more descriptive)
      throw firstErr;
    }
  }
}

module.exports = { fetchWithFallback };
