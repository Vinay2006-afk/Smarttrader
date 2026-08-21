/**
 * Dashboard Page — Stage 4
 * Adds MarketBar below header: S&P 500 + NIFTY 50 trend, refreshes every 5 min
 */

import React, { useState, useCallback, useEffect } from "react";
import { useStockAnalysis } from "../hooks/useStockAnalysis";
import StockChart from "../components/StockChart";
import RecommendationCard from "../components/RecommendationCard";
import SearchHistory from "../components/SearchHistory";

const SUGGESTIONS = [
  { label: "Apple",    symbol: "AAPL" },
  { label: "Tesla",    symbol: "TSLA" },
  { label: "Nvidia",   symbol: "NVDA" },
  { label: "Reliance", symbol: "RELIANCE.NS" },
  { label: "TCS",      symbol: "TCS.NS" },
  { label: "Infosys",  symbol: "INFY.NS" },
];

// ── ML Status Indicator ────────────────────────────────────────────────────────
function MLStatusIndicator({ status }) {
  const config = {
    checking: { dot: "#8a8fa8", label: "ML checking…",  title: "Checking ML service" },
    online:   { dot: "#00d97e", label: "ML online",     title: "Random Forest model is active" },
    offline:  { dot: "#ff4d6d", label: "ML offline",    title: "ML service is down — showing RSI signals only" },
    unknown:  { dot: "#8a8fa8", label: "ML unknown",    title: "ML service status unknown" },
  };
  const c = config[status] || config.unknown;
  return (
    <div className="ml-status-indicator" title={c.title}>
      <span className="ml-status-dot" style={{ background: c.dot }} />
      <span className="ml-status-label">{c.label}</span>
    </div>
  );
}

