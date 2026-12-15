export type AttendanceStatus = "present" | "absent" | "duty_leave" | "cancelled";

export interface Course {
  id: string;
  user_id: string;
  name: string;
  code: string;
  target_pct: number;
  initial_present: number;
  initial_absent: number;
  initial_duty_leave: number;
  color: string;
  created_at: string;
}

export interface TimetableSlot {
  id: string;
  user_id: string;
  course_id: string;
  day_of_week: number; // 0 = Sun ... 6 = Sat
  start_time: string; // HH:MM:SS
  end_time: string; // HH:MM:SS
  room: string;
  created_at: string;
}

export interface AttendanceLog {
  id: string;
  user_id: string;
  course_id: string;
  slot_id: string | null;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note: string;
  created_at: string;
}

export interface AttendanceStats {
  present: number;
  absent: number;
  dutyLeave: number;
  cancelled: number;
  attended: number;
  totalHeld: number;
  percentage: number;
  safeToSkip: number;
  neededToRecover: number;
  health: "safe" | "warning" | "danger" | "none";
}

export const DAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const DAYS_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const DAY_ORDER_MON_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;

export const COURSE_COLORS = [
  "#4f46e5", // indigo
  "#0ea5e9", // sky
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#14b8a6", // teal
] as const;

export function getLocalDateISO(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatTime12h(timeStr: string): string {
  const parts = timeStr.split(":");
  const hourNum = Number(parts[0] ?? 0);
  const minuteStr = (parts[1] ?? "00").padStart(2, "0");
  const ampm = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${hour12}:${minuteStr} ${ampm}`;
}

export function computeAttendanceStats(
  course: Course,
  logs: AttendanceLog[]
): AttendanceStats {
  let present = course.initial_present;
  let absent = course.initial_absent;
  let dutyLeave = course.initial_duty_leave;
  let cancelled = 0;

  for (const log of logs) {
    if (log.course_id !== course.id) continue;
    if (log.status === "present") present += 1;
    else if (log.status === "absent") absent += 1;
    else if (log.status === "duty_leave") dutyLeave += 1;
    else if (log.status === "cancelled") cancelled += 1;
  }

  // Duty Leave counts as attended; Cancelled excluded from denominator
  const attended = present + dutyLeave;
  const totalHeld = attended + absent;

  if (totalHeld === 0) {
    return {
      present,
      absent,
      dutyLeave,
      cancelled,
      attended: 0,
      totalHeld: 0,
      percentage: 100,
      safeToSkip: 0,
      neededToRecover: 0,
      health: "none",
    };
  }

  const percentage = (attended / totalHeld) * 100;
  const targetRatio = course.target_pct / 100;

  let safeToSkip = 0;
  let neededToRecover = 0;

  if (percentage >= course.target_pct) {
    safeToSkip = Math.max(0, Math.floor((attended - targetRatio * totalHeld) / targetRatio));
  } else {
    const denom = 1 - targetRatio;
    if (denom > 0) {
      neededToRecover = Math.max(1, Math.ceil((targetRatio * totalHeld - attended) / denom));
    }
  }

  let health: "safe" | "warning" | "danger" = "safe";
  if (percentage < course.target_pct) {
    health = "danger";
  } else if (safeToSkip === 0 || percentage < course.target_pct + 5) {
    health = "warning";
  }

  return {
    present,
    absent,
    dutyLeave,
    cancelled,
    attended,
    totalHeld,
    percentage,
    safeToSkip,
    neededToRecover,
    health,
  };
}
