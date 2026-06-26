const mongoose = require("mongoose");

const auctionDirectMessageSchema = new mongoose.Schema(
  {
    auctionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Auction",
      required: true,
      index: true,
    },
    senderEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    senderName: {
      type: String,
      default: "",
      trim: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    recipientName: {
      type: String,
      default: "",
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

auctionDirectMessageSchema.index({ auctionId: 1, createdAt: -1 });
auctionDirectMessageSchema.index({ auctionId: 1, senderEmail: 1, recipientEmail: 1, createdAt: -1 });

module.exports = mongoose.model("AuctionDirectMessage", auctionDirectMessageSchema);
