/**
 * In-memory history store — no MongoDB required.
 * Resets when server restarts (fine for MVP).
 */

const history = [];

function getHistory(req, res) {
  const recent = [...history].reverse().slice(0, 20);
  return res.json({ history: recent });
}

function clearHistory(req, res) {
  history.length = 0;
  return res.json({ message: "History cleared" });
}

function saveToHistory(entry) {
  history.push({
    _id: Date.now().toString(),
    symbol: entry.symbol,
    recommendation: entry.recommendation,
    rsi: entry.rsi,
    prediction: entry.prediction,
    createdAt: new Date().toISOString(),
  });
  if (history.length > 100) history.shift();
}

module.exports = { getHistory, clearHistory, saveToHistory };
