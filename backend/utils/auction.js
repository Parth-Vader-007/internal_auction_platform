function toDate(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

function getAuctionStatus(item, now = new Date()) {
  const start = toDate(item.auctionStartTime);
  const end = toDate(item.auctionEndTime);

  // If there is no valid timing information at all, treat as "scheduled"
  // so that bidding/closing logic does not accidentally allow actions.
  if (!start && !end) {
    return "scheduled";
  }

  if (start && now < start) {
    return "scheduled";
  }

  if (end && now >= end) {
    return "closed";
  }

  return "live";
}

// ── Timer extension constants ──
const MAX_EXTENSION_MS = 15 * 60 * 1000;  // max 15 min past the admin-set end time
const TEN_MIN_MS = 10 * 60 * 1000;        // extend if bid within last 10 min
const EXTEND_BY_MS = 3 * 60 * 1000;       // each extension adds 3 min

/**
 * If remaining time on the auction is <= 10 minutes and we haven't hit the
 * hard cap (originalEndTime + 15 min), extend auctionEndTime by 3 minutes.
 *
 * Returns the (possibly updated) auction document, or null if not found.
 */
async function tryExtendAuction(Auction, auctionId) {
  const auction = await Auction.findById(auctionId);
  if (!auction) return null;

  const now = new Date();
  const endMs = new Date(auction.auctionEndTime).getTime();
  const originalEndMs = new Date(auction.originalEndTime).getTime();
  const hardEndMs = originalEndMs + MAX_EXTENSION_MS;
  const remainingMs = endMs - now.getTime();

  if (remainingMs <= TEN_MIN_MS && endMs < hardEndMs) {
    const extendedMs = Math.min(endMs + EXTEND_BY_MS, hardEndMs);
    auction.auctionEndTime = new Date(extendedMs);
    await auction.save();
  }

  return auction;
}

function normalizeAuctionWindow(startInput, endInput) {
  const start = toDate(startInput);
  const end = toDate(endInput);

  if (!start || !end) {
    return { error: "Both auction start and end times are required." };
  }

  if (start >= end) {
    return { error: "Auction end time must be after start time." };
  }

  return { start, end };
}

module.exports = {
  getAuctionStatus,
  normalizeAuctionWindow,
  tryExtendAuction,
  toDate,
  MAX_EXTENSION_MS,
  TEN_MIN_MS,
  EXTEND_BY_MS
};
