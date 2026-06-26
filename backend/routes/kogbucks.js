const express = require("express");

const router = express.Router();
const adminAuth = require("../middleware/adminAuth");
const User = require("../models/User");
const Transaction = require("../models/Transaction");

router.use(adminAuth);

router.get("/:email", async (req, res) => {
  try {
    const { email } = req.params;
    
    const user = await User.findOne({ email: email.toLowerCase() });
    
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    
    res.json({ email: user.email, kogbucks: user.kogbucks, hold: !!user.hold });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/credit", async (req, res) => {
  try {
    const { email, amount, description = "" } = req.body;
    const numericAmount = Number(amount);
    
    if (!email || !Number.isFinite(numericAmount)) {
      return res.status(400).json({ message: "email and amount are required" });
    }
    
    if (numericAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const normalizedEmail = email.toLowerCase();

    const user = await User.findOneAndUpdate(
      { email: normalizedEmail, hold: { $ne: true } },
      { $inc: { kogbucks: numericAmount } },
      { new: true }
    );
    
    if (!user) {
      const existingUser = await User.findOne({ email: normalizedEmail });

      if (!existingUser) {
        return res.status(404).json({ message: "User not found" });
      }

      if (existingUser.hold) {
        return res
          .status(423)
          .json({ message: "Kogbucks account is on hold" });
      }

      return res
        .status(500)
        .json({ message: "Unable to update kogbucks balance" });
    }
    
    const transaction = new Transaction({
      email: email.toLowerCase(),
      type: "credit",
      amount: numericAmount,
      description,
      balanceAfter: user.kogbucks,
    });
    await transaction.save();
    
    res.json({
      message: "Credit successful",
      newBalance: user.kogbucks,
      transaction,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.post("/debit", async (req, res) => {
  try {
    const { email, amount, description = "" } = req.body;
    const numericAmount = Number(amount);
    
    if (!email || !Number.isFinite(numericAmount)) {
      return res.status(400).json({ message: "email and amount are required" });
    }
    
    if (numericAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const normalizedEmail = email.toLowerCase();

    const user = await User.findOneAndUpdate(
      { email: normalizedEmail, kogbucks: { $gte: numericAmount }, hold: { $ne: true } },
      { $inc: { kogbucks: -numericAmount } },
      { new: true }
    );
    
    if (!user) {
      const userExists = await User.findOne({ email: normalizedEmail });
      if (!userExists) {
        return res.status(404).json({ message: "User not found" });
      }
      if (userExists.hold) {
        return res
          .status(423)
          .json({ message: "Kogbucks account is on hold" });
      }
      return res.status(400).json({ 
        message: "Insufficient kogbucks balance",
        currentBalance: userExists.kogbucks,
        requested: numericAmount,
      });
    }
    
    const transaction = new Transaction({
      email: email.toLowerCase(),
      type: "debit",
      amount: numericAmount,
      description,
      balanceAfter: user.kogbucks,
    });
    await transaction.save();
    
    res.json({
      message: "Debit successful",
      newBalance: user.kogbucks,
      transaction,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

router.get("/:email/transactions", async (req, res) => {
  try {
    const { email } = req.params;
    const { limit = 50, skip = 0 } = req.query;
    
    const transactions = await Transaction.find({ email: email.toLowerCase() })
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip));
    
    const total = await Transaction.countDocuments({ email: email.toLowerCase() });
    
    res.json({
      transactions,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip),
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", error: err.message });
  }
});

module.exports = router;
