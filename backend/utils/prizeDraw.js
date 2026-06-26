const Auction = require("../models/Auction");
const Item = require("../models/Items");
const User = require("../models/User");
const { notify } = require("../routes/notificationRoutes");
const { notifyGiftCardWinner } = require("./auctionNotification");

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase() || null;
}

function extractInvitedRepEmail(entry) {
  if (typeof entry === "string") {
    return normalizeEmail(entry);
  }
  if (entry && typeof entry === "object") {
    return normalizeEmail(entry.email);
  }
  return null;
}

/**
 * For a given auction, find a random invited rep who did NOT win any item
 * and store them on the auction.prizeDraw field.
 *
 * Idempotent: if prizeDraw is already set, it is left unchanged.
 *
 * Returns the updated auction document (or null if no draw was made).
 */
async function runPrizeDrawForAuction(auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) {
    return null;
  }

  // If we already have a prize draw winner, do nothing.
  if (auction.prizeDraw && (auction.prizeDraw.winnerEmail || auction.prizeDraw.winnerName)) {
    return auction;
  }

  const invited = Array.isArray(auction.invitedRepEmails)
    ? auction.invitedRepEmails.map(extractInvitedRepEmail).filter(Boolean)
    : [];

  if (!invited.length) {
    return auction;
  }

  // Find all winners for this auction.
  const items = await Item.find({
    auctionId: auction._id,
    winnerEmail: { $ne: null }
  }).select("winnerEmail");

  const winnerEmailSet = new Set(
    items
      .map((item) => normalizeEmail(item.winnerEmail))
      .filter(Boolean)
  );

  // Candidates are invited reps who are NOT in the winners set.
  const candidates = invited.filter((email) => !winnerEmailSet.has(email));
  if (!candidates.length) {
    return auction;
  }

  const randomIndex = Math.floor(Math.random() * candidates.length);
  const winnerEmail = candidates[randomIndex];

  let winnerName = null;
  if (winnerEmail) {
    const user = await User.findOne({ email: winnerEmail }).select("firstName lastName email");
    if (user) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
      winnerName = fullName || normalizeEmail(user.email);
    } else {
      winnerName = winnerEmail;
    }
  }

  auction.prizeDraw = {
    winnerEmail: winnerEmail || null,
    winnerName: winnerName || null
  };

  await auction.save();

  await notifyGiftCardWinner({ userEmail: auction.prizeDraw.winnerEmail, auctionId: auction._id });
  return auction;
}

module.exports = {
  runPrizeDrawForAuction
};

