/**
 * useStockAnalysis Hook
 * Manages stock analysis state: loading, error, hint, data
 */

import { useState, useCallback } from "react";
import { analyzeStock } from "../utils/api";

export function useStockAnalysis() {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [hint, setHint]       = useState(null);

  const analyze = useCallback(async (symbol) => {
    if (!symbol || symbol.trim() === "") {
      setError("Please enter a stock symbol.");
      return;
    }

    setLoading(true);
    setError(null);
    setHint(null);
    setData(null);

    try {
      const result = await analyzeStock(symbol.trim());
      setData(result);
    } catch (err) {
      const message =
        err.response?.data?.error ||
        err.message ||
        "Something went wrong. Please try again.";
      const hintMsg = err.response?.data?.hint || null;
      setError(message);
      setHint(hintMsg);
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setData(null);
    setError(null);
    setHint(null);
    setLoading(false);
  }, []);

  return { data, loading, error, hint, analyze, reset };
}
