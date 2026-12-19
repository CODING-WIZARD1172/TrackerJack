"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  BellOff,
  CalendarPlus,
  Check,
  Download,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Course } from "@/lib/attendance";
import {
  type Reminder,
  type ReminderPriority,
  type ReminderType,
  NOTIFY_OPTIONS,
  PRIORITY_OPTIONS,
  REMINDER_TYPES,
  downloadICS,
  formatDueDate,
  generateICS,
  getCountdown,
  getPriorityMeta,
  getTypeMeta,
  toLocalDateTimeInput,
} from "@/lib/reminders";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function DeadlinesClient({
  userId,
  initialReminders,
  courses,
}: {
  userId: string;
  initialReminders: Reminder[];
  courses: Course[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [reminders, setReminders] = useState<Reminder[]>(initialReminders);
  const [typeFilter, setTypeFilter] = useState<"all" | ReminderType>("all");
  const [showCompleted, setShowCompleted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<string | null>(null);

  // Notification state
  const [notifStatus, setNotifStatus] = useState<"unknown" | "granted" | "denied" | "unsupported">("unknown");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<ReminderType>("assignment");
  const [courseId, setCourseId] = useState<string>("");
  const [dueLocal, setDueLocal] = useState("");
  const [priority, setPriority] = useState<ReminderPriority>("medium");
  const [notifyMins, setNotifyMins] = useState<number>(1440);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setNotifStatus("unsupported");
      return;
    }
    setNotifStatus(Notification.permission === "default" ? "unknown" : Notification.permission);
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const courseNamesById = useMemo(() => {
    const rec: Record<string, string> = {};
    for (const c of courses) rec[c.id] = c.code ? `${c.code} – ${c.name}` : c.name;
    return rec;
  }, [courses]);

  const summary = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let high = 0;
    for (const r of reminders) {
      if (r.is_completed) continue;
      const diffHours = (new Date(r.due_at).getTime() - nowMs) / 3600000;
      if (diffHours < 0) overdue += 1;
      else if (diffHours <= 72) dueSoon += 1;
      if (r.priority === "high") high += 1;
    }
    return { overdue, dueSoon, high };
  }, [reminders, nowMs]);

  const filtered = useMemo(() => {
    return reminders
      .filter((r) => (showCompleted ? true : !r.is_completed))
      .filter((r) => (typeFilter === "all" ? true : r.type === typeFilter))
      .sort((a, b) => {
        if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1;
        return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
      });
  }, [reminders, showCompleted, typeFilter]);

  const openAdd = () => {
    setEditing(null);
    setTitle("");
    setType("assignment");
    setCourseId("");
    const d = new Date(Date.now() + 24 * 3600000);
    d.setHours(9, 0, 0, 0);
    setDueLocal(toLocalDateTimeInput(d.toISOString()));
    setPriority("medium");
    setNotifyMins(1440);
    setNotes("");
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEdit = (r: Reminder) => {
    setEditing(r);
    setTitle(r.title);
    setType(r.type);
    setCourseId(r.course_id ?? "");
    setDueLocal(toLocalDateTimeInput(r.due_at));
    setPriority(r.priority);
    setNotifyMins(r.notify_before_mins);
    setNotes(r.notes);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const applyQuickDate = (daysAhead: number) => {
    const d = new Date(Date.now() + daysAhead * 86400000);
    d.setHours(9, 0, 0, 0);
    setDueLocal(toLocalDateTimeInput(d.toISOString()));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dueLocal) return;
    setSaving(true);
    setErrorMsg(null);

    const payload = {
      title: title.trim(),
      type,
      course_id: courseId || null,
      due_at: new Date(dueLocal).toISOString(),
      priority,
      notify_before_mins: Number(notifyMins) || 0,
      notes: notes.trim(),
    };

    if (editing) {
      const { data, error } = await supabase
        .from("reminders")
        .update(payload)
        .eq("id", editing.id)
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Couldn't update reminder.");
      } else {
        setReminders((prev) =>
          prev.map((r) => (r.id === editing.id ? (data as Reminder) : r))
        );
        setModalOpen(false);
        showToast("Reminder updated");
      }
    } else {
      const { data, error } = await supabase
        .from("reminders")
        .insert({ ...payload, user_id: userId, is_completed: false })
        .select()
        .single();
      if (error || !data) {
        setErrorMsg(error?.message ?? "Couldn't add reminder.");
      } else {
        setReminders((prev) => [...prev, data as Reminder]);
        setModalOpen(false);
        showToast("Reminder added");
      }
    }
    setSaving(false);
  };

  const handleToggleDone = async (r: Reminder) => {
    const nextVal = !r.is_completed;
    const prevList = reminders;
    setReminders((prev) =>
      prev.map((item) => (item.id === r.id ? { ...item, is_completed: nextVal } : item))
    );
    const { error } = await supabase
      .from("reminders")
      .update({ is_completed: nextVal })
      .eq("id", r.id);
    if (error) {
      setReminders(prevList);
      showToast("Update failed.");
    }
  };

  const handleDelete = async (id: string) => {
    const prevList = reminders;
    setReminders((prev) => prev.filter((r) => r.id !== id));
    const { error } = await supabase.from("reminders").delete().eq("id", id);
    if (error) {
      setReminders(prevList);
      showToast("Delete failed.");
    }
  };

  const handleExportOne = (r: Reminder) => {
    const ics = generateICS([r], courseNamesById);
    const safeName = r.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32) || "reminder";
    downloadICS(safeName, ics);
    showToast("Calendar file ready—tap to add to Apple Calendar");
  };

  const handleExportAll = () => {
    const active = reminders.filter((r) => !r.is_completed);
    if (active.length === 0) {
      showToast("No active deadlines to export");
      return;
    }
    const ics = generateICS(active, courseNamesById);
    downloadICS("college-deadlines", ics);
    showToast(`Exported ${active.length} deadlines to .ics`);
  };

  const handleEnableAlerts = async () => {
    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      showToast("On iPhone, open from Home Screen (iOS 16.4+) for alerts");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm === "default" ? "unknown" : perm);
    if (perm !== "granted") {
      showToast("Notifications blocked—use .ics export for Apple Calendar alarms");
      return;
    }

    try {
      const reg = await navigator.serviceWorker.ready;
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (vapidKey) {
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
        });
        const json = sub.toJSON();
        if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
          await supabase.from("push_subscriptions").upsert({
            user_id: userId,
            endpoint: json.endpoint,
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          });
        }
      }
      await reg.showNotification("College Tracker Alerts Enabled", {
        body: "You're set for deadline notifications on this device.",
        icon: "/icons/icon-192.png",
      });
      showToast("Alerts enabled!");
    } catch {
      showToast("Alerts allowed locally (.ics recommended for alarms)");
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-slate-900 px-4 py-1.5 text-center text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
          {toast}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xl font-bold text-rose-600 dark:text-rose-400">
            {summary.overdue}
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Overdue
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
            {summary.dueSoon}
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Next 72h
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {summary.high}
          </p>
          <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
            High Priority
          </p>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center gap-2">
        <button
          onClick={openAdd}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white shadow-xs active:scale-[0.99]"
        >
          <Plus className="h-4 w-4" />
          Add Reminder
        </button>
        <button
          onClick={handleExportAll}
          title="Export all active deadlines to Apple Calendar (.ics)"
          className="flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Download className="h-3.5 w-3.5" />
          .ics
        </button>
        <button
          onClick={handleEnableAlerts}
          title="Enable iOS alerts"
          aria-label="Enable notifications"
          className={`flex h-10 w-10 items-center justify-center rounded-xl border active:scale-95 ${
            notifStatus === "granted"
              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          }`}
        >
          {notifStatus === "denied" ? (
            <BellOff className="h-4 w-4" />
          ) : (
            <Bell className="h-4 w-4" />
          )}
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => setTypeFilter("all")}
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
            typeFilter === "all"
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
          }`}
        >
          All
        </button>
        {REMINDER_TYPES.map((t) => (
          <button
            key={t.key}
            onClick={() => setTypeFilter(t.key)}
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
              typeFilter === t.key
                ? "bg-indigo-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
            }`}
          >
            {t.label}s
          </button>
        ))}
        <button
          onClick={() => setShowCompleted(!showCompleted)}
          className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
            showCompleted
              ? "bg-emerald-600 text-white"
              : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
          }`}
        >
          {showCompleted ? "Showing Done" : "Show Done"}
        </button>
      </div>

      {/* Timeline List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold">No deadlines here</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add exams, lab records, assignments, or events and export them straight
            to Apple Calendar with alarms.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const typeMeta = getTypeMeta(r.type);
            const prioMeta = getPriorityMeta(r.priority);
            const countdown = getCountdown(r.due_at, nowMs);
            const courseLabel = r.course_id ? courseNamesById[r.course_id] : null;

            return (
              <div
                key={r.id}
                className={`rounded-2xl border bg-white p-3.5 shadow-xs transition-opacity dark:bg-slate-900 ${
                  r.is_completed
                    ? "border-slate-200/70 opacity-60 dark:border-slate-800"
                    : countdown.overdue
                      ? "border-rose-300 dark:border-rose-900/70"
                      : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex items-start gap-3">
                  <button
                    onClick={() => handleToggleDone(r)}
                    aria-label={r.is_completed ? "Mark incomplete" : "Mark complete"}
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      r.is_completed
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {r.is_completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${prioMeta.pillClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${prioMeta.dotClass}`} />
                        {prioMeta.label}
                      </span>
                      {!r.is_completed && (
                        <span
                          className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            countdown.overdue
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : countdown.urgent
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {countdown.label}
                        </span>
                      )}
                    </div>

                    <h3
                      className={`mt-1.5 text-sm font-semibold ${
                        r.is_completed ? "line-through" : ""
                      }`}
                    >
                      {r.title}
                    </h3>

                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDueDate(r.due_at)}
                      {courseLabel ? ` · ${courseLabel}` : ""}
                    </p>

                    {r.notes && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {r.notes}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        onClick={() => handleExportOne(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        Add to Calendar
                      </button>
                      <button
                        onClick={() => openEdit(r)}
                        aria-label="Edit reminder"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(r.id)}
                        aria-label="Delete reminder"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tip Footer */}
      <p className="text-center text-[10px] text-slate-400 dark:text-slate-500">
        Tap &ldquo;Add to Calendar&rdquo; on any item to set a guaranteed iPhone alarm in Apple Calendar.
      </p>

      {/* ADD / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="safe-pb max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editing ? "Edit Reminder" : "New Reminder"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Title
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mid-Sem Exam / Lab File Submission"
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Type
                </label>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {REMINDER_TYPES.map((t) => (
                    <button
                      type="button"
                      key={t.key}
                      onClick={() => setType(t.key)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        type === t.key
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Due Date & Time
                </label>
                <div className="mt-1 flex gap-1.5 pb-1.5">
                  {[
                    { label: "Tomorrow", days: 1 },
                    { label: "+3 Days", days: 3 },
                    { label: "+1 Week", days: 7 },
                  ].map((q) => (
                    <button
                      type="button"
                      key={q.label}
                      onClick={() => applyQuickDate(q.days)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
                <input
                  type="datetime-local"
                  required
                  value={dueLocal}
                  onChange={(e) => setDueLocal(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ReminderPriority)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Calendar Alarm
                  </label>
                  <select
                    value={notifyMins}
                    onChange={(e) => setNotifyMins(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    {NOTIFY_OPTIONS.map((o) => (
                      <option key={o.mins} value={o.mins}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {courses.length > 0 && (
                <div>
                  <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Course (optional)
                  </label>
                  <select
                    value={courseId}
                    onChange={(e) => setCourseId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">None (Personal / Campus)</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code ? `${c.code} – ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Syllabus chapters, room number, submission portal..."
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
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
                {saving ? "Saving..." : editing ? "Save Changes" : "Add Reminder"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
