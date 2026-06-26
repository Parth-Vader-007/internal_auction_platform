const Item = require("../models/Items");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const { notifyWinner } = require("./auctionNotification");

/**
 * Finalize all items for a given auctionId.
 *
 * For every item that has a currentBidderEmail and hasn't already been
 * finalized (winnerEmail is null):
 *   1. Charge the winner's kogbucks and release hold.
 *   2. Record a debit transaction.
 *   3. Set item.winnerEmail.
 *
 * Items with no bids just have any lingering holds released.
 *
 * Returns { finalized: [...], noBid: [...], failed: [...] }
 */
async function finalizeAuctionItems(auctionId) {
  const items = await Item.find({ auctionId });

  const results = { finalized: [], noBid: [], failed: [] };

  for (const item of items) {
    // Already finalized — skip
    if (item.winnerEmail) {
      results.finalized.push({
        itemId: item._id,
        winnerEmail: item.winnerEmail,
        alreadyDone: true,
      });
      continue;
    }

    // No bids on this item
    if (!item.currentBidderEmail || !item.currentBid || item.currentBid <= 0) {
      results.noBid.push({ itemId: item._id });
      continue;
    }

    const winnerEmail = item.currentBidderEmail.toLowerCase();
    const amount = item.currentBid;

    try {
      // Charge the winner's kogbucks and release hold atomically
      const winner = await User.findOneAndUpdate(
        { email: winnerEmail, hold: true, kogbucks: { $gte: amount } },
        { $inc: { kogbucks: -amount }, $set: { hold: false } },
        { new: true }
      );

      if (!winner) {
        // Best-effort: release hold even if balance check failed
        await User.updateOne(
          { email: winnerEmail },
          { $set: { hold: false } }
        );
        results.failed.push({
          itemId: item._id,
          winnerEmail,
          reason: "Insufficient kogbucks or hold mismatch",
        });
        continue;
      }

      // Mark item as finalized
      item.winnerEmail = winnerEmail;
      await item.save();

      // Record transaction
      const transaction = new Transaction({
        email: winnerEmail,
        type: "debit",
        amount,
        description: `Auction win for item "${item.title}"`,
        balanceAfter: winner.kogbucks,
      });
      await transaction.save();

      await notifyWinner({
        userEmail: winnerEmail,
        item,
        auctionId: item.auctionId,
        amount,
      });

      results.finalized.push({
        itemId: item._id,
        winnerEmail,
        amountCharged: amount,
        balanceAfter: winner.kogbucks,
      });
    } catch (err) {
      results.failed.push({
        itemId: item._id,
        winnerEmail,
        reason: err.message || "Unknown error",
      });
    }
  }

  return results;
}

module.exports = { finalizeAuctionItems };
