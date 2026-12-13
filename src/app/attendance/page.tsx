import AppShell from "@/components/AppShell";
import { createClient } from "@/lib/supabase/server";

export default async function Page() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <AppShell title="Attendance" userEmail={user?.email}>
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
        <h2 className="text-base font-semibold">Attendance</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Phase 2 will add courses, timetable slots, and safe-skip calculators here.
        </p>
      </div>
    </AppShell>
  );
}
