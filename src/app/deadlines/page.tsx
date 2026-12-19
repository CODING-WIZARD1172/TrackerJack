import AppShell from "@/components/AppShell";
import DeadlinesClient from "@/components/DeadlinesClient";
import { createClient } from "@/lib/supabase/server";
import type { Course } from "@/lib/attendance";
import type { Reminder } from "@/lib/reminders";

export default async function DeadlinesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [remindersRes, coursesRes] = await Promise.all([
    supabase.from("reminders").select("*").order("due_at", { ascending: true }),
    supabase.from("courses").select("*").order("created_at", { ascending: true }),
  ]);

  return (
    <AppShell title="Deadlines" userEmail={user?.email}>
      <DeadlinesClient
        userId={user?.id ?? ""}
        initialReminders={(remindersRes.data ?? []) as Reminder[]}
        courses={(coursesRes.data ?? []) as Course[]}
      />
    </AppShell>
  );
}
