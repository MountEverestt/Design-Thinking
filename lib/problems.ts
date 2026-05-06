// programming.in.th task helpers
// รายการ task IDs จริงดึงผ่าน API route /api/task-list
// ซึ่งจะ probe เว็บ programming.in.th และ cache ไว้

export interface Task {
  id: string; // 4-digit padded, e.g. "0001"
  title?: string;
}

// ลิงก์ไปหน้าโจทย์
export function getTaskUrl(id: string): string {
  return `https://programming.in.th/tasks/${id}`;
}

export function getBetaTaskUrl(id: string): string {
  return `https://beta.programming.in.th/tasks/${id}`;
}

// Range probe — โจทย์อาจมี ID ไม่ต่อเนื่อง (เช่น 0043 → 1000)
// เลยต้อง probe หลายช่วง
// ตามเว็บจริง: มีโจทย์ ~814 ข้อ กระจายในช่วง 0000-9999
export const PROBE_RANGES = [
  [0, 999], // ส่วนใหญ่อยู่ในช่วงนี้
  [1000, 1999],
  [2000, 2999],
  [9000, 9999],
];
