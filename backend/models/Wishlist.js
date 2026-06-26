const mongoose = require("mongoose");

const wishlistEntrySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    imageUrl: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
    desiredPrice: { type: Number, default: null }
  },
  { timestamps: true }
);

const wishlistSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    items: [{ type: mongoose.Schema.Types.ObjectId, ref: "Item" }],
    entries: {
      type: [wishlistEntrySchema],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.models.Wishlist || mongoose.model("Wishlist", wishlistSchema);
