/**
 * SearchHistory Model
 * Stores previous stock analysis searches in MongoDB
 */

const mongoose = require("mongoose");

const searchHistorySchema = new mongoose.Schema(
  {
    symbol: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    recommendation: {
      type: String,
      enum: ["BUY", "HOLD", "SELL"],
      required: true,
    },
    rsi: {
      type: Number,
    },
    prediction: {
      type: String,
      enum: ["UP", "DOWN", "NEUTRAL"],
    },
    reason: {
      type: String,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

module.exports = mongoose.model("SearchHistory", searchHistorySchema);
