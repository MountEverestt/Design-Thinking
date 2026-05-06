// programming.in.th task list
// สุ่มจากโจทย์ 50 ข้อแรก (0000-0049)
// ชื่อโจทย์ดึงผ่าน /api/task-meta แบบ on-demand

export const TOTAL_TASKS = 50;

export function buildAllTaskIds(): string[] {
  const ids: string[] = [];
  for (let i = 0; i < TOTAL_TASKS; i++) {
    ids.push(String(i).padStart(4, "0"));
  }
  return ids;
}

export function getTaskUrl(id: string): string {
  return `https://programming.in.th/tasks/${id}`;
}

export function getBetaTaskUrl(id: string): string {
  return `https://beta.programming.in.th/tasks/${id}`;
}
