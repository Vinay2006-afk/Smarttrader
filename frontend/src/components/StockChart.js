/**
 * StockChart Component
 * Renders a responsive line chart of historical prices using Recharts
 */

import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";

// Custom tooltip component
const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="chart-tooltip">
        <p className="tooltip-date">{label}</p>
        <p className="tooltip-price">
          ₹ / $ {payload[0].value.toLocaleString()}
        </p>
      </div>
    );
  }
  return null;
};

function StockChart({ prices, dates, symbol, recommendation }) {
  // Build chart data array
  const chartData = useMemo(() => {
    return dates.map((date, i) => ({
      date: date.slice(5), // Show MM-DD for brevity
      fullDate: date,
      price: prices[i],
    }));
  }, [prices, dates]);

  // Determine line color based on recommendation
  const lineColor =
    recommendation === "BUY"
      ? "#00d97e"
      : recommendation === "SELL"
      ? "#ff4d6d"
      : "#f4c430";

  // Price range for Y-axis domain
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const padding = (maxPrice - minPrice) * 0.05;

  // Show every ~10th tick to avoid clutter
  const tickInterval = Math.floor(chartData.length / 8);

  return (
    <div className="chart-container">
      <div className="chart-header">
        <h3 className="chart-title">{symbol} — 90-Day Price History</h3>
        <span className="chart-subtitle">
          {dates[0]} → {dates[dates.length - 1]}
        </span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 20, left: 10, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
          <XAxis
            dataKey="date"
            tick={{ fill: "#8a8fa8", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
            interval={tickInterval}
          />
          <YAxis
            domain={[minPrice - padding, maxPrice + padding]}
            tick={{ fill: "#8a8fa8", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) =>
              v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(0)
            }
            width={50}
          />
          <Tooltip content={<CustomTooltip />} />
          {/* Reference line at current price */}
          <ReferenceLine
            y={prices[prices.length - 1]}
            stroke={lineColor}
            strokeDasharray="4 4"
            strokeOpacity={0.4}
          />
          <Line
            type="monotone"
            dataKey="price"
            stroke={lineColor}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5, fill: lineColor, strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default StockChart;
