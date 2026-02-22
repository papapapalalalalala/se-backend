const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  // ผู้รับ notification (ญาติ)
  recipient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // ผู้สูงอายุที่เกี่ยวข้อง
  elderly: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Elderly',
    required: true
  },

  // ประเภท notification
  type: {
    type: String,
    enum: ['medication', 'activity', 'meal'],
    required: true
  },

  // หัวข้อที่แสดงในการ์ด
  title: {
    type: String,
    required: true
  },

  // รายละเอียด
  message: {
    type: String,
    required: true
  },

  // อ้างอิงไปยังเอกสารต้นทาง (เพื่อ navigate ไปหน้า report)
  refId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  refModel: {
    type: String,
    enum: ['Medication', 'Activity', 'Meal', null],
    default: null
  },

  // วันที่ของ notification (ใช้ navigate ไปหน้า report ถูกวัน)
  date: {
    type: Date,
    default: Date.now
  },

  isRead: {
    type: Boolean,
    default: false
  }
}, { timestamps: true });

// Index สำหรับดึงข้อมูลเร็ว
notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);