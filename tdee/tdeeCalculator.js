/**
 * ★ ระบบคำนวณ TDEE รายวัน
 * 
 * baseTDEE = BMR (Mifflin-St Jeor) คำนวณตอนสร้าง Elderly
 * dailyTDEE = baseTDEE + แคลอรี่เผาผลาญจากกิจกรรมวันนั้น
 * remaining = dailyTDEE - แคลอรี่ที่กินไป
 */

function calculateDailyTDEE(baseTDEE, activities = []) {
  const totalBurned = activities.reduce((sum, act) => {
    return sum + (Number(act.caloriesBurned) || 0);
  }, 0);

  return {
    baseTDEE,
    totalBurned,
    dailyTDEE: Math.round(baseTDEE + totalBurned)
  };
}

function calculateCaloriesConsumed(meals = []) {
  return meals
    .filter(m => m.status === 'completed')
    .reduce((sum, m) => sum + (Number(m.totalCalories) || 0), 0);
}

function calculateCalorieBalance(dailyTDEE, consumed) {
  const remaining = dailyTDEE - consumed;
  return {
    dailyTDEE,
    consumed,
    remaining,
    isOver: remaining < 0,
    percentage: dailyTDEE > 0 ? Math.round((consumed / dailyTDEE) * 100) : 0
  };
}

module.exports = {
  calculateDailyTDEE,
  calculateCaloriesConsumed,
  calculateCalorieBalance
};