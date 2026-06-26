const express = require("express");
const router = express.Router();
const Auction = require("../models/Auction");
const Item = require("../models/Items");
const { getAuctionStatus, tryExtendAuction } = require("../utils/auction");
const { finalizeAuctionItems } = require("../utils/finalizeAuction");
const { runPrizeDrawForAuction } = require("../utils/prizeDraw");
const { notifyOutbid, notifyWinner } = require("../utils/auctionNotification");
const userAuth = require("../middleware/userAuth");
const adminAuth = require("../middleware/adminAuth");
const User = require("../models/User");
const Admin = require("../models/Admin");
const Transaction = require("../models/Transaction");
const AuctionChatMessage = require("../models/AuctionChatMessage");
const AuctionDirectMessage = require("../models/AuctionDirectMessage");

const DEFAULT_CHAT_LIMIT = 50;
const MAX_CHAT_LIMIT = 100;
const MAX_CHAT_MESSAGE_LENGTH = 500;
const DEFAULT_DIRECT_CHAT_LIMIT = 75;
const MAX_DIRECT_CHAT_LIMIT = 150;
const INITIAL_BID_WINDOW_MS = 30 * 60 * 1000;

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const parseDateOrNull = (value) => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const extractInvitedRepEmail = (entry) => {
  if (typeof entry === "string") {
    return normalizeEmail(entry);
  }
  if (entry && typeof entry === "object") {
    return normalizeEmail(entry.email);
  }
  return "";
};

const normalizeInvitedRepEntries = (entries) => {
  const byEmail = new Map();
  const list = Array.isArray(entries) ? entries : [];

  for (const entry of list) {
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

const isRepInvitedToAuction = (auction, email) => {
  const authEmail = String(email || "").trim().toLowerCase();
  if (!authEmail) {
    return false;
  }
  const invited = normalizeInvitedRepEntries(auction?.invitedRepEmails);
  return invited.some((entry) => entry.email === authEmail);
};

function ensureAuctionIsLiveOrRespond(res, auction) {
  if (!auction) {
    res.status(404).json({ message: "Auction not found." });
    return false;
  }

  if (getAuctionStatus(auction) !== "live") {
    res.status(400).json({ message: "Chat is only available while the auction is live." });
    return false;
  }

  return true;
}

function buildDisplayNameFromUser(user) {
  if (!user) {
    return "";
  }
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
}

async function findActorByEmail(email) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return null;
  }

  const user = await User.findOne({ email: normalizedEmail }).select("email firstName lastName").lean();
  if (user) {
    return {
      email: normalizedEmail,
      name: buildDisplayNameFromUser(user) || normalizedEmail,
      role: "user",
    };
  }

  const admin = await Admin.findOne({ email: normalizedEmail }).select("email name").lean();
  if (admin) {
    return {
      email: normalizedEmail,
      name: String(admin.name || "").trim() || normalizedEmail,
      role: "admin",
    };
  }

  return null;
}

async function getActorMapByEmail(emails) {
  const normalizedEmails = Array.from(new Set((emails || []).map(normalizeEmail).filter(Boolean)));
  if (!normalizedEmails.length) {
    return new Map();
  }

  const [users, admins] = await Promise.all([
    User.find({ email: { $in: normalizedEmails } }).select("email firstName lastName").lean(),
    Admin.find({ email: { $in: normalizedEmails } }).select("email name").lean(),
  ]);

  const map = new Map();

  for (const user of users) {
    const email = normalizeEmail(user.email);
    map.set(email, {
      email,
      name: buildDisplayNameFromUser(user) || email,
      role: "user",
    });
  }

  for (const admin of admins) {
    const email = normalizeEmail(admin.email);
    map.set(email, {
      email,
      name: String(admin.name || "").trim() || email,
      role: "admin",
    });
  }

  return map;
}

