const express = require('express');
const router = express.Router();
const { upload } = require('../Utils/imageHandler');
const { authMiddleware , roleMiddleware} = require('../Login/authMiddleware');
const User = require('../Model/User');
const Admin = require('../Model/Admin');
const Nurse = require('../Model/Nurse');
const Relative = require('../Model/Relative');
const Elderly = require('../Model/Elderly');
const Activity = require('../Activity/Activity');
const ActivityType = require('../Activity/ActivityType');
const Ingredient = require('../Ingredient/Ingredient');
const Medication = require('../MED/Medication');
const Evaluation = require('../Evaluation/Evaluation');
const Meal = require('../Meal/Meal');
const Notification = require('../Notification/Notification');

const crypto = require('crypto');
const safeParse = (data, defaultValue) => {
  try {
    if (!data) return defaultValue;
    return JSON.parse(data);
  } catch (err) {
    return defaultValue;
  }
};

// ── helper: หา relative ที่ผูกกับ elderly แล้วสร้าง notification ──
async function notifyRelative(elderlyId, type, title, message, refId, refModel) {
  try {
    const relative = await Relative.findOne({ elderlyId }).select('userId');
    if (!relative) return;
    await Notification.create({
      recipient: relative.userId,
      elderly: elderlyId,
      type,
      title,
      message,
      refId: refId || null,
      refModel: refModel || null,
      date: new Date()
    });
  } catch (err) {
    console.error('notifyRelative error:', err.message);
  }
}

