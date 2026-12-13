import { CheckCircle2, Database, Smartphone } from "lucide-react";
import AppShell from "@/components/AppShell";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Verify database table connectivity
  const { count, error } = await supabase
    .from("courses")
    .select("*", { count: "exact", head: true });

  return (
    <AppShell title="Today" userEmail={user?.email}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/40">
          <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
            <CheckCircle2 className="h-5 w-5" />
            <h2 className="font-semibold">Phase 1 Connected</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-indigo-900/80 dark:text-indigo-200/80">
            Auth, PWA shell, dark mode, and cloud database are live. Add this
            page to your iPhone Home Screen to test native-style navigation.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <Database className="h-5 w-5 text-emerald-500" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Supabase DB
            </p>
            <p className="mt-0.5 text-sm font-semibold">
              {error ? "Schema Missing" : `Ready (${count ?? 0} courses)`}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <Smartphone className="h-5 w-5 text-indigo-500" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              iPhone PWA
            </p>
            <p className="mt-0.5 text-sm font-semibold">Thumb-Ready</p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold">Next Up: Phase 2</h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            We will add Course setup, your weekly timetable, and 1-tap Today
            attendance logging with safe-skip & recovery calculators.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
