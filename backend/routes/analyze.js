/**
 * Analyze Route
 * GET /api/analyze/:symbol
 */

const express = require("express");
const router = express.Router();
const { analyzeStock } = require("../controllers/analyzeController");

router.get("/:symbol", analyzeStock);

module.exports = router;
