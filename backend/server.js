const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

app.use("/api/analyze", require("./routes/analyze"));
app.use("/api/history", require("./routes/history"));
app.use("/api/market",  require("./routes/market"));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`🚀 SmartTrader API running on http://localhost:${PORT}`);
  console.log(`📦 No MongoDB needed — history stored in memory`);
});
