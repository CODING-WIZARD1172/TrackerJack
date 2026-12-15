"use client";

import { useMemo, useState } from "react";
import {
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  type AttendanceLog,
  type Course,
  type TimetableSlot,
  COURSE_COLORS,
  DAYS_SHORT,
  DAY_ORDER_MON_FIRST,
  computeAttendanceStats,
  formatTime12h,
} from "@/lib/attendance";

const TARGET_PRESETS = [75, 80, 85] as const;

export default function AttendanceManagerClient({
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
  const [tab, setTab] = useState<"courses" | "timetable">("courses");
  const [courses, setCourses] = useState<Course[]>(initialCourses);
  const [slots, setSlots] = useState<TimetableSlot[]>(initialSlots);
  const [selectedDay, setSelectedDay] = useState<number>(new Date().getDay());

  // Course modal state
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [targetPct, setTargetPct] = useState(75);
  const [initialPresent, setInitialPresent] = useState(0);
  const [initialAbsent, setInitialAbsent] = useState(0);
  const [initialDutyLeave, setInitialDutyLeave] = useState(0);
  const [color, setColor] = useState<string>(COURSE_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Slot modal state
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [slotCourseId, setSlotCourseId] = useState("");
  const [slotDay, setSlotDay] = useState<number>(new Date().getDay());
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [room, setRoom] = useState("");

  const courseMap = useMemo(() => {
    const map = new Map<string, Course>();
    for (const c of courses) map.set(c.id, c);
    return map;
  }, [courses]);

  const openAddCourse = () => {
    setEditingCourse(null);
    setName("");
    setCode("");
    setTargetPct(75);
    setInitialPresent(0);
    setInitialAbsent(0);
    setInitialDutyLeave(0);
    setColor(COURSE_COLORS[courses.length % COURSE_COLORS.length]);
    setErrorMsg(null);
    setCourseModalOpen(true);
  };

  const openEditCourse = (c: Course) => {
    setEditingCourse(c);
    setName(c.name);
    setCode(c.code);
    setTargetPct(c.target_pct);
    setInitialPresent(c.initial_present);
    setInitialAbsent(c.initial_absent);
    setInitialDutyLeave(c.initial_duty_leave);
    setColor(c.color);
    setErrorMsg(null);
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setErrorMsg(null);

    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase(),
      target_pct: Math.min(100, Math.max(1, Number(targetPct) || 75)),
      initial_present: Math.max(0, Number(initialPresent) || 0),
      initial_absent: Math.max(0, Number(initialAbsent) || 0),
      initial_duty_leave: Math.max(0, Number(initialDutyLeave) || 0),
      color,
    };

    if (editingCourse) {
      const { data, error } = await supabase
        .from("courses")
        .update(payload)
        .eq("id", editingCourse.id)
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Failed to update course.");
      } else {
        setCourses((prev) =>
          prev.map((c) => (c.id === editingCourse.id ? (data as Course) : c))
        );
        setCourseModalOpen(false);
      }
    } else {
      const { data, error } = await supabase
        .from("courses")
        .insert({ ...payload, user_id: userId })
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Failed to add course.");
      } else {
        setCourses((prev) => [...prev, data as Course]);
        setCourseModalOpen(false);
      }
    }
    setSaving(false);
  };

  const handleDeleteCourse = async (courseId: string) => {
    if (!window.confirm("Delete this course along with its slots and logs?")) {
      return;
    }
    const prevCourses = courses;
    const prevSlots = slots;
    setCourses(courses.filter((c) => c.id !== courseId));
    setSlots(slots.filter((s) => s.course_id !== courseId));

    const { error } = await supabase.from("courses").delete().eq("id", courseId);
    if (error) {
      setCourses(prevCourses);
      setSlots(prevSlots);
    }
  };

  const openAddSlot = () => {
    if (courses.length === 0) return;
    setSlotCourseId(courses[0].id);
    setSlotDay(selectedDay);
    setStartTime("09:00");
    setEndTime("10:00");
    setRoom("");
    setErrorMsg(null);
    setSlotModalOpen(true);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotCourseId) return;
    setSaving(true);
    setErrorMsg(null);

    const { data, error } = await supabase
      .from("timetable_slots")
      .insert({
        user_id: userId,
        course_id: slotCourseId,
        day_of_week: slotDay,
        start_time: startTime.length === 5 ? `${startTime}:00` : startTime,
        end_time: endTime.length === 5 ? `${endTime}:00` : endTime,
        room: room.trim(),
      })
      .select()
      .single();

    if (error || !data) {
      setErrorMsg(error?.message ?? "Failed to add class slot.");
    } else {
      setSlots((prev) =>
        [...prev, data as TimetableSlot].sort((a, b) =>
          a.start_time.localeCompare(b.start_time)
        )
      );
      setSelectedDay(slotDay);
      setSlotModalOpen(false);
    }
    setSaving(false);
  };

  const handleDeleteSlot = async (slotId: string) => {
    const prevSlots = slots;
    setSlots(slots.filter((s) => s.id !== slotId));
    const { error } = await supabase
      .from("timetable_slots")
      .delete()
      .eq("id", slotId);
    if (error) setSlots(prevSlots);
  };

  const daySlots = useMemo(() => {
    return slots
      .filter((s) => s.day_of_week === selectedDay)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [slots, selectedDay]);

  return (
    <div className="space-y-4">
      {/* Segmented Control */}
      <div className="grid grid-cols-2 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/80">
        <button
          onClick={() => setTab("courses")}
          className={`rounded-lg py-2 text-xs font-semibold transition-all ${
            tab === "courses"
              ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          Courses ({courses.length})
        </button>
        <button
          onClick={() => setTab("timetable")}
          className={`rounded-lg py-2 text-xs font-semibold transition-all ${
            tab === "timetable"
              ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          Timetable ({slots.length})
        </button>
      </div>

      {/* COURSES TAB */}
      {tab === "courses" && (
        <div className="space-y-3">
          <button
            onClick={openAddCourse}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white shadow-xs active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            Add Course
          </button>

          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-semibold">No courses yet</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add your subjects with your target % (like 75% or 85%) and any
                past attendance counts.
              </p>
            </div>
          ) : (
            courses.map((course) => {
              const stats = computeAttendanceStats(course, initialLogs);
              const barWidth = Math.min(100, Math.max(0, stats.percentage));

              return (
                <div
                  key={course.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="h-1 w-full" style={{ backgroundColor: course.color }} />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {course.code && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {course.code}
                            </span>
                          )}
                          <h3 className="truncate text-sm font-semibold">
                            {course.name}
                          </h3>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          P: {stats.present} · A: {stats.absent} · DL: {stats.dutyLeave}
                          {stats.cancelled > 0 ? ` · C: ${stats.cancelled}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <span
                          className={`mr-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            stats.health === "danger"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : stats.health === "warning"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          }`}
                        >
                          {stats.totalHeld === 0 ? "—" : `${stats.percentage.toFixed(1)}%`}
                        </span>
                        <button
                          onClick={() => openEditCourse(course)}
                          aria-label="Edit course"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteCourse(course.id)}
                          aria-label="Delete course"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar with target marker */}
                    <div className="relative mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${stats.totalHeld === 0 ? 0 : barWidth}%`,
                          backgroundColor:
                            stats.health === "danger"
                              ? "#e11d48"
                              : stats.health === "warning"
                                ? "#f59e0b"
                                : "#10b981",
                        }}
                      />
                      <div
                        title={`Target ${course.target_pct}%`}
                        className="absolute -top-0.5 h-3 w-0.5 bg-slate-800 dark:bg-white"
                        style={{ left: `${course.target_pct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        Target: {course.target_pct}%
                      </span>
                      <span
                        className={`font-semibold ${
                          stats.health === "danger"
                            ? "text-rose-600 dark:text-rose-400"
                            : stats.health === "warning"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {stats.totalHeld === 0
                          ? "No classes logged yet"
                          : stats.percentage >= course.target_pct
                            ? stats.safeToSkip > 0
                              ? `Can skip next ${stats.safeToSkip}`
                              : "Right on target (don't miss next)"
                            : `Attend next ${stats.neededToRecover} to hit ${course.target_pct}%`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TIMETABLE TAB */}
      {tab === "timetable" && (
        <div className="space-y-3">
          {/* Day selector */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {DAY_ORDER_MON_FIRST.map((dayIdx) => {
              const active = selectedDay === dayIdx;
              return (
                <button
                  key={dayIdx}
                  onClick={() => setSelectedDay(dayIdx)}
                  className={`flex-1 rounded-xl py-2 text-xs font-semibold transition-all ${
                    active
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
                  }`}
                >
                  {DAYS_SHORT[dayIdx]}
                </button>
              );
            })}
          </div>

          <button
            onClick={openAddSlot}
            disabled={courses.length === 0}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 text-xs font-semibold text-indigo-700 active:scale-[0.99] disabled:opacity-50 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
          >
            <Plus className="h-4 w-4" />
            {courses.length === 0
              ? "Add a course first"
              : `Add Class on ${DAYS_SHORT[selectedDay]}`}
          </button>

          {daySlots.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No classes scheduled for {DAYS_SHORT[selectedDay]}.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {daySlots.map((slot) => {
                const course = courseMap.get(slot.course_id);
                if (!course) return null;
                return (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: course.color }}
                        />
                        <p className="truncate text-sm font-semibold">{course.name}</p>
                      </div>
                      <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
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
                    <button
                      onClick={() => handleDeleteSlot(slot.id)}
                      aria-label="Delete slot"
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* COURSE MODAL */}
      {courseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveCourse}
            className="safe-pb max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingCourse ? "Edit Course" : "Add Course"}
              </h3>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Course Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Signals & Systems"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Code
                  </label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="ECN201"
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Target Attendance %
                </label>
                <div className="mt-1 flex items-center gap-2">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      type="button"
                      key={p}
                      onClick={() => setTargetPct(p)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        targetPct === p
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={targetPct}
                    onChange={(e) => setTargetPct(Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Starting Counts (if joining mid-semester)
                </label>
                <div className="mt-1 grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Present</span>
                    <input
                      type="number"
                      min={0}
                      value={initialPresent}
                      onChange={(e) => setInitialPresent(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Absent</span>
                    <input
                      type="number"
                      min={0}
                      value={initialAbsent}
                      onChange={(e) => setInitialAbsent(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Duty Leave</span>
                    <input
                      type="number"
                      min={0}
                      value={initialDutyLeave}
                      onChange={(e) => setInitialDutyLeave(Number(e.target.value))}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Color Tag
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  {COURSE_COLORS.map((hex) => (
                    <button
                      type="button"
                      key={hex}
                      onClick={() => setColor(hex)}
                      className={`h-7 w-7 rounded-full transition-transform ${
                        color === hex ? "scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900" : ""
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? "Saving..." : editingCourse ? "Save Changes" : "Add Course"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TIMETABLE SLOT MODAL */}
      {slotModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleSaveSlot}
            className="safe-pb w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Add Timetable Slot</h3>
              <button
                type="button"
                onClick={() => setSlotModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Course
                </label>
                <select
                  value={slotCourseId}
                  onChange={(e) => setSlotCourseId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code ? `${c.code} – ${c.name}` : c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Day
                </label>
                <select
                  value={slotDay}
                  onChange={(e) => setSlotDay(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                >
                  {DAY_ORDER_MON_FIRST.map((d) => (
                    <option key={d} value={d}>
                      {DAYS_SHORT[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Start Time
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    End Time
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Room / Lab (optional)
                </label>
                <input
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="L-102 or ECE Lab 2"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              {errorMsg && (
                <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white active:scale-[0.99] disabled:opacity-60"
              >
                {saving ? "Saving..." : "Add Slot"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
