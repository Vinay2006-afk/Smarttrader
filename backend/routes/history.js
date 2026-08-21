/**
 * History Route
 * GET  /api/history - fetch last 20 searches
 * DELETE /api/history - clear all history
 */

const express = require("express");
const router = express.Router();
const { getHistory, clearHistory } = require("../controllers/historyController");

router.get("/", getHistory);
router.delete("/", clearHistory);

module.exports = router;
