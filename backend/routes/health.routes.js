const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

router.get("/", (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;

  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? "OK" : "DEGRADED",
    database: dbReady ? "connected" : "disconnected",
    message: dbReady
      ? "LearnMax backend is healthy"
      : "Database connection is not ready",
  });
});

module.exports = router;
