const mongoose = require("mongoose");

const auctionChatMessageSchema = new mongoose.Schema(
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
    },
    senderName: {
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

auctionChatMessageSchema.index({ auctionId: 1, createdAt: -1 });

module.exports = mongoose.model("AuctionChatMessage", auctionChatMessageSchema);
