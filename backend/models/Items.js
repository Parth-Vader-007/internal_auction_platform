const mongoose = require("mongoose");

const itemSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    category: { type: String, default: "" },
    description: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    price: { type: Number, default: 0 },
    estimatedValue: { type: Number, default: null },
    type: {
      type: String,
      enum: ['physical', 'digital'],
      default: 'physical',
      lowercase: true,
      trim: true
    },
    currentBid: { type: Number, default: 0 },
    currentBidderEmail: { type: String, lowercase: true, trim: true, default: null },
    winnerEmail: { type: String, lowercase: true, trim: true, default: null },
    auctionId: { type: mongoose.Schema.Types.ObjectId, ref: "Auction", default: null },
    auctionStartTime: { type: Date, default: null },
    auctionEndTime: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Item", itemSchema);
