export type ReminderType = "exam" | "assignment" | "project" | "lab" | "event";
export type ReminderPriority = "low" | "medium" | "high";

export interface Reminder {
  id: string;
  user_id: string;
  course_id: string | null;
  title: string;
  type: ReminderType;
  due_at: string; // ISO timestamptz
  priority: ReminderPriority;
  notify_before_mins: number;
  is_completed: boolean;
  notes: string;
  created_at: string;
}

export const REMINDER_TYPES: {
  key: ReminderType;
  label: string;
  badgeClass: string;
}[] = [
  {
    key: "exam",
    label: "Exam",
    badgeClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  {
    key: "assignment",
    label: "Assignment",
    badgeClass: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300",
  },
  {
    key: "project",
    label: "Project",
    badgeClass: "bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
  },
  {
    key: "lab",
    label: "Lab",
    badgeClass: "bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
  },
  {
    key: "event",
    label: "Event",
    badgeClass: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  },
];

export const PRIORITY_OPTIONS: {
  key: ReminderPriority;
  label: string;
  dotClass: string;
  pillClass: string;
}[] = [
  {
    key: "high",
    label: "High",
    dotClass: "bg-rose-500",
    pillClass: "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
  },
  {
    key: "medium",
    label: "Medium",
    dotClass: "bg-amber-500",
    pillClass: "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  {
    key: "low",
    label: "Low",
    dotClass: "bg-slate-400",
    pillClass: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
];

export const NOTIFY_OPTIONS: { mins: number; label: string }[] = [
  { mins: 15, label: "15 mins before" },
  { mins: 60, label: "1 hour before" },
  { mins: 180, label: "3 hours before" },
  { mins: 1440, label: "1 day before" },
  { mins: 2880, label: "2 days before" },
  { mins: 10080, label: "1 week before" },
];

export function getTypeMeta(type: ReminderType) {
  return REMINDER_TYPES.find((t) => t.key === type) ?? REMINDER_TYPES[0];
}

export function getPriorityMeta(priority: ReminderPriority) {
  return PRIORITY_OPTIONS.find((p) => p.key === priority) ?? PRIORITY_OPTIONS[1];
}

export function getCountdown(dueAtISO: string, nowMs: number = Date.now()): {
  label: string;
  urgent: boolean;
  overdue: boolean;
} {
  const diffMs = new Date(dueAtISO).getTime() - nowMs;
  if (diffMs < 0) {
    const absMins = Math.abs(Math.round(diffMs / 60000));
    if (absMins < 60) return { label: `${absMins}m overdue`, urgent: true, overdue: true };
    const absHours = Math.round(absMins / 60);
    if (absHours < 24) return { label: `${absHours}h overdue`, urgent: true, overdue: true };
    const absDays = Math.round(absHours / 24);
    return { label: `${absDays}d overdue`, urgent: true, overdue: true };
  }

  const mins = Math.round(diffMs / 60000);
  if (mins < 60) return { label: `${Math.max(1, mins)}m left`, urgent: true, overdue: false };
  const hours = Math.round(mins / 60);
  if (hours < 24) return { label: `${hours}h left`, urgent: true, overdue: false };
  const days = Math.floor(hours / 24);
  if (days === 1) return { label: "Tomorrow", urgent: true, overdue: false };
  if (days <= 3) return { label: `In ${days} days`, urgent: true, overdue: false };
  return { label: `In ${days} days`, urgent: false, overdue: false };
}

export function toLocalDateTimeInput(isoStr: string): string {
  const d = new Date(isoStr);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function formatDueDate(isoStr: string): string {
  return new Date(isoStr).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function escapeICS(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function formatICSDateUTC(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function generateICS(
  reminders: Reminder[],
  courseNamesById: Record<string, string> = {}
): string {
  const nowStamp = formatICSDateUTC(new Date());
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//College Tracker//Deadlines//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const r of reminders) {
    const start = new Date(r.due_at);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const courseLabel = r.course_id ? courseNamesById[r.course_id] : "";
    const summaryPrefix = `[${r.type.toUpperCase()}] `;
    const summary = summaryPrefix + r.title + (courseLabel ? ` (${courseLabel})` : "");
    const descParts = [
      `Priority: ${r.priority.toUpperCase()}`,
      courseLabel ? `Course: ${courseLabel}` : "",
      r.notes ? r.notes : "",
    ].filter(Boolean);

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${r.id}@college-tracker`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatICSDateUTC(start)}`);
    lines.push(`DTEND:${formatICSDateUTC(end)}`);
    lines.push(`SUMMARY:${escapeICS(summary)}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeICS(descParts.join("\n"))}`);
    }
    if (r.notify_before_mins > 0) {
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:${escapeICS(summary)}`);
      lines.push(`TRIGGER:-PT${r.notify_before_mins}M`);
      lines.push("END:VALARM");
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadICS(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
