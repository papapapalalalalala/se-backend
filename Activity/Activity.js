const mongoose = require('mongoose');

const activitySchema = new mongoose.Schema({
  elderly: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Elderly',
    required: true
  },
  topic: {
    type: String,
    required: true
  },
  description: {
    type: String
  },
  startTime: {
    type: String,
    required: true
  },
  endTime: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['Upcoming', 'In Progress', 'Completed', 'Cancelled'],
    default: 'Upcoming'
  },
  // ★ เพิ่ม: แคลอรี่ที่เผาผลาญจากกิจกรรมนี้
  caloriesBurned: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

module.exports = mongoose.model('Activity', activitySchema);