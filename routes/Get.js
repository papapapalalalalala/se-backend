const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Models
const User = require('../Model/User');
const Elderly = require('../Model/Elderly');
const Relative = require('../Model/Relative');
const Nurse = require('../Model/Nurse');
const Medication = require('../MED/Medication');
const Activity = require('../Activity/Activity');
const Meal = require('../Meal/Meal');
const Ingredient = require('../Ingredient/Ingredient');
const ActivityType = require('../Activity/ActivityType');

// ★ TDEE Calculator (อยู่ใน backend/tdee/)
const { calculateDailyTDEE, calculateCaloriesConsumed, calculateCalorieBalance } = require('../tdee/tdeeCalculator');

// ==================== Nurse ====================
router.get('/api/elderlies/assigned/:nurseId', async (req, res) => {
  try {
    const { nurseId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(nurseId)) {
      return res.status(400).json({ message: 'รูปแบบ ID พยาบาลไม่ถูกต้อง' });
    }
    const assignedList = await Elderly.find({
      assignedNurse: new mongoose.Types.ObjectId(nurseId),
    }).populate('userId', 'name profileImage');
    res.json(assignedList);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==================== Relative ====================
router.get('/api/relative/home-summary/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let elderly = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      elderly = await Elderly.findById(id).populate('userId', 'name profileImage');
    }
    if (!elderly) {
      const relative = await Relative.findOne({ userId: id })
        .populate({ path: 'elderlyId', populate: { path: 'userId', select: 'name profileImage' } });
      elderly = relative?.elderlyId || null;
    }
    if (!elderly) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลผู้สูงอายุที่เกี่ยวข้อง' });
    }

    res.json({
      profile: {
        name: elderly.userId ? elderly.userId.name : 'ไม่ทราบชื่อ',
        age: elderly.age || 0,
        profileImage: elderly.userId?.profileImage || null,
      },
      calories: elderly.newTDEE || elderly.baseTDEE || 0,
      temp: 36.5,
      meds: elderly.medications || [],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/relative/activities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let elderlyId = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      const elder = await Elderly.findById(id).select('_id');
      if (elder) elderlyId = elder._id;
    }
    if (!elderlyId) {
      const relative = await Relative.findOne({ userId: id }).select('elderlyId');
      elderlyId = relative?.elderlyId || null;
    }
    if (!elderlyId) {
      return res.status(404).json({ message: 'ไม่พบผู้สูงอายุที่เกี่ยวข้อง' });
    }

    const items = await Activity.find({ elderly: elderlyId }).sort({ date: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/medication', async (req, res) => {
  try {
    const { elderlyId } = req.query;
    if (!elderlyId || !mongoose.Types.ObjectId.isValid(elderlyId)) {
      return res.status(400).json({ message: 'Invalid or missing elderlyId' });
    }
    const meds = await Medication.find({ elderly: elderlyId }).sort({ date: -1 });
    res.json(meds);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== Daily Report (★ TDEE + Meal + Med) ====================
router.get('/api/daily-report/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { date } = req.query;

    let elderlyId = null;

    const relative = await Relative.findOne({ userId }).select('elderlyId');
    if (relative && relative.elderlyId) {
      elderlyId = relative.elderlyId;
    } else {
      const elder = await Elderly.findOne({ userId }).select('_id');
      if (elder) elderlyId = elder._id;
    }

    if (!elderlyId) {
      return res.json({
        summary: { total: 0, completed: 0, inProgress: 0, scheduled: 0 },
        medSummary: { total: 0, taken: 0 },
        mealSummary: { breakfast: false, lunch: false, dinner: false, mealsCompleted: 0, totalCalories: 0 },
        tdeeSummary: { baseTDEE: 0, totalBurned: 0, dailyTDEE: 0, consumed: 0, remaining: 0, isOver: false, percentage: 0 },
        tasks: [],
        meals: []
      });
    }

    // ★ ดึง baseTDEE จาก Elderly
    const elderlyData = await Elderly.findById(elderlyId).select('baseTDEE');
    const baseTDEE = elderlyData?.baseTDEE || 0;

    const targetDate = date ? new Date(date) : new Date();
    const startOfDay = new Date(targetDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    // ★ ดึงทุกอย่างพร้อมกัน
    const [activities, meds, meals] = await Promise.all([
      Activity.find({ elderly: elderlyId, date: { $gte: startOfDay, $lte: endOfDay } }),
      Medication.find({ elderly: elderlyId, date: { $gte: startOfDay, $lte: endOfDay } }),
      Meal.find({ elderly: elderlyId, date: { $gte: startOfDay, $lte: endOfDay } }),
    ]);

    const allTasks = [...activities, ...meds];
    const toLower = (s) => (typeof s === 'string' ? s.toLowerCase() : '');

    // 1. Summary กิจกรรม+ยา
    const summaryResult = {
      total: allTasks.length,
      completed: allTasks.filter((t) => ['completed', 'taken'].includes(toLower(t.status))).length,
      inProgress: allTasks.filter((t) => toLower(t.status) === 'in progress').length,
      scheduled: allTasks.filter((t) => ['scheduled', 'upcoming', 'pending', ''].includes(toLower(t.status))).length,
    };

    // 2. ★ Summary ยา
    const medSummary = {
      total: meds.length,
      taken: meds.filter((m) => toLower(m.status) === 'taken').length,
    };

    // 3. ★ Summary อาหาร
    const mealCompleted = (type) => meals.some((m) => m.mealType === type && m.status === 'completed');
    const mealSummary = {
      breakfast: mealCompleted('breakfast'),
      lunch: mealCompleted('lunch'),
      dinner: mealCompleted('dinner'),
      mealsCompleted: meals.filter((m) => m.status === 'completed').length,
      totalCalories: meals.reduce((sum, m) => sum + (Number(m.totalCalories) || 0), 0),
    };

    // 4. ★ คำนวณ TDEE รายวัน
    const tdeeResult = calculateDailyTDEE(baseTDEE, activities);
    const consumed = calculateCaloriesConsumed(meals);
    const calorieBalance = calculateCalorieBalance(tdeeResult.dailyTDEE, consumed);

    const tdeeSummary = {
      baseTDEE: tdeeResult.baseTDEE,
      totalBurned: tdeeResult.totalBurned,
      dailyTDEE: tdeeResult.dailyTDEE,
      consumed: calorieBalance.consumed,
      remaining: calorieBalance.remaining,
      isOver: calorieBalance.isOver,
      percentage: calorieBalance.percentage,
    };

    res.json({
      summary: summaryResult,
      medSummary,
      mealSummary,
      tdeeSummary,
      tasks: allTasks,
      meals
    });

  } catch (err) {
    console.error("Daily Report Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// Fallback reports
router.get('/api/reports/activities/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let elderlyId = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      const elder = await Elderly.findById(id).select('_id');
      if (elder) {
        elderlyId = elder._id;
      } else {
        const relative = await Relative.findOne({ userId: id }).select('elderlyId');
        elderlyId = relative ? relative.elderlyId : null;
      }
    }
    if (!elderlyId) return res.status(404).json({ message: 'ไม่พบข้อมูลรายงานสำหรับผู้ใช้นี้' });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [activities, meds] = await Promise.all([
      Activity.find({ elderly: elderlyId, date: { $gte: today } }),
      Medication.find({ elderly: elderlyId, date: { $gte: today } }),
    ]);

    const allTasks = [...activities, ...meds];
    const toLower = (s) => (typeof s === 'string' ? s.toLowerCase() : '');
    const summary = {
      total: allTasks.length,
      completed: allTasks.filter((t) => ['completed', 'taken'].includes(toLower(t.status))).length,
      inProgress: allTasks.filter((t) => toLower(t.status) === 'in progress').length,
      scheduled: allTasks.filter((t) => ['scheduled', 'upcoming'].includes(toLower(t.status))).length,
    };

    res.json({ summary, tasks: allTasks });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== Misc ====================

// ★ ดึง elderlyId จาก userId (สำหรับ Postman ทดสอบ)
router.get('/api/elderly/by-user/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const elderly = await Elderly.findOne({ userId }).select('_id userId room age weight height baseTDEE').populate('userId', 'name email');
    if (!elderly) return res.status(404).json({ message: 'ไม่พบผู้สูงอายุ' });
    res.json(elderly);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ★ ดึงประเภทกิจกรรม (สำหรับหน้าบันทึกกิจกรรม)
router.get('/api/activity-types', async (req, res) => {
  try {
    const { category } = req.query;
    const filter = category ? { category } : {};
    const types = await ActivityType.find(filter).sort({ category: 1, name: 1 });
    res.json(types);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ★ ดึงรายการ Ingredient ทั้งหมด (สำหรับหน้าบันทึกมื้ออาหาร)
router.get('/api/ingredients', async (req, res) => {
  try {
    const { category, search } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (search) filter.name = { $regex: search, $options: 'i' };

    const items = await Ingredient.find(filter).sort({ category: 1, name: 1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/activities', async (req, res) => {
  try {
    const allActivities = await Activity.find().sort({ date: -1 });
    res.json(allActivities);
  } catch (err) {
    res.status(500).json({ message: 'เกิดข้อผิดพลาดในการดึงข้อมูลกิจกรรม' });
  }
});

router.get('/api/notifications', async (req, res) => res.json([]));
router.get('/api/reports', async (req, res) => res.json([]));
router.get('/api/threads', async (req, res) => res.json([]));

// ==================== Debug ====================
router.get('/api/debug/report-context/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const result = { userId, elderlyId: null, resolvedVia: null };

    if (mongoose.Types.ObjectId.isValid(userId)) {
      const relative = await Relative.findOne({ userId }).select('elderlyId').lean();
      if (relative?.elderlyId) {
        result.elderlyId = relative.elderlyId;
        result.resolvedVia = 'relative.userId → elderlyId';
      } else {
        const elder = await Elderly.findOne({ userId }).select('_id').lean();
        if (elder?._id) {
          result.elderlyId = elder._id;
          result.resolvedVia = 'elderly.userId → elderly._id';
        }
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (result.elderlyId) {
      const [activitiesCount, medsCount] = await Promise.all([
        Activity.countDocuments({ elderly: result.elderlyId, date: { $gte: today } }),
        Medication.countDocuments({ elderly: result.elderlyId, date: { $gte: today } }),
      ]);
      result.today = { activitiesCount, medsCount };
    } else {
      result.today = { activitiesCount: 0, medsCount: 0 };
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;