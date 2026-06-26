const express = require("express");
const Auction = require("../models/Auction");
const {
    getAuctionStatus,
    tryExtendAuction,
    MAX_EXTENSION_MS
} = require("../utils/auction");
const router = express.Router();

function buildTimerResponse(auction, now) {
    const startAt = auction.auctionStartTime ? new Date(auction.auctionStartTime) : null;
    const endAt = auction.auctionEndTime ? new Date(auction.auctionEndTime) : null;
    const origEndAt = auction.originalEndTime ? new Date(auction.originalEndTime) : null;

    if (!startAt || Number.isNaN(startAt.getTime())) {
        return { error: "Auction is missing auctionStartTime" };
    }

    // Hard cap = admin-set original end time + max extension (15 min)
    const hardEndAt = origEndAt && !Number.isNaN(origEndAt.getTime())
        ? new Date(origEndAt.getTime() + MAX_EXTENSION_MS)
        : null;

    if (!endAt || Number.isNaN(endAt.getTime())) {
        return {
            error: "Auction is missing auctionEndTime",
            startAt,
            hardEndAt
        };
    }

    const remainingMs = Math.max(0, endAt.getTime() - now.getTime());

    return {
        auctionId: String(auction._id),
        auctionStatus: getAuctionStatus(auction, now),
        serverNow: now,
        startAt,
        endAt,
        hardEndAt,
        remainingMs,
        remainingSeconds: Math.floor(remainingMs / 1000)
    };
}

router.get("/:auctionId/timer", async (req, res) => {
    try {
        const auctionId = String(req.params.auctionId || "").trim();
        if (!auctionId) {
            return res.status(400).json({ message: "auctionId is required" });
        }

        const auction = await Auction.findById(auctionId).select("auctionStartTime auctionEndTime originalEndTime");
        if (!auction) {
            return res.status(404).json({ message: "Auction not found" });
        }

        const now = new Date();
        const payload = buildTimerResponse(auction, now);

        if (payload.error) {
            return res.status(500).json({ message: payload.error });
        }

        return res.json(payload);
    } catch (err) {
        const msg = err?.message || "Server error";
        return res.status(500).json({ message: msg });
    }
});

// Extend timer on bid — called by frontend after a successful bid to get
// the updated timer state. The actual bid + kogbucks logic lives in
// /api/auctions/:auctionId/items/:itemId/bid (auctions.js).
router.post("/:auctionId/bid", async (req, res) => {
    try {
        const auctionId = String(req.params.auctionId || "").trim();
        if (!auctionId) {
            return res.status(400).json({ message: "auctionId is required" });
        }

        const auction = await tryExtendAuction(Auction, auctionId);
        if (!auction) {
            return res.status(404).json({ message: "Auction not found" });
        }

        const payload = buildTimerResponse(auction, new Date());
        if (payload.error) {
            return res.status(500).json({ message: payload.error });
        }

        return res.json({
            message: "Bid received; timer evaluated",
            ...payload
        });
    } catch (err) {
        const msg = err?.message || "Server error";
        return res.status(500).json({ message: msg });
    }
});

module.exports = router;

