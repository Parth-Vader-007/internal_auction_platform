const express = require("express");

const userAuth = require("../middleware/userAuth");
const router = express.Router();
const Item = require("../models/Items");
const Wishlist = require("../models/Wishlist");

function getReadableEmail(req) {
  const authEmail = String(req.auth?.email || "").trim().toLowerCase();
  const role = String(req.auth?.role || "").trim().toLowerCase();
  const requestedEmail = String(req.header("x-user-email") || "").trim().toLowerCase();

  if (role === "admin") {
    return requestedEmail && requestedEmail !== authEmail ? requestedEmail : "";
  }

  return authEmail || requestedEmail;
}

function getWritableEmail(req) {
  const authEmail = String(req.auth?.email || "").trim().toLowerCase();
  const role = String(req.auth?.role || "").trim().toLowerCase();
  const requestedEmail = String(req.header("x-user-email") || "").trim().toLowerCase();

  if (role !== "user") {
    return "";
  }

  return authEmail || requestedEmail;
}

router.use(userAuth);

async function getOrCreateWishlist(email) {
  let wishlist = await Wishlist.findOne({ email });
  if (!wishlist) {
    wishlist = await Wishlist.create({ email, items: [], entries: [] });
  }
  return wishlist;
}

async function buildWishlistResponse(email, wishlist) {
  const legacyItemIds = Array.isArray(wishlist.items)
    ? wishlist.items
        .map((item) => String(item || "").trim())
        .filter(Boolean)
    : [];

  const legacyItems = legacyItemIds.length
    ? await Item.find({ _id: { $in: legacyItemIds } }).lean()
    : [];

  const legacyEntries = legacyItems.map((item) => ({
    _id: String(item._id),
    title: item.title || "",
    description: item.description || "",
    imageUrl: item.imageUrl || "",
    notes: "",
    desiredPrice: typeof item.currentBid === "number" && item.currentBid > 0
      ? item.currentBid
      : typeof item.price === "number"
        ? item.price
        : null,
    createdAt: item.createdAt || null,
    updatedAt: item.updatedAt || null
  }));

  const entryDocs = (wishlist.entries || [])
    .map((entry) => ({
      _id: String(entry._id),
      title: entry.title || "",
      description: entry.description || "",
      imageUrl: entry.imageUrl || "",
      notes: entry.notes || "",
      desiredPrice: typeof entry.desiredPrice === "number" ? entry.desiredPrice : null,
      createdAt: entry.createdAt || null,
      updatedAt: entry.updatedAt || null
    }));

  const mergedEntries = [...entryDocs, ...legacyEntries].filter(
    (entry) =>
      entry._id &&
      (entry.title || entry.description || entry.imageUrl || entry.notes || entry.desiredPrice !== null)
  );

  return {
    email,
    entries: mergedEntries
  };
}

router.get("/", async (req, res) => {
  try {
    const email = getReadableEmail(req);
    if (!email) {
      return res.status(400).json({ error: "A user email is required." });
    }
    const wishlist = await getOrCreateWishlist(email);

    res.json(await buildWishlistResponse(email, wishlist));
  } catch (e) {
    res.status(500).json({ error: "Failed to load wishlist" });
  }
});

router.post("/entries", async (req, res) => {
  try {
    const email = getWritableEmail(req);
    if (!email) {
      return res.status(403).json({ error: "Only users can create wishlist items." });
    }
    const title = String(req.body?.title || "").trim();

    if (!title) {
      return res.status(400).json({ error: "Title is required." });
    }

    const description = String(req.body?.description || "").trim();
    const imageUrl = String(req.body?.imageUrl || "").trim();
    const notes = String(req.body?.notes || "").trim();
    const desiredPriceRaw = req.body?.desiredPrice;
    const desiredPrice =
      desiredPriceRaw === "" || desiredPriceRaw === null || desiredPriceRaw === undefined
        ? null
        : Number(desiredPriceRaw);

    if (desiredPrice !== null && Number.isNaN(desiredPrice)) {
      return res.status(400).json({ error: "Desired price must be a number." });
    }

    const wishlist = await getOrCreateWishlist(email);
    wishlist.entries.push({
      title,
      description,
      imageUrl,
      notes,
      desiredPrice
    });
    await wishlist.save();

    const response = await buildWishlistResponse(email, wishlist);
    res.status(201).json({
      message: "Wishlist item created.",
      entry: response.entries[response.entries.length - 1],
      ...response
    });
  } catch (e) {
    res.status(500).json({ error: "Failed to create wishlist item" });
  }
});

router.delete("/entries/:entryId", async (req, res) => {
  try {
    const email = getWritableEmail(req);
    if (!email) {
      return res.status(403).json({ error: "Only users can delete wishlist items." });
    }
    const { entryId } = req.params;
    const wishlist = await getOrCreateWishlist(email);

    const entry = wishlist.entries.id(entryId);
    if (!entry) {
      return res.status(404).json({ error: "Wishlist item not found." });
    }

    entry.deleteOne();
    await wishlist.save();

    res.json({
      message: "Wishlist item removed.",
      ...(await buildWishlistResponse(email, wishlist))
    });
  } catch (e) {
    res.status(500).json({ error: "Failed to remove wishlist item" });
  }
});

module.exports = router;
