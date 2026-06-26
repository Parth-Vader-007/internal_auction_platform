const mongoose = require("mongoose");
const dns = require("dns");

const maybeFixDnsResolvers = () => {
  const currentResolvers = dns.getServers();
  const isLocalOnlyResolver =
    currentResolvers.length === 1 &&
    (currentResolvers[0] === "127.0.0.1" || currentResolvers[0] === "::1");

  if (!isLocalOnlyResolver) {
    return;
  }

  const fallbackResolvers = (process.env.DNS_SERVERS || "8.8.8.8,1.1.1.1")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (fallbackResolvers.length === 0) {
    return;
  }

  dns.setServers(fallbackResolvers);
  console.warn(
    `Using fallback DNS resolvers for MongoDB SRV lookup: ${fallbackResolvers.join(", ")}`
  );
};

const connectDB = async () => {
  try {
    maybeFixDnsResolvers();
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (err) {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  }
};

module.exports = {
  connectDB
};
