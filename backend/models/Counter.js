const mongoose = require("mongoose");

// Simple atomic counters (used to generate student numbers)
module.exports = mongoose.model(
  "Counter",
  new mongoose.Schema({
    _id: { type: String },          // e.g. "student-2026"
    seq: { type: Number, default: 0 },
  })
);