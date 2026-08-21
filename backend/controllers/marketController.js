/**
 * marketController.js  —  Stage 4
 * GET /api/market
 * Returns S&P 500 and NIFTY 50 trend data for the market bar.
 * Cached for 5 minutes so every user doesn't trigger a fresh fetch.
 */

const axios = require("axios");

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || "http://localhost:5002";

// 5-minute cache
let cache = { data: null, fetchedAt: 0 };
const CACHE_TTL = 5 * 60 * 1000;

async function getMarketOverview(req, res) {
  const now = Date.now();

  // Return cached data if fresh
  if (cache.data && now - cache.fetchedAt < CACHE_TTL) {
    return res.json({ ...cache.data, cached: true });
  }

  try {
    // Fetch both indices in parallel from the Python ML service
    const [spRes, niftyRes] = await Promise.allSettled([
      axios.post(`${ML_SERVICE_URL}/strategy`,
        { symbol: "AAPL", rsiRecommendation: "HOLD", mlRecommendation: "HOLD", mlAvailable: false },
        { timeout: 8000 }
      ),
      axios.post(`${ML_SERVICE_URL}/strategy`,
        { symbol: "RELIANCE.NS", rsiRecommendation: "HOLD", mlRecommendation: "HOLD", mlAvailable: false },
        { timeout: 8000 }
      ),
    ]);

    const sp    = spRes.status    === "fulfilled" ? spRes.value.data.market    : null;
    const nifty = niftyRes.status === "fulfilled" ? niftyRes.value.data.market : null;

    const result = {
      indices: [
        sp ? {
          name:     "S&P 500",
          symbol:   "^GSPC",
          trend:    sp.trend,
          change1mo: sp.change1mo,
          error:    sp.error || null,
        } : { name: "S&P 500", symbol: "^GSPC", trend: "UNKNOWN", change1mo: 0, error: "Unavailable" },

        nifty ? {
          name:     "NIFTY 50",
          symbol:   "^NSEI",
          trend:    nifty.trend,
          change1mo: nifty.change1mo,
          error:    nifty.error || null,
        } : { name: "NIFTY 50", symbol: "^NSEI", trend: "UNKNOWN", change1mo: 0, error: "Unavailable" },
      ],
      fetchedAt: new Date().toISOString(),
      cached: false,
    };

    cache = { data: result, fetchedAt: now };
    return res.json(result);

  } catch (err) {
    console.error("[market] overview failed:", err.message);
    return res.status(502).json({ error: "Could not fetch market data", indices: [] });
  }
}

module.exports = { getMarketOverview };