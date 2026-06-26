const express = require('express');

const Admin = require("../models/Admin");
const User = require('../models/User');
const EmailOtp = require("../models/EmailOtp");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const router = express.Router();

const OTP_TTL_MINUTES = Number(process.env.OTP_TTL_MINUTES || 10);
const OTP_SALT_ROUNDS = Number(process.env.OTP_SALT_ROUNDS || 12);

function normalizeEmail(email) {
	return String(email || "").trim().toLowerCase();
}

function generateOtp() {
	return String(Math.floor(100000 + 900000*Math.random()));
}

function getTransporter() {
	const {
		SMTP_SERVICE,
		SMTP_USER,
		SMTP_PASS
	} = process.env;

	if (SMTP_SERVICE) {
		if (!SMTP_USER || !SMTP_PASS) {
			throw new Error("SMTP_USER/SMTP_PASS are required when SMTP_SERVICE is set");
		}
		return nodemailer.createTransport({
			service: SMTP_SERVICE,
			auth: { user: SMTP_USER, pass: SMTP_PASS }
		});
	}

	return nodemailer.createTransport({
		service: SMTP_SERVICE,
		auth: { user: SMTP_USER, pass: SMTP_PASS }
	});
}

function signToken(payload) {
	if (!process.env.JWT_SECRET) {
		throw new Error("JWT_SECRET is not configured");
	}
	return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function isTruthyEnv(value) {
	return ["1", "true", "yes", "on"].includes(String(value || "").trim().toLowerCase());
}

function isDevOtpPreviewEnabled() {
	if (process.env.NODE_ENV === "production") {
		return false;
	}

	return isTruthyEnv(process.env.OTP_PREVIEW_ENABLED);
}

// api to request an OTP for a given email and purpose (default: login)
router.post("/request", async (req, res) => {
	try {
		const email = normalizeEmail(req.body?.email);
		const purpose = String(req.body?.purpose || "login").trim() || "login";

		if (!email) {
			return res.status(400).json({ message: "Email is required." });
		}

		const [adminExists, userExists] = await Promise.all([
			Admin.exists({ email }),
			User.exists({ email })
		]);
		if (!adminExists && !userExists) {
			return res.status(404).json({ message: "User does not exist in the database." });
		}

		const otp = generateOtp();
		const otpHash = await bcrypt.hash(otp, OTP_SALT_ROUNDS);
		const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

		await EmailOtp.create({
			email,
			otpHash,
			purpose,
			expiresAt
		});

		const transporter = getTransporter();
		const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
		const appName = "Kognitive Auction";
		const subject = `${appName} verification code`;
		const text = `Your ${appName} verification code is: ${otp}\n\nIt expires in ${OTP_TTL_MINUTES} minutes.`;
		const html = `
			<div style="font-family: Arial, sans-serif; line-height: 1.5;">
				<h2 style="margin: 0 0 12px;">${appName} verification code</h2>
				<p style="margin: 0 0 12px;">Use this code to verify your email:</p>
				<p style="margin: 0 0 12px; font-size: 24px; font-weight: 700; letter-spacing: 4px;">${otp}</p>
				<p style="margin: 0; color: #555;">This code expires in ${OTP_TTL_MINUTES} minutes.</p>
			</div>
		`;

		await transporter.sendMail({
			from,
			to: email,
			subject,
			text,
			html
		});

		if (isDevOtpPreviewEnabled()) {
			return res.json({ message: "OTP sent.", devOtp: otp });
		}

		return res.json({ message: "OTP sent." });
	} catch (err) {
		const msg = err?.message || "Failed to send OTP.";
		return res.status(500).json({ message: msg });
	}
});

router.post("/verify", async (req, res) => {
	try {
		const email = normalizeEmail(req.body?.email);
		const otp = String(req.body?.otp || "").trim();
		const purpose = String(req.body?.purpose || "login").trim() || "login";

		if (!email || !otp) {
			return res.status(400).json({ message: "Email and otp are required." });
		}

		const record = await EmailOtp.findOne({
			email,
			purpose,
			consumedAt: null,
			expiresAt: { $gt: new Date() }
		}).sort({ createdAt: -1 });

		if (!record) {
			return res.status(400).json({ message: "OTP is invalid or expired." });
		}

		if (record.attempts >= record.maxAttempts) {
			await EmailOtp.deleteOne({ _id: record._id });
			return res.status(429).json({ message: "Too many attempts. Request a new OTP." });
		}

		const ok = await bcrypt.compare(otp, record.otpHash);
		if (!ok) {
			record.attempts += 1;
			await record.save();
			return res.status(400).json({ message: "OTP is invalid or expired." });
		}

		record.consumedAt = new Date();
		await record.save();

		// If this email belongs to an admin, issue an admin JWT.
		const admin = await Admin.findOne({ email });
		if (admin) {
			const token = signToken({ id: admin._id, email: admin.email, role: "admin" });
			return res.json({
				verified: true,
				token,
				role: "admin",
				admin: { id: admin._id, email: admin.email, name: admin.name }
			});
		}

		// If this email belongs to a user, issue a normal user JWT.
		const user = await User.findOne({ email });
		if (user) {
			const token = signToken({ id: user._id, email: user.email, role: "user" });
			return res.json({
				verified: true,
				token,
				role: "user",
				user: { id: user._id, email: user.email, firstName: user.firstName, lastName: user.lastName }
			});
		}

		return res.status(404).json({ message: "User does not exist in the database." });
	} catch (err) {
		const msg = err?.message || "Failed to verify OTP.";
		return res.status(500).json({ message: msg });
	}
});



module.exports = router;
