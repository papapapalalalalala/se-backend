const mongoose = require('mongoose');

const EvaluationSchema = new mongoose.Schema({
  // อ้างอิงถึงญาติที่เป็นคนประเมิน
  relative: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    required: true 
  },
  // อ้างอิงถึงผู้สูงอายุที่ถูกดูแล
  elderly: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Elderly', 
    required: true 
  },
  // คะแนน 1-5
  rating: { 
    type: Number, 
    required: true, 
    min: 1, 
    max: 5 
  },
  // ความคิดเห็นเพิ่มเติม
  comment: { 
    type: String, 
    default: "" 
  },
  // วันที่บันทึก
  date: { 
    type: Date, 
    default: Date.now 
  }
}, { timestamps: true });

module.exports = mongoose.model('Evaluation', EvaluationSchema);