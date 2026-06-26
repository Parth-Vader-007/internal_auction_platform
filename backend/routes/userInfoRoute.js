const express = require('express');

const User = require('../models/User');
const userAuth = require('../middleware/userAuth');
const router = express.Router();

// Get User Info by email (for refreshing UI state)
router.get('/user-info/:email', userAuth, async (req, res) => {
    try {
        const requestedEmail = String(req.params.email || '').trim().toLowerCase();
        if (!requestedEmail) {
            return res.status(400).json({ message: 'Email is required' });
        }

        const role = req.auth?.role;
        const authEmail = String(req.auth?.email || '').toLowerCase();
        const canRead = role === 'admin' || (role === 'user' && authEmail === requestedEmail);
        if (!canRead) {
            return res.status(403).json({ message: 'Forbidden' });
        }

        const user = await User.findOne({ email: requestedEmail }).select(
            'email firstName lastName dateOfBirth kogbucks hold'
        );
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        return res.json({ user });
    } catch (error) {
        console.error('Error in GET /user-info/:email:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Create or Update User Info
router.post('/user-info', userAuth, async (req, res) => {
    const { email, firstName, lastName, dateOfBirth, kogbucks } = req.body;
    try {
        const normalizedEmail = String(email || '').trim().toLowerCase();
        if (!normalizedEmail) {
            return res.status(400).json({ message: 'Email is required' });
        }

        const role = req.auth?.role;
        const authEmail = String(req.auth?.email || '').toLowerCase();
        const canWrite = role === 'admin' || (role === 'user' && authEmail === normalizedEmail);
        if (!canWrite) {
            return res.status(403).json({ message: 'Forbidden' });
        }

        const existingUser = await User.findOne({ email: normalizedEmail });
        if (!existingUser) {
            return res.status(404).json({ message: 'User record not found' });
        }

        const setUpdate = {};

        if (typeof firstName !== 'undefined') setUpdate.firstName = firstName;
        if (typeof lastName !== 'undefined') setUpdate.lastName = lastName;
        if (typeof dateOfBirth !== 'undefined') setUpdate.dateOfBirth = dateOfBirth;
        if (role === 'admin' && typeof kogbucks !== 'undefined') {
            if (existingUser.hold) {
                return res.status(423).json({ message: 'Kogbucks account is on hold' });
            }
            setUpdate.kogbucks = kogbucks;
        }

        const update = {};
        if (Object.keys(setUpdate).length) update.$set = setUpdate;

        if (!Object.keys(update).length) {
            return res.status(400).json({ message: 'No fields provided to update' });
        }

        // If kogbucks is being changed, atomically enforce the hold check in
        // the query filter so a concurrent bid can't slip in between.
        const isKogbucksUpdate = setUpdate.kogbucks !== undefined;
        const query = { email: normalizedEmail };
        if (isKogbucksUpdate) {
            query.hold = { $ne: true };
        }

        const updatedUser = await User.findOneAndUpdate(
            query,
            update,
            { new: true, runValidators: true }
        ).select('email firstName lastName dateOfBirth kogbucks hold');

        if (!updatedUser) {
            // User exists (checked above) but query didn't match — hold was set
            if (isKogbucksUpdate) {
                return res.status(423).json({ message: 'Kogbucks account is on hold' });
            }
            return res.status(500).json({ message: 'Failed to update user info' });
        }

        return res.status(200).json({
            message: 'User info updated',
            user: updatedUser
        });
    } catch (error) {
        console.error('Error in /user-info:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

// Update Notification Preferences
// PATCH /api/user/notification-preferences
router.patch('/notification-preferences', userAuth, async (req, res) => {
    try {
        const authEmail = String(req.auth?.email || '').trim().toLowerCase();
        if (!authEmail) {
            return res.status(400).json({ message: 'Authenticated user email is required.' });
        }

        const { notificationPreferences } = req.body;
        const allowedTypes = ["OUTBID", "WINNER", "INVITE", "GIFT_CARD_WINNER", "AUCTION_ANNOUNCEMENT"];
        if (!Array.isArray(notificationPreferences) ||
            notificationPreferences.some(type => !allowedTypes.includes(type))) {
            return res.status(400).json({ message: 'Invalid notification preferences.' });
        }

        const updatedUser = await User.findOneAndUpdate(
            { email: authEmail },
            { $set: { notificationPreferences } },
            { new: true, runValidators: true }
        ).select('email notificationPreferences');

        if (!updatedUser) {
            return res.status(404).json({ message: 'User not found.' });
        }

        return res.status(200).json({
            message: 'Notification preferences updated.',
            notificationPreferences: updatedUser.notificationPreferences
        });
    } catch (error) {
        console.error('Error in PATCH /notification-preferences:', error);
        return res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
