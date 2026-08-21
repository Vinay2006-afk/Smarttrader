/**
 * RecommendationCard — Stage 5
 * Adds ADX, OBV, ATR indicator row below the existing metrics
 */

import React, { useState } from "react";

// ── RSI Gauge ──────────────────────────────────────────────────────────────────
function RSIGauge({ value }) {
  const pct   = Math.min(100, Math.max(0, value));
  const color = value < 30 ? "#00d97e" : value > 70 ? "#ff4d6d" : "#f4c430";
  const zone  = value < 30 ? "Oversold" : value > 70 ? "Overbought" : "Neutral";
  return (
    <div className="rsi-gauge">
      <div className="rsi-label-row">
        <span className="rsi-label">RSI</span>
        <span className="rsi-value" style={{ color }}>
          {value} <span className="rsi-zone">({zone})</span>
        </span>
      </div>
      <div className="rsi-track">
        <div className="rsi-zone-marker oversold"   style={{ left: "30%" }} />
        <div className="rsi-zone-marker overbought" style={{ left: "70%" }} />
        <div className="rsi-fill"  style={{ width: `${pct}%`, background: color }} />
        <div className="rsi-thumb" style={{ left:  `${pct}%`, background: color }} />
      </div>
      <div className="rsi-scale">
        <span>0</span><span>30</span><span>70</span><span>100</span>
      </div>
    </div>
  );
}

// ── Tooltip ────────────────────────────────────────────────────────────────────
function Tooltip({ lines }) {
  return (
    <div className="indicator-tooltip">
      {lines.map((line, i) => (
        <p key={i} className={line.type === "header" ? "tooltip-header" : "tooltip-line"}>
          {line.text}
        </p>
      ))}
    </div>
  );
}

// ── Indicator Box with Tooltip ─────────────────────────────────────────────────
function IndicatorBox({ label, value, sub, valueColor, tooltip }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="indicator-box"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span className="indicator-label">
        {label} <span className="indicator-info-icon">?</span>
      </span>
      <span className="indicator-value" style={{ color: valueColor }}>{value}</span>
      <span className="indicator-sub"   style={{ color: valueColor }}>{sub}</span>
      {hovered && <Tooltip lines={tooltip} />}
    </div>
  );
}

// ── Stage 5: New Indicators Row ────────────────────────────────────────────────
function IndicatorsRow({ indicators }) {
  if (!indicators) return null;
  const { adx, obv_change, atr_pct } = indicators;

  const adxColor = adx > 25 ? "#00d97e" : adx > 20 ? "#f4c430" : "#8a8fa8";
  const adxLabel = adx > 25 ? "Strong" : adx > 20 ? "Developing" : "Weak";
  const adxTooltip = [
    { type: "header", text: "ADX — Average Directional Index" },
    { type: "line",   text: "Measures how STRONG the current trend is, not its direction." },
    { type: "line",   text: "▸ Above 25 = strong trend → signals are more reliable" },
    { type: "line",   text: "▸ 20–25 = trend developing → watch carefully" },
    { type: "line",   text: "▸ Below 20 = weak/choppy market → avoid trading" },
    { type: "line",   text: `Current: ${adx?.toFixed(1)} (${adxLabel} trend)` },
  ];

  const obvColor   = obv_change > 0 ? "#00d97e" : obv_change < 0 ? "#ff4d6d" : "#8a8fa8";
  const obvLabel   = obv_change > 0 ? "Inflow" : obv_change < 0 ? "Outflow" : "Neutral";
  const obvSign    = obv_change > 0 ? "+" : "";
  const obvTooltip = [
    { type: "header", text: "OBV — On Balance Volume (10-day change)" },
    { type: "line",   text: "Tracks whether big money is flowing INTO or OUT OF the stock." },
    { type: "line",   text: "▸ Positive = buying pressure → good sign for BUY" },
    { type: "line",   text: "▸ Negative = selling pressure → good sign for SELL" },
    { type: "line",   text: "▸ OBV rising with price = confirmed uptrend" },
    { type: "line",   text: "▸ OBV falling with rising price = warning sign" },
    { type: "line",   text: `Current: ${obvSign}${obv_change?.toFixed(2)}% (${obvLabel})` },
  ];

  const atrColor   = atr_pct > 3 ? "#ff4d6d" : atr_pct > 1.5 ? "#f4c430" : "#00d97e";
  const atrLabel   = atr_pct > 3 ? "High" : atr_pct > 1.5 ? "Medium" : "Low";
  const atrTooltip = [
    { type: "header", text: "ATR — Average True Range (volatility)" },
    { type: "line",   text: "Measures how much the stock price moves on an average day." },
    { type: "line",   text: "▸ High ATR = large daily swings → risky, use caution" },
    { type: "line",   text: "▸ Low ATR  = small daily moves → more stable" },
    { type: "line",   text: "▸ Shown as % of price so it's comparable across stocks" },
    { type: "line",   text: "▸ Useful for setting stop-losses and position sizing" },
    { type: "line",   text: `Current: ${atr_pct?.toFixed(2)}% (${atrLabel} volatility)` },
  ];

  return (
    <div className="indicators-row">
      <IndicatorBox label="ADX"      value={adx?.toFixed(1)}              sub={`${adxLabel} trend`} valueColor={adxColor} tooltip={adxTooltip} />
      <IndicatorBox label="OBV (10d)" value={`${obvSign}${obv_change?.toFixed(2)}%`} sub={obvLabel}           valueColor={obvColor} tooltip={obvTooltip} />
      <IndicatorBox label="ATR"      value={`${atr_pct?.toFixed(2)}%`}   sub={`${atrLabel} vol`}   valueColor={atrColor} tooltip={atrTooltip} />
    </div>
  );
}

