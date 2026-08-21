# ◈ SmartTrader — AI-Powered Stock Decision Assistant

A full-stack MVP built with the **MERN stack** that gives **Buy / Hold / Sell** recommendations based on RSI and linear regression trend analysis.

---

## 📁 Project Structure

```
smarttrader/
├── backend/
│   ├── controllers/
│   │   ├── analyzeController.js   # Stock fetch + analysis logic
│   │   └── historyController.js   # Search history CRUD
│   ├── models/
│   │   └── SearchHistory.js       # MongoDB schema
│   ├── routes/
│   │   ├── analyze.js             # GET /api/analyze/:symbol
│   │   └── history.js             # GET/DELETE /api/history
│   ├── utils/
│   │   └── indicators.js          # RSI + Linear Regression + Decision Engine
│   ├── server.js                  # Express app entry point
│   ├── package.json
│   └── .env.example
│
└── frontend/
    ├── public/
    │   └── index.html
    ├── src/
    │   ├── components/
    │   │   ├── StockChart.js         # Recharts line chart
    │   │   ├── RecommendationCard.js # BUY/HOLD/SELL card + RSI gauge
    │   │   └── SearchHistory.js      # History sidebar panel
    │   ├── hooks/
    │   │   └── useStockAnalysis.js   # API call + state management
    │   ├── pages/
    │   │   └── Dashboard.js          # Main page layout
    │   ├── utils/
    │   │   └── api.js                # Axios API wrapper
    │   ├── App.js
    │   ├── index.js
    │   └── styles.css
    ├── package.json
    └── .env.example
```

---

## ⚙️ Prerequisites

