const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./db");
const kogbucksRoutes = require("./routes/kogbucks");
const adminRoutes = require("./routes/admin");
const Admin = require("./models/Admin");
const User = require("./models/User");
const Item = require("./models/Items");
const Transaction = require("./models/Transaction");
const itemsRoute = require("./routes/items");
const auctionsRoute = require("./routes/auctions");
const wishlistRoute = require("./routes/wishlist");
const auctionTimerRoute = require("./routes/auctionTimer");
const otpRoutes = require("./routes/authenticationProcess");
const userInfoRoute = require("./routes/userInfoRoute");
const { syncWishlistsWithUsers } = require("./utils/wishlistSync");
const notificationRoutes = require("./routes/notificationRoutes");

const app = express();

const seedAdmin = async () => {
  const { ADMIN_EMAIL, ADMIN_NAME } = process.env;
  if (!ADMIN_EMAIL) {
    return;
  }

  const existing = await Admin.findOne({ email: ADMIN_EMAIL.toLowerCase() });
  if (existing) {
    return;
  }

  await Admin.create({
    name: ADMIN_NAME || "Admin",
    email: ADMIN_EMAIL
  });

  console.log("Default admin created");
};

const seedUser = async () => {
  const { DEFAULT_USER_EMAIL, DEFAULT_USER_FIRST_NAME, DEFAULT_USER_LAST_NAME } = process.env;
  if (!DEFAULT_USER_EMAIL) {
    return;
  }

  const existing = await User.findOne({ email: DEFAULT_USER_EMAIL.toLowerCase() });
  if (existing) {
    return;
  }

  const seed = {
    email: DEFAULT_USER_EMAIL
  };
  if (DEFAULT_USER_FIRST_NAME) seed.firstName = DEFAULT_USER_FIRST_NAME;
  if (DEFAULT_USER_LAST_NAME) seed.lastName = DEFAULT_USER_LAST_NAME;
  await User.create(seed);

  console.log("Default user created");
};

const cleanupDeprecatedFields = async () => {
  await Item.updateMany({}, { $unset: { price: "" } });
  await Transaction.updateMany({}, { $unset: { amount: "" } });
};

app.use(
  cors({
    origin: true,
    credentials: true
  })
);
app.use(express.json());

app.use("/api/kogbucks", kogbucksRoutes);
app.use("/api", userInfoRoute);
app.use("/api/items", itemsRoute);
app.use("/api/auctions", auctionsRoute);
app.use("/api/wishlist", wishlistRoute);
app.use("/api/auth/otp", otpRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/auction", auctionTimerRoute);
app.use("/api/notifications", notificationRoutes);

app.get("/api", (req, res) => {
  res.json({ message: "API running" });
});

const startServer = async () => {
  const PORT = process.env.PORT || 8080;

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Container healthy and listening on port ${PORT}`);

    connectDB()
      .then(async () => {
        console.log("✅ MongoDB Connected");
        await cleanupDeprecatedFields();
        await seedAdmin();
        await seedUser();
        await syncWishlistsWithUsers();
      })
      .catch((err) => {
        console.error("DB connection failed during background start:", err);
      });
  });
};

startServer();
