/**
 * SearchHistory Component
 * Displays recent analysis history from MongoDB
 */

import React, { useEffect, useState } from "react";
import { fetchHistory } from "../utils/api";

function SearchHistory({ onSelect, refreshTrigger }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const { history: h } = await fetchHistory();
        setHistory(h || []);
      } catch {
        // Silently fail if DB isn't connected
        setHistory([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [refreshTrigger]);

  if (loading) {
    return (
      <div className="history-panel">
        <h4 className="history-title">Recent Searches</h4>
        <p className="history-empty">Loading...</p>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="history-panel">
        <h4 className="history-title">Recent Searches</h4>
        <p className="history-empty">No searches yet.</p>
      </div>
    );
  }

  const recColor = (rec) =>
    rec === "BUY" ? "#00d97e" : rec === "SELL" ? "#ff4d6d" : "#f4c430";

  return (
    <div className="history-panel">
      <h4 className="history-title">Recent Searches</h4>
      <div className="history-list">
        {history.map((item) => (
          <button
            key={item._id}
            className="history-item"
            onClick={() => onSelect(item.symbol)}
          >
            <span className="history-symbol">{item.symbol}</span>
            <span
              className="history-rec"
              style={{ color: recColor(item.recommendation) }}
            >
              {item.recommendation}
            </span>
            <span className="history-time">
              {new Date(item.createdAt).toLocaleDateString()}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default SearchHistory;
