/**
 * API Utility
 * Centralized axios instance for all backend calls
 */

import axios from "axios";

const BASE_URL = process.env.REACT_APP_API_URL || "";

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30000, // 30 second timeout for stock data fetching
});

/**
 * Analyze a stock symbol
 * @param {string} symbol - e.g., "AAPL", "RELIANCE.NS"
 * @returns {Promise<Object>} Analysis result
 */
export const analyzeStock = async (symbol) => {
  const response = await api.get(`/api/analyze/${encodeURIComponent(symbol)}`);
  return response.data;
};

/**
 * Fetch search history
 * @returns {Promise<Object>} History array
 */
export const fetchHistory = async () => {
  const response = await api.get("/api/history");
  return response.data;
};

export default api;