- **Node.js** v18+ — [Download](https://nodejs.org/)
- **MongoDB** — Either:
  - Local: [Install MongoDB Community](https://www.mongodb.com/try/download/community)
  - Cloud: [MongoDB Atlas (free tier)](https://www.mongodb.com/cloud/atlas)
- **npm** v9+ (comes with Node.js)

---

## 🚀 Setup & Installation

### Step 1 — Clone / Download the project

```bash
# If using git
git clone https://github.com/yourname/smarttrader.git
cd smarttrader

# Or just unzip and cd into the folder
cd smarttrader
```

---

### Step 2 — Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Create your .env file
cp .env.example .env
```

Edit `.env` with your MongoDB URI:

```env
MONGO_URI=mongodb://localhost:27017/smarttrader
PORT=5000
NODE_ENV=development
```

> **MongoDB Atlas users:** Replace MONGO_URI with your Atlas connection string:
> `mongodb+srv://username:password@cluster0.xxxxx.mongodb.net/smarttrader`

---

### Step 3 — Frontend Setup

```bash
cd ../frontend

# Install dependencies
npm install

# Create your .env file (optional — proxy is pre-configured)
cp .env.example .env
```

---

## ▶️ Running the Application

You need **two terminal windows** — one for backend, one for frontend.

### Terminal 1 — Start Backend

```bash
cd backend

# Development mode (auto-restarts on file changes)
npm run dev

# OR production mode
npm start
```

Expected output:
```
✅ MongoDB connected
🚀 SmartTrader API running on http://localhost:5000
```

### Terminal 2 — Start Frontend

```bash
cd frontend
npm start
```

Expected output:
```
Compiled successfully!
Local: http://localhost:3000
```

Open **http://localhost:3000** in your browser.

---

## 🔌 API Reference

### `GET /api/analyze/:symbol`

Fetches stock data and returns analysis.

**Parameters:**
- `symbol` — Stock ticker (e.g., `AAPL`, `TSLA`, `RELIANCE.NS`, `TCS.NS`)

**Response:**
```json
{
  "symbol": "AAPL",
  "prices": [172.50, 173.20, ...],
  "dates": ["2024-01-02", "2024-01-03", ...],
  "rsi": 42.38,
  "prediction": "UP",
  "predictedNext": 189.44,
  "slope": 0.142,
  "recommendation": "BUY",
  "reason": "RSI is 42.38 — near oversold territory — and the linear regression trend shows an upward price trajectory...",
  "dataPoints": 87
}
```

### `GET /api/history`

Returns the last 20 searched symbols.

**Response:**
```json
{
  "history": [
    {
      "_id": "...",
      "symbol": "AAPL",
      "recommendation": "BUY",
      "rsi": 42.38,
      "prediction": "UP",
      "createdAt": "2024-04-23T10:30:00.000Z"
    }
  ]
}
```

### `DELETE /api/history`

Clears all search history.

---

## 📊 How RSI Is Calculated

**RSI (Relative Strength Index)** is a momentum oscillator that measures the speed and change of price movements.

### Algorithm (14-period Wilder's RSI):

1. Collect the last N closing prices
2. Calculate daily changes: `change[i] = price[i] - price[i-1]`
3. Separate into gains (positive changes) and losses (absolute negative changes)
4. Initial averages: `avgGain = sum(gains[0..13]) / 14`
5. Apply Wilder's smoothing for subsequent periods:
   - `avgGain = (prevAvgGain × 13 + currentGain) / 14`
   - `avgLoss = (prevAvgLoss × 13 + currentLoss) / 14`
6. Compute RS: `RS = avgGain / avgLoss`
7. Compute RSI: `RSI = 100 - (100 / (1 + RS))`

**Interpretation:**
| RSI Range | Signal |
|-----------|--------|
| < 30 | Oversold → BUY signal |
| 30–70 | Neutral → HOLD |
| > 70 | Overbought → SELL signal |

---

## 📈 How Linear Regression Prediction Works

Simple linear regression fits a straight line `y = mx + b` through the last 30 closing prices.

### Algorithm:

1. Use the last 30 price data points
2. Assign x values as time indices: `[0, 1, 2, ..., 29]`
3. Calculate slope:
   ```
   slope = Σ((xᵢ - x̄)(yᵢ - ȳ)) / Σ((xᵢ - x̄)²)
   ```
4. Calculate intercept: `b = ȳ - slope × x̄`
5. Predict next value: `predictedNext = slope × 30 + b`
6. Normalize slope as % of average price:
   - `slopePercent > 0.05%` → trend = **UP**
   - `slopePercent < -0.05%` → trend = **DOWN**
   - Otherwise → **NEUTRAL**

---

## 🧠 Decision Engine Logic

```
Primary signals (RSI-based):
  RSI < 30                        → BUY  (oversold)
  RSI > 70                        → SELL (overbought)

Enhanced signals (RSI + Trend):
  Trend == UP   AND RSI < 40      → BUY  (momentum building)
  Trend == DOWN AND RSI > 60      → SELL (momentum fading)
  Anything else                   → HOLD
```

---

## 🌐 Stock Symbol Examples

| Company | Symbol |
|---------|--------|
| Apple | `AAPL` |
| Tesla | `TSLA` |
| Nvidia | `NVDA` |
| Google | `GOOGL` |
| Amazon | `AMZN` |
| Reliance Industries | `RELIANCE.NS` |
| Tata Consultancy Services | `TCS.NS` |
| Infosys | `INFY.NS` |
| HDFC Bank | `HDFCBANK.NS` |
| Wipro | `WIPRO.NS` |

> **Note:** Indian NSE stocks require the `.NS` suffix. BSE stocks use `.BO`.

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Recharts, Axios |
| Backend | Node.js, Express 4 |
| Database | MongoDB, Mongoose |
| Data Source | Yahoo Finance (yahoo-finance2) |
| Styling | Pure CSS with CSS variables |

---

## 🔧 Troubleshooting

**"Could not find stock data for X"**
→ Check the symbol format. Indian stocks need `.NS` suffix.

**MongoDB connection failed**
→ The app still works, but history won't be saved. Start MongoDB locally: `mongod --dbpath /data/db`

**Port 5000 already in use**
→ Change `PORT=5001` in `.env` and update the frontend proxy in `package.json`.

**Yahoo Finance rate limiting**
→ Wait a minute and try again. Yahoo Finance has informal rate limits.

---

## 🚀 Extending the MVP

Ideas for v2:
- Add volume analysis to RSI confirmation
- Implement MACD indicator
- Add candlestick chart option
- Add email alerts for BUY/SELL signals
- Deploy backend to Railway/Render, frontend to Vercel

---

## ⚠️ Disclaimer

SmartTrader is for **educational purposes only**. It does not constitute financial advice. Always consult a qualified financial advisor before making investment decisions.
