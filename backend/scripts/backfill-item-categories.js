require("dotenv").config();
const mongoose = require("mongoose");
const { connectDB } = require("../db");
const Item = require("../models/Items");

async function backfillItemCategories() {
  await connectDB();

  const result = await Item.updateMany(
    {
      $or: [
        { category: { $exists: false } },
        { category: null }
      ]
    },
    {
      $set: { category: "" }
    }
  );

  console.log(`Matched ${result.matchedCount} items; updated ${result.modifiedCount} items.`);
}

backfillItemCategories()
  .catch((err) => {
    console.error("Failed to backfill item categories:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
