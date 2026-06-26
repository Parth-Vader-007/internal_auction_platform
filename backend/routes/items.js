const express = require("express");
const router = express.Router();
const Item = require("../models/Items");
const { getAuctionStatus } = require("../utils/auction");

// GET /api/items -> all items from MongoDB
router.get("/", async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "all").toLowerCase();
    const auctionId = String(req.query.auctionId || "").trim();
    const allowed = new Set(["all", "scheduled", "live", "closed"]);
    if (!allowed.has(statusFilter)) {
      return res.status(400).json({ error: "Invalid status filter." });
    }

    const query = {};
    if (auctionId) {
      query.auctionId = auctionId;
    }

    const items = await Item.find(query).sort({ createdAt: -1 }).populate("auctionId");
    const mapped = items.map((itemDoc) => {
      const item = itemDoc.toObject();
      const auctionStatus = item.auctionId ? getAuctionStatus(item.auctionId) : getAuctionStatus(item);
      return {
        ...item,
        auctionStatus,
        auction: item.auctionId || null
      };
    });

    const filtered =
      statusFilter === "all"
        ? mapped
        : mapped.filter((item) => item.auctionStatus === statusFilter);

    res.json(filtered);
  } catch (e) {
    res.status(500).json({ error: "Failed to fetch items" });
  }
});

module.exports = router;
