const express = require("express");

const adminAuth = require("../middleware/adminAuth");
const User = require("../models/User");
const Item = require("../models/Items");
const Auction = require("../models/Auction");
const Wishlist = require("../models/Wishlist");
const { getAuctionStatus, normalizeAuctionWindow, toDate } = require("../utils/auction");
const { notifyAuctionAnnouncement, notifyInvite } = require("../utils/auctionNotification");
const { finalizeAuctionItems } = require("../utils/finalizeAuction");
const { runPrizeDrawForAuction } = require("../utils/prizeDraw");
const { createEmptyWishlist, syncWishlistsWithUsers } = require("../utils/wishlistSync");

const router = express.Router();

const mapWishlistEntry = (entry) => ({
  id: String(entry._id),
  title: entry.title || "",
  description: entry.description || "",
  imageUrl: entry.imageUrl || "",
  notes: entry.notes || "",
  desiredPrice: typeof entry.desiredPrice === "number" ? entry.desiredPrice : null,
  createdAt: entry.createdAt || null,
  updatedAt: entry.updatedAt || null
});

// All routes in this file require an admin JWT
router.use(adminAuth);

const normalizeEmails = (emails) =>
  Array.from(
    new Set(
      (Array.isArray(emails) ? emails : [])
        .map((email) => String(email || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );

const parseDateOrNull = (value) => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const extractInvitedRepEmail = (entry) => {
  if (typeof entry === "string") {
    return String(entry || "").trim().toLowerCase();
  }
  if (entry && typeof entry === "object") {
    return String(entry.email || "").trim().toLowerCase();
  }
  return "";
};

const normalizeInvitedRepEntries = (entries) => {
  const byEmail = new Map();
  const normalizedEntries = Array.isArray(entries) ? entries : [];

  for (const entry of normalizedEntries) {
    const email = extractInvitedRepEmail(entry);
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
};

// Create a new user account (admin-only)
// POST /api/admin/users
// Body: { firstName?: string, lastName?: string, email: string }
router.post("/users", async (req, res) => {
  try {
    const { firstName, lastName, email } = req.body;

    const trimmedEmail = String(email || "").trim().toLowerCase();
    if (!trimmedEmail) {
      return res.status(400).json({ message: "Email is required." });
    }

    const existing = await User.findOne({ email: trimmedEmail });
    if (existing) {
      return res.status(409).json({ message: "User already exists for this email." });
    }

    const user = await User.create({
      firstName,
      lastName,
      email: trimmedEmail,
    });
    await createEmptyWishlist(trimmedEmail);

    return res.status(201).json({
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email
      }
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to create user." });
  }
});

router.delete("/users/:id", async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id).select("_id email firstName lastName");
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json({
      message: "User deleted.",
      user: {
        id: user._id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName
      }
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to delete user." });
  }
});

// Optional: list users (admin-only)
// GET /api/admin/users
router.get("/users", async (req, res) => {
  try {
    const users = await User.find({})
      .sort({ createdAt: -1 })
      .select("_id firstName lastName email createdAt kogbucks hold");

    const emails = users.map((user) => String(user.email || "").toLowerCase()).filter(Boolean);
    await syncWishlistsWithUsers();
    const wishlists = await Wishlist.find({ email: { $in: emails } }).lean();

    const wishlistByEmail = new Map(
      wishlists.map((wishlist) => [String(wishlist.email).toLowerCase(), wishlist])
    );

    return res.json({
      users: users.map((u) => ({
        id: u._id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        wishlistItems: (((wishlistByEmail.get(String(u.email).toLowerCase()) || {}).entries || []).map(mapWishlistEntry)),
        kogbucks: u.kogbucks,
        hold: !!u.hold,
        createdAt: u.createdAt
      }))
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch users." });
  }
});

const mapAuctionResponse = (auction, itemCount = 0, latestWinnerEmail = null, latestWinnerName = null) => {
  const asObject = auction.toObject ? auction.toObject() : auction;
  const invitedReps = normalizeInvitedRepEntries(asObject.invitedRepEmails);
  return {
    ...asObject,
    invitedRepEmails: invitedReps.map((entry) => entry.email),
    invitedRepBidStatus: invitedReps,
    auctionStatus: getAuctionStatus(asObject),
    itemCount,
    latestWinnerEmail,
    latestWinnerName
  };
};

// Create auction (admin-only)
// POST /api/admin/auctions
router.post("/auctions", async (req, res) => {
  try {
    const {
      title,
      description,
      imageUrl,
      auctionStartTime,
      auctionEndTime
    } = req.body;

    const trimmedTitle = String(title || "").trim();
    if (!trimmedTitle) {
      return res.status(400).json({ message: "Title is required." });
    }

    const { start, end, error } = normalizeAuctionWindow(auctionStartTime, auctionEndTime);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const created = await Auction.create({
      title: trimmedTitle,
      description: String(description || "").trim(),
      imageUrl: String(imageUrl || "").trim(),
      invitedRepEmails: normalizeInvitedRepEntries(req.body?.invitedRepEmails),
      auctionStartTime: start,
      auctionEndTime: end,
      originalEndTime: end
    });

    return res.status(201).json({
      auction: mapAuctionResponse(created, 0)
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to create auction." });
  }
});

// List auctions (admin-only)
// GET /api/admin/auctions?status=all|scheduled|live|closed
router.get("/auctions", async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "all").toLowerCase();
    const allowed = new Set(["all", "scheduled", "live", "closed"]);
    if (!allowed.has(statusFilter)) {
      return res.status(400).json({ message: "Invalid status filter." });
    }

    const auctions = await Auction.find().sort({ auctionStartTime: -1, createdAt: -1 });
    const counts = await Item.aggregate([
      { $match: { auctionId: { $ne: null } } },
      { $group: { _id: "$auctionId", count: { $sum: 1 } } }
    ]);
    const countMap = new Map(counts.map((entry) => [String(entry._id), entry.count]));

    const winnerSummary = await Item.aggregate([
      { $match: { auctionId: { $ne: null }, winnerEmail: { $ne: null } } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$auctionId",
          latestWinnerEmail: { $first: "$winnerEmail" }
        }
      }
    ]);
    const winnerEmailMap = new Map(
      winnerSummary.map((entry) => [String(entry._id), entry.latestWinnerEmail || null])
    );

    const winnerEmails = Array.from(
      new Set(
        winnerSummary
          .map((entry) => String(entry.latestWinnerEmail || "").trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const winnerUsers = winnerEmails.length
      ? await User.find({ email: { $in: winnerEmails } }).select("email firstName lastName")
      : [];
    const winnerNameByEmail = new Map();
    for (const user of winnerUsers) {
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
      winnerNameByEmail.set(
        String(user.email || "").trim().toLowerCase(),
        fullName || String(user.email || "").trim().toLowerCase()
      );
    }

    const filtered =
      statusFilter === "all"
        ? auctions
        : auctions.filter((auction) => getAuctionStatus(auction) === statusFilter);

    return res.json({
      auctions: filtered.map((auction) =>
        mapAuctionResponse(
          auction,
          countMap.get(String(auction._id)) || 0,
          winnerEmailMap.get(String(auction._id)) || null,
          winnerNameByEmail.get(String(winnerEmailMap.get(String(auction._id)) || "").toLowerCase()) || null
        )
      )
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch auctions." });
  }
});

// Add invited reps to an auction (admin-only)
// POST /api/admin/auctions/:id/invited-reps
// Body: { emails: string[] }
router.post("/auctions/:id/invited-reps", async (req, res) => {
  try {
    const { id } = req.params;
    const emails = normalizeEmails(req.body?.emails);
    if (!emails.length) {
      return res.status(400).json({ message: "At least one email is required." });
    }

    const users = await User.find({ email: { $in: emails } }).select("email");
    const existingUserEmailSet = new Set(users.map((u) => String(u.email).toLowerCase()));
    const missingEmails = emails.filter((email) => !existingUserEmailSet.has(email));
    if (missingEmails.length) {
      return res.status(400).json({
        message: "Some users do not exist.",
        missingEmails
      });
    }

    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const current = normalizeInvitedRepEntries(auction.invitedRepEmails);
    const currentSet = new Set(current.map((entry) => entry.email));
    const newEmails = emails.filter((email) => !currentSet.has(email));
    const mergedEntries = normalizeInvitedRepEntries([
      ...current,
      ...emails.map((email) => ({ email, bidInInitialWindow: false, firstBidAt: null })),
    ]);
    auction.invitedRepEmails = mergedEntries;
    await auction.save();

    const notificationResults = await Promise.allSettled(
      newEmails.map((email) =>
        notifyInvite({
          userEmail: email,
          auctionId: auction._id,
        })
      )
    );

    for (const result of notificationResults) {
      if (result.status === "rejected") {
        console.error("Failed to create auction invite notification", {
          message: result.reason?.message || String(result.reason || "Unknown error"),
          auctionId: String(auction._id),
        });
      }
    }

    const itemCount = await Item.countDocuments({ auctionId: auction._id });
    return res.json({
      auction: mapAuctionResponse(auction, itemCount)
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to add invited reps." });
  }
});

// Remove one invited rep from an auction (admin-only)
// DELETE /api/admin/auctions/:id/invited-reps/:email
router.delete("/auctions/:id/invited-reps/:email", async (req, res) => {
  try {
    const { id, email } = req.params;
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ message: "Email is required." });
    }

    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const current = normalizeInvitedRepEntries(auction.invitedRepEmails);
    auction.invitedRepEmails = current.filter(
      (entry) => entry.email !== normalizedEmail
    );
    await auction.save();

    const itemCount = await Item.countDocuments({ auctionId: auction._id });
    return res.json({
      auction: mapAuctionResponse(auction, itemCount)
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to remove invited rep." });
  }
});

// Reschedule auction timeframe (admin-only)
// PATCH /api/admin/auctions/:id/schedule
router.patch("/auctions/:id/schedule", async (req, res) => {
  try {
    const { id } = req.params;
    const { auctionStartTime, auctionEndTime, title, description, imageUrl } = req.body;

    const { start, end, error } = normalizeAuctionWindow(auctionStartTime, auctionEndTime);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const update = {
      auctionStartTime: start,
      auctionEndTime: end,
      originalEndTime: end
    };

    if (title !== undefined) {
      const trimmedTitle = String(title || "").trim();
      if (!trimmedTitle) {
        return res.status(400).json({ message: "Title is required." });
      }
      update.title = trimmedTitle;
    }

    if (description !== undefined) {
      update.description = String(description || "").trim();
    }

    if (imageUrl !== undefined) {
      update.imageUrl = String(imageUrl || "").trim();
    }

    const auction = await Auction.findByIdAndUpdate(
      id,
      update,
      { new: true, runValidators: true }
    );

    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const itemCount = await Item.countDocuments({ auctionId: auction._id });

    return res.json({
      auction: mapAuctionResponse(auction, itemCount)
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to update auction schedule." });
  }
});

// Launch auction immediately (admin-only)
// POST /api/admin/auctions/:id/launch
router.post("/auctions/:id/launch", async (req, res) => {
  try {
    const { id } = req.params;
    const auction = await Auction.findById(id);

    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const now = new Date();
    const end = toDate(auction.auctionEndTime);
    if (!end || now >= end) {
      return res.status(400).json({ message: "Auction cannot be launched because it has ended." });
    }

    auction.auctionStartTime = now;
    await auction.save();

    const itemCount = await Item.countDocuments({ auctionId: auction._id });

    return res.json({
      auction: mapAuctionResponse(auction, itemCount)
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to launch auction." });
  }
});

// Close auction immediately (admin-only)
// POST /api/admin/auctions/:id/close
router.post("/auctions/:id/close", async (req, res) => {
  try {
    const { id } = req.params;
    const auction = await Auction.findById(id);

    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const now = new Date();
    auction.auctionEndTime = now;
    if (!auction.auctionStartTime || toDate(auction.auctionStartTime) > now) {
      auction.auctionStartTime = now;
    }

    await auction.save();

    // Finalize all items immediately now that the auction is closed
    const finalizeResults = await finalizeAuctionItems(auction._id);

    // Run prize draw for non-winning invited reps (idempotent).
    await runPrizeDrawForAuction(auction._id);

    const itemCount = await Item.countDocuments({ auctionId: auction._id });

    const updatedAuction = await Auction.findById(auction._id);

    return res.json({
      auction: mapAuctionResponse(updatedAuction || auction, itemCount),
      finalized: finalizeResults
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to close auction." });
  }
});

// Send an announcement to all users invited to one auction (admin-only)
// POST /api/admin/auctions/:id/announce
// Body: { message: string }
router.post("/auctions/:id/announce", async (req, res) => {
  try {
    const { id } = req.params;
    const message = String(req.body?.message || "").trim().replace(/\s+/g, " ");

    if (!message) {
      return res.status(400).json({ message: "Announcement message is required." });
    }

    if (message.length > 500) {
      return res.status(400).json({ message: "Announcement must be 500 characters or fewer." });
    }

    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const recipients = normalizeInvitedRepEntries(auction.invitedRepEmails).map((entry) => entry.email);
    if (!recipients.length) {
      return res.status(400).json({ message: "No invited users found for this auction." });
    }

    const results = await Promise.all(
      recipients.map((email) =>
        notifyAuctionAnnouncement({
          userEmail: email,
          auctionId: auction._id,
          announcement: message,
        })
      )
    );

    const sentCount = results.filter(Boolean).length;
    return res.json({
      message: `Announcement sent to ${sentCount} user${sentCount === 1 ? "" : "s"}.`,
      sentCount,
      recipientCount: recipients.length,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to send announcement." });
  }
});

// Add item to auction (admin-only)
// POST /api/admin/auctions/:id/items
router.post("/auctions/:id/items", async (req, res) => {
  try {
    const { id } = req.params;
    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const { title, category, description, imageUrl, estimatedValue: estimatedValueRaw, type: itemType } = req.body;
    const trimmedTitle = String(title || "").trim();
    if (!trimmedTitle) {
      return res.status(400).json({ message: "Item title is required." });
    }

    const normalizedType = String(itemType || "physical").trim().toLowerCase();
    const allowedItemTypes = new Set(["physical", "digital"]);
    if (!allowedItemTypes.has(normalizedType)) {
      return res.status(400).json({ message: "Item type must be either physical or digital." });
    }

    let estimatedValue = null;
    if (
      estimatedValueRaw !== undefined &&
      estimatedValueRaw !== null &&
      String(estimatedValueRaw).trim() !== ""
    ) {
      estimatedValue = Number(estimatedValueRaw);
      if (Number.isNaN(estimatedValue) || estimatedValue < 0) {
        return res.status(400).json({ message: "Estimated value must be a valid non-negative number." });
      }
    }

    const created = await Item.create({
      title: trimmedTitle,
      category: String(category || "").trim(),
      description: String(description || "").trim(),
      imageUrl: String(imageUrl || "").trim(),
      type: normalizedType,
      estimatedValue,
      auctionId: auction._id
    });

    return res.status(201).json({ item: created });
  } catch (err) {
    return res.status(500).json({ message: "Failed to add item to auction." });
  }
});

// Get all items for one auction (admin-only)
// GET /api/admin/auctions/:id/items
router.get("/auctions/:id/items", async (req, res) => {
  try {
    const { id } = req.params;
    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const items = await Item.find({ auctionId: auction._id }).sort({ createdAt: -1 });
    return res.json({
      auction: mapAuctionResponse(auction, items.length),
      items
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch auction items." });
  }
});

// On-demand auction report (admin-only, non-persistent)
// GET /api/admin/auctions/:id/report
router.get("/auctions/:id/report", async (req, res) => {
  try {
    const { id } = req.params;
    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const items = await Item.find({ auctionId: auction._id }).sort({ createdAt: -1 });

    const bidderEmails = Array.from(
      new Set(
        items
          .flatMap((item) => [item.currentBidderEmail, item.winnerEmail])
          .filter(Boolean)
          .map((email) => String(email).trim().toLowerCase())
      )
    );

    const invitedEmails = Array.from(
      new Set(
        (Array.isArray(auction.invitedRepEmails) ? auction.invitedRepEmails : [])
          .filter(Boolean)
          .map(extractInvitedRepEmail)
          .filter(Boolean)
      )
    );

    const allEmails = Array.from(new Set([...bidderEmails, ...invitedEmails]));
    const users = allEmails.length
      ? await User.find({ email: { $in: allEmails } }).select("email firstName lastName kogbucks")
      : [];

    const usersByEmail = new Map();
    for (const user of users) {
      usersByEmail.set(String(user.email).trim().toLowerCase(), user);
    }

    const itemsWithNames = items.map((item) => {
      const asItem = item.toObject();
      const currentBidderEmail = asItem.currentBidderEmail
        ? String(asItem.currentBidderEmail).trim().toLowerCase()
        : null;
      const winnerEmail = asItem.winnerEmail ? String(asItem.winnerEmail).trim().toLowerCase() : null;

      const currentBidderUser = currentBidderEmail ? usersByEmail.get(currentBidderEmail) : null;
      const winnerUser = winnerEmail ? usersByEmail.get(winnerEmail) : null;

      const currentBidderName = currentBidderUser
        ? [currentBidderUser.firstName, currentBidderUser.lastName].filter(Boolean).join(" ").trim() || null
        : null;

      const winnerName = winnerUser
        ? [winnerUser.firstName, winnerUser.lastName].filter(Boolean).join(" ").trim() || null
        : null;

      return {
        ...asItem,
        currentBidderName,
        winnerName
      };
    });

    const totalItems = itemsWithNames.length;
    const soldItems = itemsWithNames.filter(
      (item) => item.winnerEmail && item.currentBid && item.currentBid > 0
    ).length;
    const totalRevenue = itemsWithNames
      .filter((item) => item.winnerEmail && item.currentBid && item.currentBid > 0)
      .reduce((sum, item) => sum + (item.currentBid || 0), 0);
    const highestBid = itemsWithNames.reduce((max, item) => Math.max(max, item.currentBid || 0), 0);

    const invitedSet = new Set(invitedEmails);
    const participantSet = new Set(bidderEmails);

    const reps = Array.from(new Set([...invitedSet, ...participantSet])).map((email) => {
      const user = usersByEmail.get(email);
      const name = user ? [user.firstName, user.lastName].filter(Boolean).join(" ").trim() : null;
      return {
        email,
        name,
        kogbucks: user?.kogbucks ?? 0,
        invited: invitedSet.has(email),
        participated: participantSet.has(email)
      };
    });

    reps.sort((a, b) => (b.kogbucks || 0) - (a.kogbucks || 0));

    return res.json({
      auction: mapAuctionResponse(auction, totalItems),
      metrics: {
        totalItems,
        soldItems,
        totalRevenue,
        highestBid
      },
      items: itemsWithNames,
      reps
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to build auction report." });
  }
});

// Update an item (admin-only, only for open auctions)
// PATCH /api/admin/items/:id
router.patch("/items/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const item = await Item.findById(id).populate("auctionId");
    
    if (!item) {
      return res.status(404).json({ message: "Item not found." });
    }

    // Check if item belongs to an auction
    if (!item.auctionId) {
      return res.status(400).json({ message: "Item is not associated with an auction." });
    }

    // Check if auction is closed
    const auction = item.auctionId;
    const status = getAuctionStatus(auction);
    if (status === "closed") {
      return res.status(403).json({ message: "Cannot edit items for closed auctions." });
    }

    // Update allowed fields
    const { title, category, description, imageUrl, estimatedValue: estimatedValueRaw, type: itemType } = req.body;
    
    if (title !== undefined) {
      const trimmedTitle = String(title || "").trim();
      if (!trimmedTitle) {
        return res.status(400).json({ message: "Title cannot be empty." });
      }
      item.title = trimmedTitle;
    }
    
    if (description !== undefined) {
      item.description = String(description || "").trim();
    }

    if (category !== undefined) {
      item.category = String(category || "").trim();
    }
    
    if (imageUrl !== undefined) {
      item.imageUrl = String(imageUrl || "").trim();
    }

    if (itemType !== undefined) {
      const normalizedType = String(itemType || "physical").trim().toLowerCase();
      const allowedItemTypes = new Set(["physical", "digital"]);
      if (!allowedItemTypes.has(normalizedType)) {
        return res.status(400).json({ message: "Item type must be either physical or digital." });
      }
      item.type = normalizedType;
    }

    if (estimatedValueRaw !== undefined) {
      if (estimatedValueRaw === null || String(estimatedValueRaw).trim() === "") {
        item.estimatedValue = null;
      } else {
        const estimatedValue = Number(estimatedValueRaw);
        if (Number.isNaN(estimatedValue) || estimatedValue < 0) {
          return res.status(400).json({ message: "Estimated value must be a non-negative number." });
        }
        item.estimatedValue = estimatedValue;
      }
    }

    await item.save();
    
    return res.json({ 
      item: item.toObject(),
      message: "Item updated successfully." 
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to update item." });
  }
});

module.exports = router;