// GET /api/auctions?status=all|scheduled|live|closed
router.get("/", userAuth, async (req, res) => {
  try {
    const authEmail = String(req.auth?.email || "").trim().toLowerCase();
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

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

    const invitedAuctions = auctions.filter((auction) => isRepInvitedToAuction(auction, authEmail));

    const mapped = invitedAuctions.map((auction) => {
      const asObject = auction.toObject();
      const invitedReps = normalizeInvitedRepEntries(asObject.invitedRepEmails);
      return {
        ...asObject,
        invitedRepEmails: invitedReps.map((entry) => entry.email),
        invitedRepBidStatus: invitedReps,
        auctionStatus: getAuctionStatus(asObject),
        itemCount: countMap.get(String(auction._id)) || 0
      };
    });

    const filtered =
      statusFilter === "all"
        ? mapped
        : mapped.filter((auction) => auction.auctionStatus === statusFilter);

    return res.json({ auctions: filtered });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch auctions." });
  }
});

// GET /api/auctions/:id -> auction details + items
router.get("/:id", userAuth, async (req, res) => {
  try {
    const authEmail = String(req.auth?.email || "").trim().toLowerCase();
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const { id } = req.params;
    const sortBy = String(req.query.sort || "default").toLowerCase();
    const auction = await Auction.findById(id);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }
    if (!isRepInvitedToAuction(auction, authEmail)) {
      return res.status(403).json({ message: "You are not invited to this auction." });
    }

    const asObject = auction.toObject();
    const invitedReps = normalizeInvitedRepEntries(asObject.invitedRepEmails);
    const status = getAuctionStatus(asObject);

    // Auto-finalize on first read after auction closes (timer expiry)
    if (status === "closed") {
      const hasUnfinalized = await Item.exists({
        auctionId: auction._id,
        currentBidderEmail: { $ne: null },
        winnerEmail: null
      });
      if (hasUnfinalized) {
        await finalizeAuctionItems(auction._id);
      }

      // Ensure prize draw is run once the auction is closed and items are finalized.
      await runPrizeDrawForAuction(auction._id);
    }

    let items = await Item.find({ auctionId: auction._id });

    // Apply sorting based on sortBy parameter
    switch (sortBy) {
      case "name-asc":
        items.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
        break;
      case "name-desc":
        items.sort((a, b) => (b.title || "").localeCompare(a.title || ""));
        break;
      case "price-low": {
        const av = (item) => (item.estimatedValue ?? item.price ?? 0);
        items.sort((a, b) => av(a) - av(b));
        break;
      }
      case "price-high": {
        const av = (item) => (item.estimatedValue ?? item.price ?? 0);
        items.sort((a, b) => av(b) - av(a));
        break;
      }
      case "bid-low":
        items.sort((a, b) => (a.currentBid || 0) - (b.currentBid || 0));
        break;
      case "bid-high":
        items.sort((a, b) => (b.currentBid || 0) - (a.currentBid || 0));
        break;
      case "default":
      default:
        items.sort((a, b) => b.createdAt?.getTime() - a.createdAt?.getTime());
        break;
    }

    const bidderEmails = Array.from(
      new Set(
        items.flatMap((item) => [item.currentBidderEmail, item.winnerEmail])
          .filter(Boolean)
          .map((email) => String(email).toLowerCase())
      )
    );

    const usersByEmail = new Map();
    if (bidderEmails.length) {
      const users = await User.find({ email: { $in: bidderEmails } })
        .select("email firstName lastName");

      for (const user of users) {
        const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
        usersByEmail.set(String(user.email).toLowerCase(), fullName || null);
      }
    }

    const itemsWithBidderNames = items.map((item) => {
      const asItem = item.toObject();
      const currentBidderEmail = asItem.currentBidderEmail
        ? String(asItem.currentBidderEmail).toLowerCase()
        : null;
      const winnerEmail = asItem.winnerEmail ? String(asItem.winnerEmail).toLowerCase() : null;

      return {
        ...asItem,
        currentBidderName: currentBidderEmail ? usersByEmail.get(currentBidderEmail) || null : null,
        winnerName: winnerEmail ? usersByEmail.get(winnerEmail) || null : null,
      };
    });

    return res.json({
      auction: {
        ...asObject,
        invitedRepEmails: invitedReps.map((entry) => entry.email),
        invitedRepBidStatus: invitedReps,
        auctionStatus: status,
        itemCount: items.length
      },
      items: itemsWithBidderNames
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch auction." });
  }
});

// GET /api/auctions/:auctionId/chat?limit=50 -> recent chat history for one auction
router.get("/:auctionId/chat", userAuth, async (req, res) => {
  try {
    const { auctionId } = req.params;
    const parsedLimit = Number.parseInt(String(req.query.limit || DEFAULT_CHAT_LIMIT), 10);
    const limit = Number.isNaN(parsedLimit)
      ? DEFAULT_CHAT_LIMIT
      : Math.min(Math.max(parsedLimit, 1), MAX_CHAT_LIMIT);

    const auction = await Auction.findById(auctionId).lean();
    if (!ensureAuctionIsLiveOrRespond(res, auction)) {
      return;
    }

    const entries = await AuctionChatMessage.find({ auctionId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      messages: entries.reverse().map((entry) => ({
        _id: entry._id,
        auctionId: entry.auctionId,
        senderEmail: entry.senderEmail,
        senderName: entry.senderName,
        message: entry.message,
        createdAt: entry.createdAt,
      })),
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch auction chat." });
  }
});

// POST /api/auctions/:auctionId/chat -> store one message for this auction
router.post("/:auctionId/chat", userAuth, async (req, res) => {
  try {
    const { auctionId } = req.params;
    const authEmail = normalizeEmail(req.auth?.email);
    const rawMessage = String(req.body?.message || "").trim();
    const normalizedMessage = rawMessage.replace(/\s+/g, " ");

    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    if (!normalizedMessage) {
      return res.status(400).json({ message: "Message is required." });
    }

    if (normalizedMessage.length > MAX_CHAT_MESSAGE_LENGTH) {
      return res.status(400).json({
        message: `Message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`,
      });
    }

    const auction = await Auction.findById(auctionId).lean();
    if (!ensureAuctionIsLiveOrRespond(res, auction)) {
      return;
    }

    const sender = await User.findOne({ email: authEmail }).select("email firstName lastName");
    const senderName = sender
      ? [sender.firstName, sender.lastName].filter(Boolean).join(" ").trim() || sender.email
      : authEmail;

    const created = await AuctionChatMessage.create({
      auctionId,
      senderEmail: authEmail,
      senderName,
      message: normalizedMessage,
    });

    return res.status(201).json({
      status: "Message sent.",
      chatMessage: {
        _id: created._id,
        auctionId: created.auctionId,
        senderEmail: created.senderEmail,
        senderName: created.senderName,
        message: created.message,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to send message." });
  }
});

// GET /api/auctions/:auctionId/direct-chat/contacts -> list private conversation peers
router.get("/:auctionId/direct-chat/contacts", userAuth, async (req, res) => {
  try {
    const { auctionId } = req.params;
    const authEmail = normalizeEmail(req.auth?.email);

    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const auction = await Auction.findById(auctionId).lean();
    if (!ensureAuctionIsLiveOrRespond(res, auction)) {
      return;
    }

    const callerAdminRecord = await Admin.findOne({ email: authEmail }).select("_id").lean();
    const callerIsAdmin = !!callerAdminRecord;

    const [items, admins, directEntries] = await Promise.all([
      callerIsAdmin
        ? Item.find({ auctionId }).select("currentBidderEmail winnerEmail").lean()
        : Promise.resolve([]),
      Admin.find().select("email name").lean(),
      AuctionDirectMessage.find({
        auctionId,
        $or: [{ senderEmail: authEmail }, { recipientEmail: authEmail }],
      })
        .sort({ createdAt: -1 })
        .limit(400)
        .lean(),
    ]);

    const candidateSet = new Set();

    // Admins can direct-message any auction participant or invited user; regular users can only contact admins
    if (callerIsAdmin) {
      // Include all users invited to the auction so admins can initiate chats with anyone
      for (const entry of (auction.invitedRepEmails || [])) {
        const normalizedEmail = extractInvitedRepEmail(entry);
        if (normalizedEmail) {
          candidateSet.add(normalizedEmail);
        }
      }

      // Also include anyone who has bid on or won items
      for (const item of items) {
        const currentBidderEmail = normalizeEmail(item.currentBidderEmail);
        const winnerEmail = normalizeEmail(item.winnerEmail);
        if (currentBidderEmail) {
          candidateSet.add(currentBidderEmail);
        }
        if (winnerEmail) {
          candidateSet.add(winnerEmail);
        }
      }
    }

    for (const admin of admins) {
      const adminEmail = normalizeEmail(admin.email);
      if (adminEmail) {
        candidateSet.add(adminEmail);
      }
    }

    const threadByPeer = new Map();
    for (const entry of directEntries) {
      const senderEmail = normalizeEmail(entry.senderEmail);
      const recipientEmail = normalizeEmail(entry.recipientEmail);
      const peerEmail = senderEmail === authEmail ? recipientEmail : senderEmail;
      if (!peerEmail || peerEmail === authEmail || threadByPeer.has(peerEmail)) {
        continue;
      }

      threadByPeer.set(peerEmail, {
        lastMessage: entry.message,
        lastMessageAt: entry.createdAt,
      });
      candidateSet.add(peerEmail);
    }

    candidateSet.delete(authEmail);

    const candidateEmails = Array.from(candidateSet);
    const actorMap = await getActorMapByEmail(candidateEmails);

    const contacts = candidateEmails
      .map((email) => {
        const actor = actorMap.get(email);
        const thread = threadByPeer.get(email);

        if (!actor) {
          return null;
        }

        return {
          email,
          name: actor.name,
          role: actor.role,
          hasHistory: !!thread,
          lastMessage: thread?.lastMessage || "",
          lastMessageAt: thread?.lastMessageAt || null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        if (aTime !== bTime) {
          return bTime - aTime;
        }
        return a.name.localeCompare(b.name);
      });

    return res.json({ contacts });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch direct chat contacts." });
  }
});

// GET /api/auctions/:auctionId/direct-chat/:peerEmail?limit=75 -> one private thread
router.get("/:auctionId/direct-chat/:peerEmail", userAuth, async (req, res) => {
  try {
    const { auctionId, peerEmail } = req.params;
    const authEmail = normalizeEmail(req.auth?.email);
    const normalizedPeerEmail = normalizeEmail(peerEmail);
    const parsedLimit = Number.parseInt(String(req.query.limit || DEFAULT_DIRECT_CHAT_LIMIT), 10);
    const limit = Number.isNaN(parsedLimit)
      ? DEFAULT_DIRECT_CHAT_LIMIT
      : Math.min(Math.max(parsedLimit, 1), MAX_DIRECT_CHAT_LIMIT);

    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    if (!normalizedPeerEmail) {
      return res.status(400).json({ message: "Peer email is required." });
    }

    if (normalizedPeerEmail === authEmail) {
      return res.status(400).json({ message: "Select another user to start a direct chat." });
    }

    const [auction, peerActor] = await Promise.all([
      Auction.findById(auctionId).lean(),
      findActorByEmail(normalizedPeerEmail),
    ]);

    if (!ensureAuctionIsLiveOrRespond(res, auction)) {
      return;
    }

    if (!peerActor) {
      return res.status(404).json({ message: "Recipient not found." });
    }

    const isCallerAdmin = !!(await Admin.findOne({ email: authEmail }).select("_id").lean());
    if (!isCallerAdmin && peerActor.role !== "admin") {
      return res.status(403).json({ message: "You can only view private chat threads with admins." });
    }

    const entries = await AuctionDirectMessage.find({
      auctionId,
      $or: [
        { senderEmail: authEmail, recipientEmail: normalizedPeerEmail },
        { senderEmail: normalizedPeerEmail, recipientEmail: authEmail },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.json({
      messages: entries.reverse().map((entry) => ({
        _id: entry._id,
        auctionId: entry.auctionId,
        senderEmail: entry.senderEmail,
        senderName: entry.senderName,
        recipientEmail: entry.recipientEmail,
        recipientName: entry.recipientName,
        message: entry.message,
        createdAt: entry.createdAt,
      })),
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch direct chat messages." });
  }
});

// POST /api/auctions/:auctionId/direct-chat/:peerEmail -> send one private message
router.post("/:auctionId/direct-chat/:peerEmail", userAuth, async (req, res) => {
  try {
    const { auctionId, peerEmail } = req.params;
    const authEmail = normalizeEmail(req.auth?.email);
    const normalizedPeerEmail = normalizeEmail(peerEmail);
    const rawMessage = String(req.body?.message || "").trim();
    const normalizedMessage = rawMessage.replace(/\s+/g, " ");

    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    if (!normalizedPeerEmail) {
      return res.status(400).json({ message: "Recipient email is required." });
    }

    if (normalizedPeerEmail === authEmail) {
      return res.status(400).json({ message: "You cannot send a direct message to yourself." });
    }

    if (!normalizedMessage) {
      return res.status(400).json({ message: "Message is required." });
    }

    if (normalizedMessage.length > MAX_CHAT_MESSAGE_LENGTH) {
      return res.status(400).json({
        message: `Message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer.`,
      });
    }

    const [auction, senderActor, recipientActor] = await Promise.all([
      Auction.findById(auctionId).lean(),
      findActorByEmail(authEmail),
      findActorByEmail(normalizedPeerEmail),
    ]);

    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    if (getAuctionStatus(auction) !== "live") {
      return res.status(400).json({ message: "Chat is only available while the auction is live." });
    }

    if (!senderActor) {
      return res.status(404).json({ message: "Sender not found." });
    }

    if (!recipientActor) {
      return res.status(404).json({ message: "Recipient not found." });
    }

    if (senderActor.role === "user" && recipientActor.role !== "admin") {
      return res.status(403).json({ message: "You can only send direct messages to admins." });
    }

    const created = await AuctionDirectMessage.create({
      auctionId,
      senderEmail: senderActor.email,
      senderName: senderActor.name,
      recipientEmail: recipientActor.email,
      recipientName: recipientActor.name,
      message: normalizedMessage,
    });

    return res.status(201).json({
      status: "Message sent.",
      chatMessage: {
        _id: created._id,
        auctionId: created.auctionId,
        senderEmail: created.senderEmail,
        senderName: created.senderName,
        recipientEmail: created.recipientEmail,
        recipientName: created.recipientName,
        message: created.message,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to send direct message." });
  }
});

// POST /api/auctions/:auctionId/items/:itemId/bid -> place a bid using user's full kogbucks balance
router.post("/:auctionId/items/:itemId/bid", userAuth, async (req, res) => {
  try {
    const { auctionId, itemId } = req.params;
    const authEmail = normalizeEmail(req.auth?.email);

    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const user = await User.findOne({ email: authEmail });
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (user.hold) {
      return res
        .status(423)
        .json({ message: "Your kogbucks are currently on hold and cannot be used to bid." });
    }

    if (user.kogbucks <= 0) {
      return res
        .status(400)
        .json({ message: "You must have a positive kogbucks balance to place a bid." });
    }

    const auction = await Auction.findById(auctionId);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }
    if (!isRepInvitedToAuction(auction, authEmail)) {
      return res.status(403).json({ message: "You are not invited to this auction." });
    }

    const item = await Item.findOne({ _id: itemId, auctionId }).populate("auctionId");
    if (!item) {
      return res.status(404).json({ message: "Item not found for this auction." });
    }

    // Use the auction's timing if present; fallback to item fields if not
    const timingSource = item.auctionId || item;
    const status = getAuctionStatus(timingSource);
    if (status !== "live") {
      return res
        .status(400)
        .json({ message: "Bidding is only allowed while the auction is live." });
    }

    const auctionStart = new Date(auction.auctionStartTime);
    if (Number.isNaN(auctionStart.getTime())) {
      return res.status(400).json({ message: "Auction start time is invalid." });
    }

    const now = new Date();
    const initialBidWindowEndsAt = new Date(auctionStart.getTime() + INITIAL_BID_WINDOW_MS);
    const isWithinInitialBidWindow = now < initialBidWindowEndsAt;
    const invitedRepEntries = normalizeInvitedRepEntries(auction.invitedRepEmails);
    const invitedRepEntry = invitedRepEntries.find((entry) => entry.email === authEmail);
    const hasPlacedInitialBid = Boolean(invitedRepEntry?.bidInInitialWindow);

    if (!isWithinInitialBidWindow && invitedRepEntries.length > 0 && !hasPlacedInitialBid) {
      return res.status(403).json({
        message:
          "You did not place an initial bid in the first 30 minutes, so you cannot bid in the second half.",
        initialBidWindowEndsAt,
      });
    }

    const currentBid = item.currentBid || 0;
    const userBidAmount = user.kogbucks;

    if (userBidAmount <= currentBid) {
      return res.status(400).json({
        message: "Your kogbucks balance must be higher than the current bid to place a bid.",
        currentBid,
        yourBalance: userBidAmount,
      });
    }

    // Atomically set hold on this user — if another concurrent bid already
    // flipped hold to true the update will match nothing and we abort.
    const holdResult = await User.findOneAndUpdate(
      { email: authEmail, hold: false },
      { $set: { hold: true } },
      { new: true }
    );

    if (!holdResult) {
      return res
        .status(423)
        .json({ message: "Your kogbucks are currently on hold and cannot be used to bid." });
    }

    // Re-check auction status right before the critical write.
    // This closes the race window where the auction could end between
    // the initial status check and the item save.
    const freshAuction = await Auction.findById(auctionId);
    if (!freshAuction || getAuctionStatus(freshAuction) !== "live") {
      // Roll back the hold we just set
      await User.updateOne(
        { email: authEmail, hold: true },
        { $set: { hold: false } }
      );
      return res
        .status(400)
        .json({ message: "Bidding is only allowed while the auction is live." });
    }

    // Atomically update the item only if this bid still beats the current bid.
    // This prevents a lower/late concurrent request from overwriting a newer winner.
    const previousItemState = await Item.findOneAndUpdate(
      {
        _id: itemId,
        auctionId,
        $or: [
          { currentBid: { $lt: userBidAmount } },
          { currentBid: null },
          { currentBid: { $exists: false } },
        ],
      },
      {
        $set: {
          currentBid: userBidAmount,
          currentBidderEmail: authEmail,
        },
      },
      { new: false, returnDocument: "before" }
    );

    if (!previousItemState) {
      // Another bid won the race. Release this user's hold immediately.
      await User.updateOne(
        { email: authEmail, hold: true },
        { $set: { hold: false } }
      );

      const latestItem = await Item.findOne({ _id: itemId, auctionId });
      return res.status(409).json({
        message: "Another bid was placed first. Please try again.",
        currentBid: latestItem?.currentBid || 0,
        currentBidderEmail: latestItem?.currentBidderEmail || null,
        yourBalance: userBidAmount,
      });
    }

    // Release previous bidder's hold and notify them if they were outbid.
    // Prefer the pre-update doc from findOneAndUpdate, with a fallback to the
    // pre-read item snapshot in case a driver/runtime difference omits fields.
    const previousBidderFromUpdate = normalizeEmail(previousItemState?.currentBidderEmail);
    const previousBidderFromSnapshot = normalizeEmail(item.currentBidderEmail);

    let outbidEmail = "";
    if (previousBidderFromUpdate && previousBidderFromUpdate !== authEmail) {
      outbidEmail = previousBidderFromUpdate;
    } else if (previousBidderFromSnapshot && previousBidderFromSnapshot !== authEmail) {
      outbidEmail = previousBidderFromSnapshot;
    }
    console.log("OutbidEmail= " + outbidEmail + " previousBidderFromUpdate= " + previousBidderFromUpdate + " previousBidderFromSnapshot= " + previousBidderFromSnapshot);
    if (outbidEmail) {
      console.log("enter")
      await User.updateOne(
        { email: outbidEmail },
        { $set: { hold: false } }
      );

      const created = await notifyOutbid({
        userEmail: outbidEmail,
        item: previousItemState || item,
        auctionId,
        newBidAmount: userBidAmount,
        newBidderEmail: authEmail,
      });
      console.log("notifyOutbid created= " + Boolean(created));

      if (!created) {
        console.warn("Outbid notification was not created", {
          auctionId,
          itemId,
          outbidEmail,
          newBidderEmail: authEmail,
          newBidAmount: userBidAmount,
        });
      }
    }

    if (isWithinInitialBidWindow && !hasPlacedInitialBid) {
      const updateResult = await Auction.updateOne(
        {
          _id: auctionId,
          invitedRepEmails: {
            $elemMatch: { email: authEmail, bidInInitialWindow: false },
          },
        },
        {
          $set: {
            "invitedRepEmails.$.bidInInitialWindow": true,
            "invitedRepEmails.$.firstBidAt": now,
          },
        }
      );

      if (!updateResult?.matchedCount) {
        // Fallback for legacy docs that may still contain string-only invited reps.
        const updatedInviteEntries = invitedRepEntries.map((entry) =>
          entry.email === authEmail
            ? { ...entry, bidInInitialWindow: true, firstBidAt: now }
            : entry
        );
        auction.invitedRepEmails = updatedInviteEntries;
        await auction.save();
      }
    }

    // Extend auction end time if bid is in the last 10 minutes (up to hard cap)
    const updatedAuction = await tryExtendAuction(Auction, auctionId);

    return res.json({
      message: "Bid placed successfully.",
      itemId,
      currentBid: userBidAmount,
      currentBidderEmail: authEmail,
      auctionEndTime: updatedAuction?.auctionEndTime || null,
    });
  } catch (err) {
    console.error("Failed to place bid", err);
    return res.status(500).json({ message: "Failed to place bid." });
  }
});

// POST /api/auctions/:auctionId/close-all -> finalize ALL items in the auction
router.post("/:auctionId/close-all", adminAuth, async (req, res) => {
  try {
    const { auctionId } = req.params;

    const auction = await Auction.findById(auctionId);
    if (!auction) {
      return res.status(404).json({ message: "Auction not found." });
    }

    const status = getAuctionStatus(auction);
    if (status !== "closed") {
      return res
        .status(400)
        .json({ message: "Auction has not ended yet. Cannot finalize items." });
    }

    const results = await finalizeAuctionItems(auctionId);

    // Run prize draw for non-winning invited reps (idempotent).
    await runPrizeDrawForAuction(auctionId);

    const updatedAuction = await Auction.findById(auctionId);

    return res.json({
      message: "Auction items finalized.",
      auctionId,
      prizeDraw: updatedAuction?.prizeDraw || null,
      ...results,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to finalize auction items." });
  }
});

// POST /api/auctions/:auctionId/items/:itemId/close -> finalize bidding for a single item
router.post("/:auctionId/items/:itemId/close", adminAuth, async (req, res) => {
  try {
    const { auctionId, itemId } = req.params;

    const item = await Item.findOne({ _id: itemId, auctionId }).populate("auctionId");
    if (!item) {
      return res.status(404).json({ message: "Item not found for this auction." });
    }

    // Use the auction's timing if present; fallback to item fields if not
    const timingSource = item.auctionId || item;
    const status = getAuctionStatus(timingSource);
    if (status !== "closed") {
      return res.status(400).json({ message: "Auction for this item has not ended yet." });
    }

    // Idempotency: if this item was already closed/charged, don't charge again
    if (item.winnerEmail) {
      return res.json({
        message: "This item has already been finalized.",
        itemId: item._id,
        winnerEmail: item.winnerEmail,
      });
    }

    if (!item.currentBidderEmail || !item.currentBid || item.currentBid <= 0) {
      // No winner, just make sure no one is held for this item
      return res.json({
        message: "Auction ended with no winning bid for this item.",
        itemId: item._id,
      });
    }

    const winnerEmail = item.currentBidderEmail.toLowerCase();
    const amount = item.currentBid;

    // Charge the winner's kogbucks and release hold
    const winner = await User.findOneAndUpdate(
      { email: winnerEmail, hold: true, kogbucks: { $gte: amount } },
      { $inc: { kogbucks: -amount }, $set: { hold: false } },
      { new: true }
    );

    if (!winner) {
      // Best-effort: release any hold even if balance check failed
      await User.updateOne(
        { email: winnerEmail },
        { $set: { hold: false } }
      );

      return res.status(409).json({
        message: "Unable to finalize winner charge; winner does not have sufficient kogbucks.",
      });
    }

    // Record the winning bidder on the item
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
      auctionId,
      amount,
    });

    return res.json({
      message: "Auction closed and winner charged successfully.",
      itemId: item._id,
      winnerEmail,
      amountCharged: amount,
      winnerBalanceAfter: winner.kogbucks,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to close auction item." });
  }
});

module.exports = router;
