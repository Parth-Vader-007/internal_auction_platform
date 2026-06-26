require("dotenv").config();
const mongoose = require("mongoose");
const { connectDB } = require("../db");

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function parseDateOrNull(value) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeInvitedRepEntries(entries) {
  const byEmail = new Map();
  const list = Array.isArray(entries) ? entries : [];

  for (const entry of list) {
    const rawEmail =
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object"
          ? entry.email
          : "";
    const email = normalizeEmail(rawEmail);
    if (!email) {
      continue;
    }

    const bidInInitialWindow =
      entry && typeof entry === "object" ? Boolean(entry.bidInInitialWindow) : false;
    const firstBidAt =
      entry && typeof entry === "object" ? parseDateOrNull(entry.firstBidAt) : null;

    const existing = byEmail.get(email);
    const existingFirstBidAt = parseDateOrNull(existing?.firstBidAt);
    const earliestFirstBidAt =
      existingFirstBidAt && firstBidAt
        ? new Date(Math.min(existingFirstBidAt.getTime(), firstBidAt.getTime()))
        : existingFirstBidAt || firstBidAt || null;

    byEmail.set(email, {
      email,
      bidInInitialWindow: Boolean(existing?.bidInInitialWindow || bidInInitialWindow),
      firstBidAt: earliestFirstBidAt,
    });
  }

  return Array.from(byEmail.values());
}

async function backfillAuctionInvitedReps() {
  await connectDB();

  const collection = mongoose.connection.collection("auctions");
  const cursor = collection.find(
    {},
    {
      projection: {
        _id: 1,
        invitedRepEmails: 1,
      },
    }
  );

  let scanned = 0;
  let modified = 0;

  while (await cursor.hasNext()) {
    const auction = await cursor.next();
    scanned += 1;

    const normalizedEntries = normalizeInvitedRepEntries(auction?.invitedRepEmails);
    const result = await collection.updateOne(
      { _id: auction._id },
      {
        $set: {
          invitedRepEmails: normalizedEntries,
        },
      }
    );

    if (result.modifiedCount > 0) {
      modified += 1;
    }
  }

  console.log(`Scanned ${scanned} auctions; updated ${modified} auctions.`);
}

backfillAuctionInvitedReps()
  .catch((err) => {
    console.error("Failed to backfill auction invited reps:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