// ── Strategy Badge ─────────────────────────────────────────────────────────────
function StrategyBadge({ strategy, rsiRecommendation }) {
  const [expanded, setExpanded] = useState(false);
  if (!strategy?.available) return null;

  const { signalType, signalLabel, market, filters, wasDowngraded, finalRec, originalRec } = strategy;

  const badgeColor =
    signalType === "strong"   ? "#00d97e" :
    signalType === "blocked"  ? "#ff4d6d" :
    signalType === "conflict" ? "#f4c430" : "#8a8fa8";

  const badgeIcon =
    signalType === "strong"   ? "✓" :
    signalType === "blocked"  ? "⛔" :
    signalType === "conflict" ? "⚠" : "→";

  const marketColor = market.trend === "UP" ? "#00d97e" : market.trend === "DOWN" ? "#ff4d6d" : "#8a8fa8";
  const marketIcon  = market.trend === "UP" ? "↑" : market.trend === "DOWN" ? "↓" : "—";
  const changeSign  = market.change1mo >= 0 ? "+" : "";

  return (
    <div className="strategy-badge" style={{ borderColor: badgeColor }}>
      <div className="strategy-badge-top" onClick={() => setExpanded(e => !e)}>
        <div className="strategy-signal-row">
          <span className="strategy-icon"  style={{ color: badgeColor }}>{badgeIcon}</span>
          <span className="strategy-label" style={{ color: badgeColor }}>{signalLabel}</span>
          {wasDowngraded && (
            <span className="strategy-downgraded">{originalRec} → {finalRec}</span>
          )}
        </div>
        <div className="strategy-market-row">
          <span className="strategy-market-name">{market.index}</span>
          <span className="strategy-market-trend"  style={{ color: marketColor }}>{marketIcon} {market.trend}</span>
          <span className="strategy-market-change" style={{ color: marketColor }}>({changeSign}{market.change1mo}% / 1mo)</span>
        </div>
        <span className="strategy-toggle">{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <div className="strategy-filters">
          {filters.map((f, i) => (
            <div key={i} className="strategy-filter-row">
              <span className="strategy-filter-icon" style={{
                color: f.result === "STRONG" || f.result === "PASSED" ? "#00d97e"
                     : f.result === "BLOCKED" || f.result === "CONFLICT" ? "#ff4d6d" : "#8a8fa8"
              }}>{f.icon}</span>
              <div className="strategy-filter-text">
                <span className="strategy-filter-name">{f.name}</span>
                <span className="strategy-filter-detail">{f.detail}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Backtest ───────────────────────────────────────────────────────────────────
function BTMetric({ label, value, highlight }) {
  const isPositive = typeof value === "number" ? value > 0 : String(value).startsWith("+");
  const isNegative = typeof value === "number" ? value < 0 : String(value).startsWith("-");
  const color = highlight ? isPositive ? "#00d97e" : isNegative ? "#ff4d6d" : "#8a8fa8" : "#e8ecf4";
  const display = typeof value === "number" ? (value > 0 ? `+${value}%` : `${value}%`) : value;
  return (
    <div className="bt-metric">
      <span className="bt-metric-label">{label}</span>
      <span className="bt-metric-value" style={{ color }}>{display}</span>
    </div>
  );
}

function BacktestSection({ backtest }) {
  const [expanded, setExpanded] = useState(false);
  if (!backtest?.available) {
    return (
      <div className="bt-box bt-unavailable">
        <span className="bt-label">Backtest (6 months)</span>
        <span className="bt-unavailable-msg">⚠ {backtest?.error || "Backtest unavailable"}</span>
      </div>
    );
  }
  const { rsi: r, ml: m, mlAvailable } = backtest;
  return (
    <div className="bt-box">
      <div className="bt-header" onClick={() => setExpanded(e => !e)}>
        <span className="bt-label">Backtest (6 months)</span>
        <span className="bt-toggle">{expanded ? "▲ hide" : "▼ show"}</span>
      </div>
      <div className="bt-summary-row">
        <div className="bt-col">
          <span className="bt-col-title">RSI Strategy</span>
          <BTMetric label="Return"   value={r.totalReturn}  highlight />
          <BTMetric label="Win rate" value={`${r.winRate}%`} />
          <BTMetric label="Trades"   value={r.totalTrades} />
          <BTMetric label="Drawdown" value={r.maxDrawdown}  highlight />
          <BTMetric label="vs Hold"  value={r.vsBuyAndHold} highlight />
        </div>
        <div className="bt-divider" />
        <div className="bt-col">
          <span className="bt-col-title">ML Strategy</span>
          {mlAvailable && m ? (
            <>
              <BTMetric label="Return"   value={m.totalReturn}  highlight />
              <BTMetric label="Win rate" value={`${m.winRate}%`} />
              <BTMetric label="Trades"   value={m.totalTrades} />
              <BTMetric label="Drawdown" value={m.maxDrawdown}  highlight />
              <BTMetric label="vs Hold"  value={m.vsBuyAndHold} highlight />
            </>
          ) : <span className="bt-na">ML service offline</span>}
        </div>
      </div>
      <div className="bt-bh-row">
        <span className="bt-bh-label">Buy &amp; Hold return (6mo):</span>
        <span className="bt-bh-value" style={{ color: r.buyAndHold >= 0 ? "#00d97e" : "#ff4d6d" }}>
          {r.buyAndHold >= 0 ? "+" : ""}{r.buyAndHold}%
        </span>
      </div>
      {expanded && (
        <div className="bt-trades">
          <span className="bt-trades-title">Recent RSI trades</span>
          {r.trades?.length > 0 ? (
            <table className="bt-trades-table">
              <thead><tr><th>Buy</th><th>Sell</th><th>P&amp;L</th></tr></thead>
              <tbody>
                {r.trades.map((t, i) => (
                  <tr key={i}>
                    <td>{t.buyPrice}</td><td>{t.sellPrice}</td>
                    <td style={{ color: t.pnl >= 0 ? "#00d97e" : "#ff4d6d" }}>
                      {t.pnl >= 0 ? "+" : ""}{t.pnl}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <span className="bt-na">No closed trades in this period</span>}
        </div>
      )}
    </div>
  );
}

// ── Main Card ──────────────────────────────────────────────────────────────────
function RecommendationCard({ data }) {
  const { recommendation, rsiRecommendation, reason, rsi,
          prediction, symbol, predictedNext, prices } = data;

  const currentPrice = prices[prices.length - 1];
  const recColor = recommendation === "BUY" ? "#00d97e" : recommendation === "SELL" ? "#ff4d6d" : "#f4c430";
  const recIcon  = recommendation === "BUY" ? "↑" : recommendation === "SELL" ? "↓" : "→";
  const trendIcon  = prediction === "UP" ? "↗" : prediction === "DOWN" ? "↘" : "→";
  const trendColor = prediction === "UP" ? "#00d97e" : prediction === "DOWN" ? "#ff4d6d" : "#8a8fa8";

  return (
    <div className="rec-card">
      {/* Recommendation + Strategy Badge */}
      <div className="rec-badge-row">
        <div className="rec-badge" style={{ borderColor: recColor, color: recColor }}>
          <span className="rec-icon">{recIcon}</span>
          <span className="rec-text">{recommendation}</span>
        </div>
        <StrategyBadge strategy={data.strategy} rsiRecommendation={rsiRecommendation} />
        <div className="rec-symbol-price">
          <span className="rec-symbol">{symbol}</span>
          <span className="rec-price">
            {currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="metrics-row">
        <div className="metric-box">
          <span className="metric-label">Trend</span>
          <span className="metric-value" style={{ color: trendColor }}>{trendIcon} {prediction}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">RSI (14)</span>
          <span className="metric-value">{rsi}</span>
        </div>
        <div className="metric-box">
          <span className="metric-label">Predicted</span>
          <span className="metric-value">
            {predictedNext?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>
      </div>

      {/* RSI Gauge */}
      <RSIGauge value={rsi} />

      {/* Stage 5: New indicators row */}
      <IndicatorsRow indicators={data.ml?.indicators} />

      {/* ML Model */}
      {data.ml?.available && (
        <div className="ml-box">
          <span className="ml-label">ML model (Random Forest · 10 features)</span>
          <div className="ml-rec-row">
            <span className="ml-badge" style={{
              color: data.ml.ml_recommendation === "BUY" ? "#00d97e" :
                     data.ml.ml_recommendation === "SELL" ? "#ff4d6d" : "#f4c430"
            }}>{data.ml.ml_recommendation}</span>
            <span className="ml-conf">{data.ml.confidence}% confidence</span>
          </div>
          {["BUY", "HOLD", "SELL"].map(rec => {
            const pct   = data.ml.probabilities[rec];
            const color = rec === "BUY" ? "#00d97e" : rec === "SELL" ? "#ff4d6d" : "#f4c430";
            return (
              <div key={rec} className="prob-row">
                <span className="prob-name">{rec}</span>
                <div className="prob-track">
                  <div className="prob-fill" style={{ width: pct + "%", background: color }} />
                </div>
                <span className="prob-pct">{pct}%</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Backtest */}
      <BacktestSection backtest={data.backtest} />

      {/* Reason */}
      <div className="reason-box">
        <span className="reason-label">Analysis</span>
        <p className="reason-text">{reason}</p>
      </div>
    </div>
  );
}

export default RecommendationCard;