// ================= UPLOAD NURSE DOCUMENTS =================
router.post(
  '/api/upload/nurse-documents', authMiddleware, roleMiddleware(['admin', 'nurse']),
  upload.fields([
    { name: 'profileImage', maxCount: 1 },
    { name: 'licenseImage', maxCount: 1 },
    { name: 'certificateImages', maxCount: 5 }
  ]),
  (req, res) => {
    try {
      const data = {};
      if (req.files.profileImage) data.profileImage = req.files.profileImage[0].path;
      if (req.files.licenseImage) data.licenseImage = req.files.licenseImage[0].path;
      if (req.files.certificateImages) data.certificateImages = req.files.certificateImages.map(f => f.path);
      res.json({ message: 'Upload nurse documents success', data });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

// 1. สร้าง Nurse
router.post(
  '/api/users/nurse', authMiddleware, roleMiddleware(['admin']),
  upload.fields([
    { name: 'profileImage', maxCount: 1 },
    { name: 'licenseImage', maxCount: 1 },
    { name: 'certificateImages', maxCount: 5 }
  ]),
  async (req, res) => {
    try {
      const { name, email, phone, password, specialization, yearsOfExperience } = req.body;
      const education = safeParse(req.body.education, {});
      const skills = safeParse(req.body.skills, []);
      const license = safeParse(req.body.license, {});

      const user = new User({
        name, email, phone, password,
        role: 'nurse',
        profileImage: req.files?.profileImage?.[0]?.path || null
      });
      const savedUser = await user.save();

      const nurse = new Nurse({
        userId: savedUser._id,
        education,
        specialization: specialization || "-",
        skills, license,
        yearsOfExperience: Number(yearsOfExperience) || 0,
        licenseImage: req.files?.licenseImage?.[0]?.path || null,
        certificateImages: req.files?.certificateImages ? req.files.certificateImages.map(f => f.path) : []
      });
      const savedNurse = await nurse.save();

      const userObj = savedUser.toObject();
      delete userObj.password;
      res.status(201).json({ message: 'Nurse created successfully', user: userObj, nurse: savedNurse });
    } catch (error) {
      console.error("Create Nurse Error:", error);
      res.status(500).json({ message: 'Error creating nurse', error: error.message });
    }
  }
);

// 2. สร้าง Relative
router.post(
  '/api/users/relative', authMiddleware, roleMiddleware(['admin']),
  upload.fields([{ name: 'profileImage', maxCount: 1 }]),
  async (req, res) => {
    try {
      const { name, email, phone, password, elderlyId, relationship, relationshipDetail, emergencyContact } = req.body;
      const user = new User({
        name, email, phone, password,
        role: 'relative',
        profileImage: req.files?.profileImage?.[0]?.path || null
      });
      const savedUser = await user.save();

      const relative = new Relative({
        userId: savedUser._id,
        elderlyId,
        relationship: relationship || "child",
        relationshipDetail: relationshipDetail || "",
        emergencyContact: emergencyContact === 'true' || emergencyContact === true
      });
      const savedRelative = await relative.save();

      const userObj = savedUser.toObject();
      delete userObj.password;
      res.status(201).json({ message: 'Relative created successfully', user: userObj, relative: savedRelative });
    } catch (error) {
      res.status(500).json({ message: 'Error creating relative', error: error.message });
    }
  }
);

// 3. สร้าง Elderly
router.post(
  '/api/users/elderly', authMiddleware, roleMiddleware(['admin']),
  upload.fields([{ name: 'profileImage', maxCount: 1 }]),
  async (req, res) => {
    try {
      const { name, room, email, phone, password, dateOfBirth, age, assignedNurse, weight, height } = req.body;
      const address = safeParse(req.body.address, {});
      const medicalConditions = safeParse(req.body.medicalConditions, []);
      const medications = safeParse(req.body.medications, []);
      const foodAllergies = safeParse(req.body.foodAllergies, []);
      const diseaseAllergies = safeParse(req.body.diseaseAllergies, []);

      const numAge = Number(age) || 0;
      const numWeight = Number(weight) || 0;
      const numHeight = Number(height) || 0;

      // ★ BMR = Mifflin-St Jeor formula
      const BMR = (10 * numWeight) + (6.25 * numHeight) - (5 * numAge) + 5;
      const baseTDEE = Math.round(BMR);
      const newTDEE = baseTDEE;

      const user = new User({
        name, email, phone, password,
        role: 'elderly',
        profileImage: req.files?.profileImage?.[0]?.path || null
      });
      const savedUser = await user.save();

      const elderly = new Elderly({
        userId: savedUser._id,
        room: room || null,
        dateOfBirth: dateOfBirth || new Date(),
        age: numAge, weight: numWeight, height: numHeight,
        address, medicalConditions, medications, foodAllergies, diseaseAllergies,
        assignedNurse: assignedNurse || null,
        baseTDEE, newTDEE
      });
      const savedElderly = await elderly.save();

      const userObj = savedUser.toObject();
      delete userObj.password;
      res.status(201).json({ message: 'Elderly created successfully', user: userObj, elderly: savedElderly });
    } catch (error) {
      res.status(500).json({ message: 'Error creating elderly', error: error.message });
    }
  }
);

// ★ สร้าง Activity (คำนวณ caloriesBurned อัตโนมัติจาก ActivityType + duration)
router.post('/api/activity', authMiddleware, roleMiddleware(['admin', 'nurse']), async (req, res) => {
  try {
    const { elderly, elderlyname, topic, description, startTime, endTime, date, caloriesBurned, activityType, durationMinutes } = req.body;

    const elderlyId = elderly || elderlyname;
    if (!elderlyId || !topic || !startTime || !endTime) {
      return res.status(400).json({ message: "Elderly ID, Topic, StartTime, and EndTime are required" });
    }

    // ★ คำนวณแคลอรี่เผาผลาญ
    let finalCaloriesBurned = Number(caloriesBurned) || 0;

    // ถ้าพยาบาลไม่ได้กรอก caloriesBurned เอง → คำนวณจาก ActivityType + duration
    if (!caloriesBurned && activityType) {
      const actType = await ActivityType.findById(activityType);
      if (actType && durationMinutes) {
        finalCaloriesBurned = Math.round(actType.caloriesPerMinute * Number(durationMinutes));
      }
    }

    // ถ้าไม่มี activityType แต่มี durationMinutes → คำนวณจาก startTime/endTime
    if (!finalCaloriesBurned && !activityType && startTime && endTime) {
      // คำนวณ duration จาก startTime-endTime (format "HH:MM")
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      const mins = (eh * 60 + em) - (sh * 60 + sm);
      if (mins > 0) {
        // ค่าเริ่มต้น: กิจกรรมเบา 2.5 kcal/นาที
        finalCaloriesBurned = Math.round(2.5 * mins);
      }
    }

    const newActivity = new Activity({
      elderly: elderlyId,
      topic, description, startTime, endTime,
      date: date ? new Date(date) : new Date(),
      status: 'Upcoming',
      caloriesBurned: finalCaloriesBurned
    });
    const savedActivity = await newActivity.save();

    res.status(201).json({
      message: `Activity created successfully (${finalCaloriesBurned} Kcal burned)`,
      data: savedActivity
    });
  } catch (error) {
    console.error("Create Activity Error:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// สร้าง Ingredient
router.post('/api/ingredient', authMiddleware, roleMiddleware(['admin', 'nurse']), async (req, res) => {
  try {
    const { name, category, caloriesPerGram, unit, description } = req.body;
    if (!name || !category || !caloriesPerGram) {
      return res.status(400).json({ message: "Name, category, and caloriesPerGram are required" });
    }

    const validCategories = ['Protein', 'Carbohydrate', 'Fat', 'Vegetable', 'Fruit'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ message: `Invalid category. Must be one of: ${validCategories.join(', ')}` });
    }

    const newIngredient = new Ingredient({
      name, category,
      caloriesPerGram: Number(caloriesPerGram),
      unit: unit || 'g',
      description
    });
    const savedIngredient = await newIngredient.save();

    res.status(201).json({ message: "Ingredient created successfully", data: savedIngredient });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ message: "Ingredient name already exists" });
    console.error("Create Ingredient Error:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// สร้าง Medication
router.post('/api/medication', authMiddleware, roleMiddleware(['admin', 'nurse']), async (req, res) => {
  try {
    const { elderly, name, quantity, unit, time, date } = req.body;
    if (!elderly) return res.status(400).json({ message: "Elderly ID is required" });
    if (!name || !quantity || !unit || !time) {
      return res.status(400).json({ message: "Name, Quantity, Unit, and Time are required" });
    }

    const newMedication = new Medication({
      elderly, name,
      quantity: Number(quantity), unit, time,
      date: date ? new Date(date) : new Date(),
      status: 'Upcoming'
    });
    const savedMedication = await newMedication.save();

    res.status(201).json({ message: "Medication schedule created successfully", data: savedMedication });
  } catch (error) {
    console.error("Create Medication Error:", error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// สร้าง Admin
router.post(
  '/api/admins', authMiddleware, roleMiddleware(['admin']),
  upload.fields([{ name: 'profileImage', maxCount: 1 }]),
  async (req, res) => {
    try {
      const { username, email, password } = req.body;
      if (!username || !email || !password) {
        return res.status(400).json({ message: 'username, email and password are required' });
      }
      const existing = await Admin.findOne({ $or: [{ username }, { email }] });
      if (existing) return res.status(400).json({ message: 'Admin with given username or email already exists' });

      const admin = new Admin({
        username, email, password,
        profileImage: req.files?.profileImage?.[0]?.path || null
      });
      const saved = await admin.save();
      const adminObj = saved.toObject();
      delete adminObj.password;

      res.status(201).json({ message: 'Admin created successfully', admin: adminObj });
    } catch (error) {
      console.error('Create Admin Error:', error);
      res.status(500).json({ message: 'Error creating admin', error: error.message });
    }
  }
);

// ================= EVALUATION =================
router.post('/api/evaluations', authMiddleware, roleMiddleware(['relative']), async (req, res) => {
  try {
    const { elderly, rating, comment } = req.body;
    if (!elderly || !rating) {
      return res.status(400).json({ message: "กรุณาระบุ ID ผู้สูงอายุและคะแนนการประเมิน" });
    }

    const newEvaluation = new Evaluation({
      relative: req.user.userId,
      elderly,
      rating: Number(rating),
      comment: comment || "",
      date: new Date()
    });
    const savedEvaluation = await newEvaluation.save();

    res.status(201).json({ message: "ส่งผลการประเมินเรียบร้อยแล้ว", data: savedEvaluation });
  } catch (error) {
    console.error("Create Evaluation Error:", error);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกการประเมิน", error: error.message });
  }
});

// ================= ★ MEAL SECTION =================

/**
 * @route   POST /api/meals
 * @desc    บันทึกมื้ออาหาร — ดึงแคลอรี่จาก Ingredient อัตโนมัติ
 * @body    { elderly, mealType, items: [{ ingredient: "id", quantity: 200 }], date, note }
 */
router.post('/api/meals', authMiddleware, roleMiddleware(['admin', 'nurse']), async (req, res) => {
  try {
    const { elderly, mealType, items, date, note, status } = req.body;

    if (!elderly || !mealType || !items || items.length === 0) {
      return res.status(400).json({
        message: "กรุณาระบุ ID ผู้สูงอายุ, มื้ออาหาร, และรายการอาหารอย่างน้อย 1 รายการ"
      });
    }

    // ★ Lookup Ingredient ทั้งหมด
    const ingredientIds = items.map(i => i.ingredient);
    const ingredients = await Ingredient.find({ _id: { $in: ingredientIds } });

    const ingredientMap = {};
    ingredients.forEach(ing => {
      ingredientMap[ing._id.toString()] = ing;
    });

    // ★ คำนวณแคลอรี่แต่ละ item
    const processedItems = items.map(item => {
      const ing = ingredientMap[item.ingredient];
      if (!ing) throw new Error(`ไม่พบวัตถุดิบ ID: ${item.ingredient}`);

      const quantity = Number(item.quantity) || 0;
      const caloriesPerGram = ing.caloriesPerGram || 0;
      const calories = Math.round(quantity * caloriesPerGram);

      return {
        ingredient: ing._id,
        name: ing.name,
        quantity,
        unit: item.unit || ing.unit || 'g',
        caloriesPerGram,
        calories
      };
    });

    // ★ คำนวณ totalCalories ก่อน save
    const totalCalories = processedItems.reduce((sum, item) => sum + (item.calories || 0), 0);

    const newMeal = new Meal({
      elderly, mealType,
      items: processedItems,
      totalCalories,
      status: status || 'completed',
      date: date ? new Date(date) : new Date(),
      recordedBy: req.user?.id || null,
      note: note || ''
    });
    const savedMeal = await newMeal.save();

    // ★ แจ้ง relative ว่าพยาบาลบันทึกมื้ออาหารแล้ว
    const mealNames = { breakfast: 'เช้า', lunch: 'กลางวัน', dinner: 'เย็น', snack: 'ว่าง' };
    await notifyRelative(
      elderly,
      'meal',
      `🍽️ บันทึกมื้อ${mealNames[mealType] || mealType}แล้ว`,
      `บันทึกมื้อ${mealNames[mealType] || mealType}เรียบร้อย (${savedMeal.totalCalories} Kcal)`,
      savedMeal._id,
      'Meal'
    );

    res.status(201).json({
      message: `บันทึกมื้อ${mealNames[mealType] || mealType}เรียบร้อย (${savedMeal.totalCalories} Kcal)`,
      data: savedMeal
    });

  } catch (error) {
    console.error("Create Meal Error:", error);
    res.status(500).json({ message: "เกิดข้อผิดพลาดในการบันทึกมื้ออาหาร", error: error.message });
  }
});

module.exports = router;