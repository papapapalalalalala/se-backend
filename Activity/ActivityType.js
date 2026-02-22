const mongoose = require('mongoose');

const ActivityTypeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  caloriesPerMinute: {
    type: Number,
    required: true
  },
  category: {
    type: String,
    enum: ['light', 'moderate', 'heavy'],
    default: 'light'
  },
  description: {
    type: String,
    default: ''
  }
}, { timestamps: true });

module.exports = mongoose.models.ActivityType || mongoose.model('ActivityType', ActivityTypeSchema);