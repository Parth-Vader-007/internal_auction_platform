const mongoose = require("mongoose");
const { createEmptyWishlist, deleteWishlistByEmail } = require("../utils/wishlistSync");

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    firstName: {
            type: String,
            trim: true,
    },
    lastName: {
        type: String,
        trim: true,
    },
    dateOfBirth: {
        type: Date,
    },
    kogbucks: {
        type: Number,
        default: 0,
        required: true,
    },
    hold: {
        type: Boolean,
        default: false,
        required: true,
    },
    emailNotificationsEnabled: {
      type: Boolean,
      default: false,
      required: true,
    },
    notificationPreferences: {
      type: [String],
      enum: ["OUTBID", "WINNER", "INVITE", "GIFT_CARD_WINNER", "AUCTION_ANNOUNCEMENT"],
      default: ["OUTBID", "WINNER", "INVITE", "GIFT_CARD_WINNER", "AUCTION_ANNOUNCEMENT"],
    },
  },
  { timestamps: true }
);

userSchema.post("save", async function syncWishlistForUser(doc, next) {
  try {
    await createEmptyWishlist(doc.email);
    next();
  } catch (error) {
    next(error);
  }
});

userSchema.post("findOneAndDelete", async function removeWishlistForDeletedUser(doc, next) {
  try {
    if (doc?.email) {
      await deleteWishlistByEmail(doc.email);
    }
    next();
  } catch (error) {
    next(error);
  }
});

userSchema.post("deleteOne", { document: true, query: false }, async function removeWishlistForDeletedUserDoc(next) {
  try {
    if (this?.email) {
      await deleteWishlistByEmail(this.email);
    }
    next();
  } catch (error) {
    next(error);
  }
});

module.exports = mongoose.model("User", userSchema);
