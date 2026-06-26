const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    userEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    type: {
      type: String,
      required: true,
      enum: ["OUTBID", "WINNER", "INVITE", "GIFT_CARD_WINNER", "AUCTION_ANNOUNCEMENT"],
    },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    auctionId: { type: mongoose.Schema.Types.ObjectId, ref: "Auction", default: null },
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: "Item", default: null },
    read: { type: Boolean, default: false, index: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

notificationSchema.index({ userEmail: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
