const mongoose = require("mongoose");
const Auction = require("../models/Auction");
const Notification = require("../models/Notification");
const User = require("../models/User");
const nodemailer = require("nodemailer");

const EMAIL_NOTIFICATION_TYPES = new Set([
  "OUTBID",
  "WINNER",
  "INVITE",
  "GIFT_CARD_WINNER",
  "AUCTION_ANNOUNCEMENT",
]);

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function hasNotificationPreference(preferences, type) {
  const preferenceSet = new Set(Array.isArray(preferences) ? preferences : []);
  if (preferenceSet.has(type)) {
    return true;
  }

  // Backward compatibility:
  // older users may not have AUCTION_ANNOUNCEMENT saved, but INVITE existed.
  if (type === "AUCTION_ANNOUNCEMENT") {
    return preferenceSet.has("INVITE");
  }

  return false;
}

function toObjectIdOrNull(value) {
  if (!value) {
    return null;
  }

  const candidate = value?._id ? value._id : value;
  if (!mongoose.Types.ObjectId.isValid(candidate)) {
    return null;
  }

  return candidate;
}

async function getAuctionNameById(auctionId) {
  try {
    if (auctionId && typeof auctionId === "object" && auctionId.title) {
      return String(auctionId.title).trim();
    }

    const normalizedAuctionId = toObjectIdOrNull(auctionId);
    if (!normalizedAuctionId) {
      return "";
    }

    const auction = await Auction.findById(normalizedAuctionId).select("title").lean();
    return String(auction?.title || "").trim();
  } catch {
    return "";
  }
}

function getTransporter() {
  const {
    SMTP_SERVICE,
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASS,
  } = process.env;

  if (!SMTP_USER || !SMTP_PASS) {
    return null;
  }

  if (SMTP_SERVICE) {
    return nodemailer.createTransport({
      service: SMTP_SERVICE,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }

  if (SMTP_HOST) {
    return nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT || 587),
      secure: String(SMTP_SECURE || "false").trim().toLowerCase() === "true",
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }

  return null;
}

async function maybeSendNotificationEmail(notificationDoc) {
  if (!notificationDoc || !EMAIL_NOTIFICATION_TYPES.has(notificationDoc.type)) {
    return;
  }

  const userEmail = normalizeEmail(notificationDoc.userEmail);
  if (!userEmail) {
    return;
  }


  const user = await User.findOne({ email: userEmail }).select("emailNotificationsEnabled notificationPreferences");
  if (!user?.emailNotificationsEnabled) {
    return;
  }
  // Check if user wants this type of notification
  if (!hasNotificationPreference(user.notificationPreferences, notificationDoc.type)) {
    return;
  }

  const transporter = getTransporter();
  if (!transporter) {
    return;
  }

  const appName = process.env.EMAIL_APP_NAME || "Kognitive Auction";
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  const subject = `${appName}: ${notificationDoc.title}`;
  const text = `${notificationDoc.message}\n\nManage this preference in your account notification settings.`;
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5;">
      <h2 style="margin: 0 0 12px;">${notificationDoc.title}</h2>
      <p style="margin: 0 0 12px;">${notificationDoc.message}</p>
      <p style="margin: 0; color: #555;">Manage this preference in your account notification settings.</p>
    </div>
  `;

  await transporter.sendMail({
    from,
    to: userEmail,
    subject,
    text,
    html,
  });
}

async function createNotification(input) {
  try {
    const userEmail = normalizeEmail(input.userEmail);
    if (!userEmail) {
      return null;
    }

    // Check user notification preferences for in-app notifications
    const user = await User.findOne({ email: userEmail }).select("notificationPreferences");
    if (!user || !hasNotificationPreference(user.notificationPreferences, input.type)) {
      return null;
    }

    const auctionId = toObjectIdOrNull(input.auctionId);
    const itemId = toObjectIdOrNull(input.itemId);

    const created = await Notification.create({
      userEmail,
      type: input.type,
      title: input.title,
      message: input.message,
      auctionId,
      itemId,
      meta: input.meta || {},
    });

    void maybeSendNotificationEmail(created).catch((err) => {
      console.error("Failed to send notification email", {
        message: err.message,
        userEmail,
        type: input.type,
      });
    });

    return created;
  } catch (err) {
    console.error("Failed to create notification", {
      message: err.message,
      userEmail: normalizeEmail(input?.userEmail),
      type: input?.type,
      title: input?.title,
    });
    return null;
  }
}

async function notifyOutbid({ userEmail, item, auctionId, newBidAmount, newBidderEmail }) {
  const itemTitle = item?.title || "an item";
  const resolvedAuctionId = auctionId || item?.auctionId || null;
  const auctionName = await getAuctionNameById(resolvedAuctionId);
  const auctionSuffix = auctionName ? ` in auction "${auctionName}"` : "";

  return createNotification({
    userEmail,
    type: "OUTBID",
    title: "You were outbid",
    message: `You were outbid on "${itemTitle}"${auctionSuffix}. New highest bid: ${newBidAmount} KB.`,
    auctionId: resolvedAuctionId,
    itemId: item?._id || null,
    meta: {
      newBidAmount,
      newBidderEmail: normalizeEmail(newBidderEmail),
    },
  });
}

async function notifyWinner({ userEmail, item, auctionId, amount }) {
  const itemTitle = item?.title || "an item";
  const resolvedAuctionId = auctionId || item?.auctionId || null;
  const auctionName = await getAuctionNameById(resolvedAuctionId);
  const auctionSuffix = auctionName ? ` in auction "${auctionName}"` : "";

  return createNotification({
    userEmail,
    type: "WINNER",
    title: "You won an auction item",
    message: `Congratulations! You won "${itemTitle}" for ${amount} KB${auctionSuffix}.`,
    auctionId: resolvedAuctionId,
    itemId: item?._id || null,
    meta: { amount },
  });
}

async function notifyInvite({ userEmail, auctionId }) {
  const auctionName = await getAuctionNameById(auctionId);
  const auctionSuffix = auctionName ? ` "${auctionName}"` : "";
  
  return createNotification({
    userEmail,
    type: "INVITE",
    title: "You're invited to an auction",
    message: `You have been invited to participate in an auction${auctionSuffix}. Check it out!`,
    auctionId,
  });
}

async function notifyGiftCardWinner({ userEmail, auctionId }) {
  const auctionName = await getAuctionNameById(auctionId);
  const auctionSuffix = auctionName ? ` "${auctionName}"` : "";

  return createNotification({
    userEmail,
    type: "GIFT_CARD_WINNER",
    title: "Gift card winner",
    message: `Congratulations! You won a $25 gift card for auction${auctionSuffix}.`,
    auctionId,
  });
}

async function notifyAuctionAnnouncement({ userEmail, auctionId, announcement }) {
  const message = String(announcement || "").trim();
  if (!message) {
    return null;
  }

  const auctionName = await getAuctionNameById(auctionId);
  const auctionSuffix = auctionName ? ` "${auctionName}"` : "";

  return createNotification({
    userEmail,
    type: "AUCTION_ANNOUNCEMENT",
    title: `Auction announcement${auctionSuffix}`,
    message,
    auctionId,
  });
}

module.exports = {
  createNotification,
  notifyOutbid,
  notifyWinner,
  notifyInvite,
  notifyGiftCardWinner,
  notifyAuctionAnnouncement,
};
