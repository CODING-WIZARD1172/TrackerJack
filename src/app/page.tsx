import AppShell from "@/components/AppShell";
import TodayAttendanceClient from "@/components/TodayAttendanceClient";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceLog, Course, TimetableSlot } from "@/lib/attendance";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [coursesRes, slotsRes, logsRes] = await Promise.all([
    supabase.from("courses").select("*").order("created_at", { ascending: true }),
    supabase.from("timetable_slots").select("*").order("start_time", { ascending: true }),
    supabase.from("attendance_logs").select("*"),
  ]);

  return (
    <AppShell title="Today" userEmail={user?.email}>
      <TodayAttendanceClient
        userId={user?.id ?? ""}
        initialCourses={(coursesRes.data ?? []) as Course[]}
        initialSlots={(slotsRes.data ?? []) as TimetableSlot[]}
        initialLogs={(logsRes.data ?? []) as AttendanceLog[]}
      />
    </AppShell>
  );
}
