const Wishlist = require("../models/Wishlist");

const normalizeEmail = (email) => String(email || "").trim().toLowerCase();

const createEmptyWishlist = (email) =>
  Wishlist.updateOne(
    { email: normalizeEmail(email) },
    { $setOnInsert: { email: normalizeEmail(email), items: [], entries: [] } },
    { upsert: true }
  );

const deleteWishlistByEmail = (email) =>
  Wishlist.deleteOne({ email: normalizeEmail(email) });

const syncWishlistsWithUsers = async () => {
  const Admin = require("../models/Admin");
  const User = require("../models/User");
  const [users, admins] = await Promise.all([
    User.find({}).select("email").lean(),
    Admin.find({}).select("email").lean()
  ]);

  const userEmails = users.map((user) => normalizeEmail(user.email)).filter(Boolean);
  const adminEmails = admins.map((admin) => normalizeEmail(admin.email)).filter(Boolean);

  if (adminEmails.length) {
    await Wishlist.deleteMany({ email: { $in: adminEmails } });
  }

  if (userEmails.length) {
    await Promise.all(userEmails.map((email) => createEmptyWishlist(email)));
  }
};

module.exports = {
  createEmptyWishlist,
  deleteWishlistByEmail,
  syncWishlistsWithUsers
};
