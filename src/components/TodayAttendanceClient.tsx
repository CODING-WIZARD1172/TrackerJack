"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  Plus,
  ShieldCheck,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  type AttendanceLog,
  type AttendanceStatus,
  type Course,
  type TimetableSlot,
  DAYS_FULL,
  computeAttendanceStats,
  formatTime12h,
  getLocalDateISO,
} from "@/lib/attendance";

const STATUS_BUTTONS: {
  key: AttendanceStatus;
  label: string;
  activeClass: string;
}[] = [
  {
    key: "present",
    label: "P",
    activeClass: "bg-emerald-600 text-white border-emerald-600 shadow-sm",
  },
  {
    key: "absent",
    label: "A",
    activeClass: "bg-rose-600 text-white border-rose-600 shadow-sm",
  },
  {
    key: "duty_leave",
    label: "DL",
    activeClass: "bg-sky-600 text-white border-sky-600 shadow-sm",
  },
  {
    key: "cancelled",
    label: "C",
    activeClass: "bg-slate-600 text-white border-slate-600 shadow-sm",
  },
];

export default function TodayAttendanceClient({
  userId,
  initialCourses,
  initialSlots,
  initialLogs,
}: {
  userId: string;
  initialCourses: Course[];
  initialSlots: TimetableSlot[];
  initialLogs: AttendanceLog[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [logs, setLogs] = useState<AttendanceLog[]>(initialLogs);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [extraCourseId, setExtraCourseId] = useState<string>(
    initialCourses[0]?.id ?? ""
  );
  const [toast, setToast] = useState<string | null>(null);

  const now = new Date();
  const todayISO = getLocalDateISO(now);
  const todayDayIndex = now.getDay();
  const todayLabel = now.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });

  const courseMap = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of initialCourses) map.set(c.id, c);
    return map;
  }, [initialCourses]);

  const todaySlots = useMemo(() => {
    return initialSlots
      .filter((s) => s.day_of_week === todayDayIndex)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [initialSlots, todayDayIndex]);

  const extraTodayLogs = useMemo(() => {
    return logs.filter((l) => l.date === todayISO && l.slot_id === null);
  }, [logs, todayISO]);

  const statsByCourse = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeAttendanceStats>>();
    for (const c of initialCourses) {
      map.set(c.id, computeAttendanceStats(c, logs));
    }
    return map;
  }, [initialCourses, logs]);

  const overallSummary = useMemo(() => {
    let attended = 0;
    let totalHeld = 0;
    let belowTarget = 0;
    for (const c of initialCourses) {
      const s = statsByCourse.get(c.id);
      if (!s) continue;
      attended += s.attended;
      totalHeld += s.totalHeld;
      if (s.totalHeld > 0 && s.percentage < c.target_pct) {
        belowTarget += 1;
      }
    }
    const pct = totalHeld === 0 ? 100 : (attended / totalHeld) * 100;
    return { attended, totalHeld, pct, belowTarget };
  }, [initialCourses, statsByCourse]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  };

  const getLogForSlot = (slotId: string) => {
    return logs.find((l) => l.slot_id === slotId && l.date === todayISO);
  };

  const handleMarkSlot = async (slot: TimetableSlot, status: AttendanceStatus) => {
    const existing = getLogForSlot(slot.id);
    setSavingKey(slot.id);

    // Toggle off if tapping same status
    if (existing && existing.status === status) {
      const prevLogs = logs;
      setLogs(logs.filter((l) => l.id !== existing.id));
      const { error } = await supabase
        .from("attendance_logs")
        .delete()
        .eq("id", existing.id);
      if (error) {
        setLogs(prevLogs);
        showToast("Couldn't undo. Try again.");
      }
      setSavingKey(null);
      return;
    }

    if (existing) {
      const prevLogs = logs;
      setLogs(
        logs.map((l) => (l.id === existing.id ? { ...l, status } : l))
      );
      const { error } = await supabase
        .from("attendance_logs")
        .update({ status })
        .eq("id", existing.id);
      if (error) {
        setLogs(prevLogs);
        showToast("Update failed. Try again.");
      }
      setSavingKey(null);
      return;
    }

    // Optimistic insert
    const tempId = `temp-${Date.now()}`;
    const tempLog: AttendanceLog = {
      id: tempId,
      user_id: userId,
      course_id: slot.course_id,
      slot_id: slot.id,
      date: todayISO,
      status,
      note: "",
      created_at: new Date().toISOString(),
    };
    setLogs((prev) => [...prev, tempLog]);

    const { data, error } = await supabase
      .from("attendance_logs")
      .insert({
        user_id: userId,
        course_id: slot.course_id,
        slot_id: slot.id,
        date: todayISO,
        status,
        note: "",
      })
      .select()
      .single();

    if (error || !data) {
      setLogs((prev) => prev.filter((l) => l.id !== tempId));
      showToast("Save failed. Check connection.");
    } else {
      setLogs((prev) =>
        prev.map((l) => (l.id === tempId ? (data as AttendanceLog) : l))
      );
    }
    setSavingKey(null);
  };

  const handleAddExtraLog = async (status: AttendanceStatus) => {
    if (!extraCourseId) return;
    setExtraModalOpen(false);

    const tempId = `temp-extra-${Date.now()}`;
    const tempLog: AttendanceLog = {
      id: tempId,
      user_id: userId,
      course_id: extraCourseId,
      slot_id: null,
      date: todayISO,
      status,
      note: "Extra class",
      created_at: new Date().toISOString(),
    };
    setLogs((prev) => [...prev, tempLog]);

    const { data, error } = await supabase
      .from("attendance_logs")
      .insert({
        user_id: userId,
        course_id: extraCourseId,
        slot_id: null,
        date: todayISO,
        status,
        note: "Extra class",
      })
      .select()
      .single();

    if (error || !data) {
      setLogs((prev) => prev.filter((l) => l.id !== tempId));
      showToast("Failed to log extra class.");
    } else {
      setLogs((prev) =>
        prev.map((l) => (l.id === tempId ? (data as AttendanceLog) : l))
      );
      showToast("Extra class logged");
    }
  };

  const handleDeleteExtra = async (logId: string) => {
    const prevLogs = logs;
    setLogs(logs.filter((l) => l.id !== logId));
    const { error } = await supabase
      .from("attendance_logs")
      .delete()
      .eq("id", logId);
    if (error) {
      setLogs(prevLogs);
      showToast("Couldn't remove entry.");
    }
  };

  const markedCount = todaySlots.filter((s) => Boolean(getLogForSlot(s.id))).length;

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}

      {/* Top Summary Card */}
      <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 p-4 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-indigo-100">
              {DAYS_FULL[todayDayIndex]}, {todayLabel}
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight">
              {overallSummary.totalHeld === 0
                ? "—"
                : `${overallSummary.pct.toFixed(1)}%`}
            </p>
            <p className="text-[11px] text-indigo-100/90">
              Overall ({overallSummary.attended}/{overallSummary.totalHeld} classes)
            </p>
          </div>
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              {overallSummary.belowTarget === 0 ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  <span>All safe</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                  <span>{overallSummary.belowTarget} below target</span>
                </>
              )}
            </div>
            <p className="mt-2 text-[11px] text-indigo-100/90">
              {markedCount}/{todaySlots.length} logged today
            </p>
          </div>
        </div>
      </div>

      {/* Header Row */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Today&apos;s Classes
        </h2>
        {initialCourses.length > 0 && (
          <button
            onClick={() => {
              setExtraCourseId(initialCourses[0].id);
              setExtraModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Extra Class
          </button>
        )}
      </div>

      {/* Empty state: no courses */}
      {initialCourses.length === 0 ? (
        <Link
          href="/attendance"
          className="flex items-center justify-between rounded-2xl border border-dashed border-indigo-300 bg-indigo-50/50 p-5 dark:border-indigo-800 dark:bg-indigo-950/30"
        >
          <div>
            <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">
              Add your courses & timetable
            </p>
            <p className="mt-0.5 text-xs text-indigo-700/80 dark:text-indigo-300/80">
              Once added, today&apos;s classes show up here for 1-tap logging.
            </p>
          </div>
          <ChevronRight className="h-5 w-5 text-indigo-500" />
        </Link>
      ) : todaySlots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
          <Calendar className="mx-auto h-7 w-7 text-slate-400" />
          <p className="mt-2 text-sm font-semibold">No classes scheduled today</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Enjoy the break—or log a makeup class using the Extra Class button.
          </p>
          <Link
            href="/attendance"
            className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
          >
            Edit Timetable <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {todaySlots.map((slot) => {
            const course = courseMap.get(slot.course_id);
            if (!course) return null;
            const log = getLogForSlot(slot.id);
            const stats = statsByCourse.get(course.id);
            const isSaving = savingKey === slot.id;

            return (
              <div
                key={slot.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: course.color }}
                      />
                      <p className="truncate text-sm font-semibold">{course.name}</p>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                      </span>
                      {slot.room && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {slot.room}
                        </span>
                      )}
                    </div>
                  </div>
                  {stats && (
                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          stats.health === "danger"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            : stats.health === "warning"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        }`}
                      >
                        {stats.totalHeld === 0 ? "New" : `${stats.percentage.toFixed(0)}%`}
                      </span>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                        {stats.totalHeld === 0
                          ? `Goal ${course.target_pct}%`
                          : stats.percentage >= course.target_pct
                            ? `Skip ${stats.safeToSkip}`
                            : `Need ${stats.neededToRecover}`}
                      </p>
                    </div>
                  )}
                </div>

                {/* 1-tap attendance buttons */}
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {STATUS_BUTTONS.map(({ key, label, activeClass }) => {
                    const active = log?.status === key;
                    return (
                      <button
                        key={key}
                        disabled={isSaving}
                        onClick={() => handleMarkSlot(slot, key)}
                        className={`rounded-xl border py-2 text-xs font-semibold transition-all active:scale-95 ${
                          active
                            ? activeClass
                            : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Extra classes logged today */}
      {extraTodayLogs.length > 0 && (
        <div className="space-y-2 pt-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Extra Classes Today
          </h3>
          {extraTodayLogs.map((log) => {
            const course = courseMap.get(log.course_id);
            if (!course) return null;
            return (
              <div
                key={log.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: course.color }}
                  />
                  <span className="text-xs font-medium">{course.name}</span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {log.status.replace("_", " ")}
                  </span>
                </div>
                <button
                  onClick={() => handleDeleteExtra(log.id)}
                  aria-label="Delete extra class log"
                  className="rounded-full p-1 text-slate-400 hover:text-rose-500"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Tiny Legend */}
      {todaySlots.length > 0 && (
        <p className="text-center text-[10px] text-slate-400 dark:text-slate-500">
          P = Present · A = Absent · DL = Duty Leave · C = Cancelled (tap again to undo)
        </p>
      )}

      {/* Extra Class Modal */}
      {extraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <div className="safe-pb w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Log Extra Class</h3>
              <button
                onClick={() => setExtraModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="mt-4 block text-xs font-medium text-slate-500 dark:text-slate-400">
              Course
            </label>
            <select
              value={extraCourseId}
              onChange={(e) => setExtraCourseId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {initialCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ? `${c.code} – ${c.name}` : c.name}
                </option>
              ))}
            </select>
            <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
              Mark status for today
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button
                onClick={() => handleAddExtraLog("present")}
                className="rounded-xl bg-emerald-600 py-3 text-xs font-semibold text-white active:scale-95"
              >
                Present
              </button>
              <button
                onClick={() => handleAddExtraLog("absent")}
                className="rounded-xl bg-rose-600 py-3 text-xs font-semibold text-white active:scale-95"
              >
                Absent
              </button>
              <button
                onClick={() => handleAddExtraLog("duty_leave")}
                className="rounded-xl bg-sky-600 py-3 text-xs font-semibold text-white active:scale-95"
              >
                Duty Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