// ── Market Bar (Stage 4) ───────────────────────────────────────────────────────
function MarketBar({ indices, loading, lastUpdated }) {
  if (loading && !indices.length) {
    return (
      <div className="market-bar">
        <div className="market-bar-inner">
          <span className="market-bar-loading">Fetching market data…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="market-bar">
      <div className="market-bar-inner">
        <span className="market-bar-title">Markets</span>

        <div className="market-bar-indices">
          {indices.map((idx) => {
            const trendUp      = idx.trend === "UP";
            const trendDown    = idx.trend === "DOWN";
            const trendUnknown = idx.trend === "UNKNOWN";

            const trendColor = trendUp ? "#00d97e" : trendDown ? "#ff4d6d" : "#8a8fa8";
            const trendIcon  = trendUp ? "↑" : trendDown ? "↓" : "—";
            const changeSign = idx.change1mo >= 0 ? "+" : "";

            return (
              <div key={idx.symbol} className="market-index-pill">
                <span className="market-index-name">{idx.name}</span>
                <span className="market-index-trend" style={{ color: trendColor }}>
                  {trendIcon} {trendUnknown ? "—" : idx.trend}
                </span>
                {!trendUnknown && (
                  <span className="market-index-change" style={{ color: trendColor }}>
                    {changeSign}{idx.change1mo}%
                  </span>
                )}
                {idx.error && (
                  <span className="market-index-error" title={idx.error}>⚠</span>
                )}
              </div>
            );
          })}
        </div>

        {lastUpdated && (
          <span className="market-bar-updated" title={`Last updated: ${lastUpdated}`}>
            Updated {new Date(lastUpdated).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Dashboard ──────────────────────────────────────────────────────────────────
function Dashboard() {
  const [inputSymbol, setInputSymbol]       = useState("");
  const [refreshHistory, setRefreshHistory] = useState(0);
  const [mlStatus, setMlStatus]             = useState("checking");

  // Stage 4: market bar state
  const [marketIndices, setMarketIndices]   = useState([]);
  const [marketLoading, setMarketLoading]   = useState(true);
  const [marketUpdated, setMarketUpdated]   = useState(null);

  const { data, loading, error, hint, analyze } = useStockAnalysis();

  // ── ML health poll (every 30s) ───────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    async function checkMl() {
      try {
        const res  = await fetch(
          (process.env.REACT_APP_ML_URL || "http://localhost:5002") + "/health",
          { signal: AbortSignal.timeout(4000) }
        );
        const json = await res.json();
        if (!cancelled) setMlStatus(json?.model_loaded !== false ? "online" : "offline");
      } catch {
        if (!cancelled) setMlStatus("offline");
      }
    }
    checkMl();
    const id = setInterval(checkMl, 30_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  useEffect(() => {
    if (data) setMlStatus(data.mlServiceUp ? "online" : "offline");
  }, [data]);

  // ── Market bar poll (on load + every 5 min) ──────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function fetchMarket() {
      setMarketLoading(true);
      try {
        const BASE = process.env.REACT_APP_API_URL || "";
        const res  = await fetch(`${BASE}/api/market`, { signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error("Market fetch failed");
        const json = await res.json();
        if (!cancelled) {
          setMarketIndices(json.indices || []);
          setMarketUpdated(json.fetchedAt || new Date().toISOString());
        }
      } catch (e) {
        console.warn("[MarketBar] fetch failed:", e.message);
        if (!cancelled) setMarketIndices([]);
      } finally {
        if (!cancelled) setMarketLoading(false);
      }
    }

    fetchMarket();
    const id = setInterval(fetchMarket, 5 * 60 * 1000); // every 5 min
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  // ── Handlers ──────────────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async (e) => {
    e?.preventDefault();
    if (!inputSymbol.trim()) return;
    await analyze(inputSymbol);
    setRefreshHistory((n) => n + 1);
  }, [inputSymbol, analyze]);

  const handleSuggestion = useCallback((symbol) => {
    setInputSymbol(symbol);
    analyze(symbol);
    setRefreshHistory((n) => n + 1);
  }, [analyze]);

  const handleHistorySelect = useCallback((symbol) => {
    setInputSymbol(symbol);
    analyze(symbol);
  }, [analyze]);

  const showMlOfflineWarning = data && !data.ml?.available;

  return (
    <div className="dashboard">
      {/* ── Header ──────────────────────────────────────────────── */}
      <header className="app-header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-icon">◈</span>
            <span className="logo-text">SmartTrader</span>
          </div>
          <div className="header-right">
            <span className="header-tagline">AI-Powered Stock Decisions</span>
            <MLStatusIndicator status={mlStatus} />
          </div>
        </div>
      </header>

      {/* ── Market Bar (Stage 4) ─────────────────────────────────── */}
      <MarketBar
        indices={marketIndices}
        loading={marketLoading}
        lastUpdated={marketUpdated}
      />

      {/* ── Main Layout ─────────────────────────────────────────── */}
      <main className="main-layout">
        <aside className="sidebar">
          <form className="search-form" onSubmit={handleSubmit}>
            <label className="input-label">Stock Symbol</label>
            <div className="input-row">
              <input
                type="text"
                className="symbol-input"
                placeholder="e.g. AAPL, RELIANCE.NS"
                value={inputSymbol}
                onChange={(e) => setInputSymbol(e.target.value.toUpperCase())}
                autoFocus
              />
              <button
                type="submit"
                className={`analyze-btn ${loading ? "loading" : ""}`}
                disabled={loading}
              >
                {loading ? <span className="spinner" /> : "Analyze"}
              </button>
            </div>
          </form>

          <div className="suggestions">
            <span className="suggestions-label">Quick picks:</span>
            <div className="suggestions-chips">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.symbol}
                  className="chip"
                  onClick={() => handleSuggestion(s.symbol)}
                  disabled={loading}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <SearchHistory
            onSelect={handleHistorySelect}
            refreshTrigger={refreshHistory}
          />
        </aside>

        <section className="results-area">
          {!loading && !data && !error && (
            <div className="idle-state">
              <div className="idle-icon">◈</div>
              <h2 className="idle-title">Enter a symbol to begin</h2>
              <p className="idle-subtitle">
                SmartTrader uses RSI, trend analysis, market awareness, and a
                Random Forest ML model to give you a clear Buy / Hold / Sell recommendation.
              </p>
              <div className="idle-tips">
                <div className="tip">
                  <span className="tip-label buy">BUY</span>
                  RSI &lt; 30 or upward trend + RSI &lt; 40
                </div>
                <div className="tip">
                  <span className="tip-label sell">SELL</span>
                  RSI &gt; 70 or downward trend + RSI &gt; 60
                </div>
                <div className="tip">
                  <span className="tip-label hold">HOLD</span>
                  No strong signal detected
                </div>
              </div>
            </div>
          )}

          {loading && (
            <div className="loading-state">
              <div className="loading-ring" />
              <p className="loading-text">Fetching market data...</p>
              <p className="loading-sub">Running RSI, trend, market &amp; ML analysis</p>
            </div>
          )}

          {error && !loading && (
            <div className="error-state">
              <span className="error-icon">⚠</span>
              <p className="error-text">{error}</p>
              {hint && <p className="error-hint">💡 {hint}</p>}
              {!hint && (
                <p className="error-hint">
                  Indian stocks use suffix .NS — e.g. RELIANCE.NS, TCS.NS, HDFCBANK.NS
                </p>
              )}
            </div>
          )}

          {data && !loading && (
            <>
              {showMlOfflineWarning && (
                <div className="ml-offline-banner">
                  <span className="ml-offline-icon">⚠</span>
                  <span>
                    ML model unavailable
                    {data.ml?.error ? ` — ${data.ml.error}` : ""}.
                    Showing RSI-based signals only.
                  </span>
                </div>
              )}
              <div className="results-grid">
                <StockChart
                  prices={data.prices}
                  dates={data.dates}
                  symbol={data.symbol}
                  recommendation={data.recommendation}
                />
                <RecommendationCard data={data} />
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default Dashboard;