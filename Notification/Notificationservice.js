// NotificationService.js
// วางไว้ใน services/ หรือ utils/

import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from './client'; // ปรับ path ตามโปรเจกต์

// ─────────────────────────────────────────────────────────
// ดึง notifications ทั้งหมดของ user ที่ login อยู่
// return: { notifications: [...], unreadCount: number }
// ─────────────────────────────────────────────────────────
export const fetchNotifications = async () => {
  try {
    const userId = await AsyncStorage.getItem('userId');
    if (!userId) return { notifications: [], unreadCount: 0 };

    const res = await fetch(`${BASE_URL}/api/notifications?userId=${userId}`);
    if (!res.ok) throw new Error('Failed to fetch');
    return await res.json();
  } catch (err) {
    console.error('fetchNotifications:', err.message);
    return { notifications: [], unreadCount: 0 };
  }
};

// ─────────────────────────────────────────────────────────
// ทำเครื่องหมายว่าอ่านแล้ว (ทีละอัน)
// ─────────────────────────────────────────────────────────
export const markAsRead = async (notificationId) => {
  try {
    const res = await fetch(`${BASE_URL}/api/notifications/${notificationId}/read`, {
      method: 'PUT',
    });
    return await res.json();
  } catch (err) {
    console.error('markAsRead:', err.message);
    return null;
  }
};

// ─────────────────────────────────────────────────────────
// ทำเครื่องหมายว่าอ่านทั้งหมดแล้ว
// ─────────────────────────────────────────────────────────
export const markAllAsRead = async () => {
  try {
    const userId = await AsyncStorage.getItem('userId');
    if (!userId) return;
    const res = await fetch(`${BASE_URL}/api/notifications/read-all?userId=${userId}`, {
      method: 'PUT',
    });
    return await res.json();
  } catch (err) {
    console.error('markAllAsRead:', err.message);
    return null;
  }
};

// ─────────────────────────────────────────────────────────
// ได้ icon + color ตามประเภท notification
// ใช้ใน AlertScreen ตอน render การ์ด
// ─────────────────────────────────────────────────────────
export const getNotificationStyle = (type) => {
  switch (type) {
    case 'medication': return { icon: '💊', color: '#FF6B6B', label: 'ยา' };
    case 'activity':  return { icon: '🏃', color: '#4ECDC4', label: 'กิจกรรม' };
    case 'meal':      return { icon: '🍽️', color: '#FFD93D', label: 'มื้ออาหาร' };
    default:          return { icon: '🔔', color: '#A8A8A8', label: 'แจ้งเตือน' };
  }
};

// ─────────────────────────────────────────────────────────
// แสดงเวลาแบบสั้น เช่น "5m ago", "2h ago"
// ─────────────────────────────────────────────────────────
export const formatNotificationTime = (isoDate) => {
  if (!isoDate) return '';
  const diff = Date.now() - new Date(isoDate).getTime();
  const min = Math.floor(diff / 60000);
  const hr = Math.floor(min / 60);
  if (min < 1) return 'เมื่อกี้';
  if (min < 60) return `${min} นาทีที่แล้ว`;
  if (hr < 24) return `${hr} ชั่วโมงที่แล้ว`;
  return new Date(isoDate).toLocaleDateString('th-TH');
};