const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Notification = require('../Notification/Notification');

// GET /api/notifications?userId=xxx
// ดึง notification ทั้งหมดของ user (ยังไม่อ่านขึ้นก่อน)
router.get('/api/notifications', async (req, res) => {
  try {
    const { userId, limit = 50 } = req.query;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Valid userId is required' });
    }

    const notifications = await Notification.find({ recipient: userId })
      .sort({ isRead: 1, createdAt: -1 })
      .limit(Number(limit))
      .lean();

    const unreadCount = notifications.filter(n => !n.isRead).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/notifications/:id/read
// ทำเครื่องหมายว่าอ่านแล้วทีละรายการ
router.put('/api/notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid notification id' });
    }
    const updated = await Notification.findByIdAndUpdate(id, { isRead: true }, { new: true });
    if (!updated) return res.status(404).json({ message: 'Notification not found' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/notifications/read-all?userId=xxx
// ทำเครื่องหมายว่าอ่านทั้งหมดแล้ว
router.put('/api/notifications/read-all', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Valid userId is required' });
    }
    await Notification.updateMany({ recipient: userId, isRead: false }, { isRead: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;