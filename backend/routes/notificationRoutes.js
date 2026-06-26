const express = require("express");
const Notification = require("../models/Notification");
const User = require("../models/User");
const userAuth = require("../middleware/userAuth");

const router = express.Router();
router.use(userAuth);

const NOTIFICATION_TYPES = ["OUTBID", "WINNER", "INVITE", "GIFT_CARD_WINNER", "AUCTION_ANNOUNCEMENT"];

function parseIntSafe(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function toPreferenceFlags(preferences = []) {
  const preferenceSet = new Set(Array.isArray(preferences) ? preferences : []);
  return {
    outbidNotificationsEnabled: preferenceSet.has("OUTBID"),
    winnerNotificationsEnabled: preferenceSet.has("WINNER"),
    inviteNotificationsEnabled: preferenceSet.has("INVITE"),
    giftCardWinnerNotificationsEnabled: preferenceSet.has("GIFT_CARD_WINNER"),
    announcementNotificationsEnabled: preferenceSet.has("AUCTION_ANNOUNCEMENT") || preferenceSet.has("INVITE"),
  };
}

// GET /api/notifications/me?unreadOnly=true|false&limit=20&skip=0
router.get("/me", async (req, res) => {
  try {
    const authEmail = normalizeEmail(req.auth?.email);
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const unreadOnly = String(req.query.unreadOnly || "false").toLowerCase() === "true";
    const limit = Math.min(parseIntSafe(req.query.limit, 20), 100);
    const skip = parseIntSafe(req.query.skip, 0);

    const filter = { userEmail: authEmail };
    if (unreadOnly) {
      filter.read = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userEmail: authEmail, read: false }),
    ]);

    return res.json({
      notifications,
      total,
      unreadCount,
      limit,
      skip,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch notifications." });
  }
});

// GET /api/notifications/settings
router.get("/settings", async (req, res) => {
  try {
    const authEmail = normalizeEmail(req.auth?.email);
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const user = await User.findOne({ email: authEmail }).select("emailNotificationsEnabled notificationPreferences");

    const flags = toPreferenceFlags(user?.notificationPreferences);

    return res.json({
      emailNotificationsEnabled: !!user?.emailNotificationsEnabled,
      ...flags,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to fetch notification settings." });
  }
});

// PATCH /api/notifications/settings
router.patch("/settings", async (req, res) => {
  try {
    const authEmail = normalizeEmail(req.auth?.email);
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const existingUser = await User.findOne({ email: authEmail }).select("emailNotificationsEnabled notificationPreferences");
    if (!existingUser) {
      return res.status(404).json({ message: "User not found." });
    }

    const emailNotificationsEnabled = req.body?.emailNotificationsEnabled;
    if (emailNotificationsEnabled !== undefined && typeof emailNotificationsEnabled !== "boolean") {
      return res.status(400).json({ message: "emailNotificationsEnabled must be a boolean." });
    }

    const preferenceToggles = {
      OUTBID: req.body?.outbidNotificationsEnabled,
      WINNER: req.body?.winnerNotificationsEnabled,
      INVITE: req.body?.inviteNotificationsEnabled,
      GIFT_CARD_WINNER: req.body?.giftCardWinnerNotificationsEnabled,
      AUCTION_ANNOUNCEMENT: req.body?.announcementNotificationsEnabled,
    };

    for (const [key, value] of Object.entries(preferenceToggles)) {
      if (value !== undefined && typeof value !== "boolean") {
        return res.status(400).json({ message: `${key} preference must be a boolean.` });
      }
    }

    const nextPreferenceSet = new Set(Array.isArray(existingUser.notificationPreferences) ? existingUser.notificationPreferences : NOTIFICATION_TYPES);

    for (const [type, enabled] of Object.entries(preferenceToggles)) {
      if (enabled === undefined) {
        continue;
      }
      if (enabled) {
        nextPreferenceSet.add(type);
      } else {
        nextPreferenceSet.delete(type);
      }
    }

    const updatePayload = {
      notificationPreferences: NOTIFICATION_TYPES.filter((type) => nextPreferenceSet.has(type)),
    };
    if (typeof emailNotificationsEnabled === "boolean") {
      updatePayload.emailNotificationsEnabled = emailNotificationsEnabled;
    }

    const updatedUser = await User.findOneAndUpdate(
      { email: authEmail },
      { $set: updatePayload },
      { new: true }
    ).select("emailNotificationsEnabled notificationPreferences");

    const flags = toPreferenceFlags(updatedUser.notificationPreferences);

    return res.json({
      message: "Notification settings updated.",
      emailNotificationsEnabled: !!updatedUser.emailNotificationsEnabled,
      ...flags,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to update notification settings." });
  }
});

// PATCH /api/notifications/read-all
router.patch("/read-all", async (req, res) => {
  try {
    const authEmail = normalizeEmail(req.auth?.email);
    if (!authEmail) {
      return res.status(400).json({ message: "Authenticated user email is required." });
    }

    const result = await Notification.updateMany(
      { userEmail: authEmail, read: false },
      { $set: { read: true } }
    );

    return res.json({
      message: "All notifications marked as read.",
      marked: result.modifiedCount || 0,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to update notifications." });
  }
});

// PATCH /api/notifications/:id/read
router.patch("/:id/read", async (req, res) => {
  try {
    const authEmail = normalizeEmail(req.auth?.email);

    const updated = await Notification.findOneAndUpdate(
      { _id: req.params.id, userEmail: authEmail },
      { $set: { read: true } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Notification not found." });
    }

    return res.json({
      message: "Notification marked as read.",
      notification: updated,
    });
  } catch (err) {
    return res.status(500).json({ message: "Failed to update notification." });
  }
});

module.exports = router;
