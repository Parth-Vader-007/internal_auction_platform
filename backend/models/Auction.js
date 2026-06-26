const mongoose = require("mongoose");

function toDateOrNull(value) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeInvitedRepEntries(entries) {
  const normalizedMap = new Map();
  const list = Array.isArray(entries) ? entries : [];

  for (const entry of list) {
    const rawEmail =
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object"
          ? entry.email
          : "";
    const email = String(rawEmail || "").trim().toLowerCase();
    if (!email) {
      continue;
    }
    const bidInInitialWindow =
      entry && typeof entry === "object" ? Boolean(entry.bidInInitialWindow) : false;
    const firstBidAt =
      entry && typeof entry === "object" ? toDateOrNull(entry.firstBidAt) : null;
    const existing = normalizedMap.get(email);
    const existingFirstBidAt = toDateOrNull(existing?.firstBidAt);
    const earliestFirstBidAt =
      existingFirstBidAt && firstBidAt
        ? new Date(Math.min(existingFirstBidAt.getTime(), firstBidAt.getTime()))
        : existingFirstBidAt || firstBidAt || null;
    normalizedMap.set(email, {
      email,
      bidInInitialWindow: Boolean(existing?.bidInInitialWindow || bidInInitialWindow),
      firstBidAt: earliestFirstBidAt,
    });
  }

  return Array.from(normalizedMap.values());
}

const invitedRepSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    bidInInitialWindow: { type: Boolean, default: false, required: true },
    firstBidAt: { type: Date, default: null },
  },
  { _id: false }
);

const auctionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    invitedRepEmails: {
      type: [invitedRepSchema],
      default: [],
      set: normalizeInvitedRepEntries,
    },
    auctionStartTime: { type: Date, required: true },
    auctionEndTime: { type: Date, required: true },
    originalEndTime: { type: Date, required: true },
    prizeDraw: {
      winnerEmail: { type: String, lowercase: true, trim: true, default: null },
      winnerName: { type: String, trim: true, default: null }
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Auction", auctionSchema);
