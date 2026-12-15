export default function Loading() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-50 px-4 pt-6 dark:bg-slate-950">
      <div className="mb-5 h-7 w-32 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="space-y-3">
        <div className="h-24 w-full animate-pulse rounded-2xl bg-slate-200/80 dark:bg-slate-800/80" />
        <div className="h-28 w-full animate-pulse rounded-2xl bg-slate-200/80 dark:bg-slate-800/80" />
        <div className="h-28 w-full animate-pulse rounded-2xl bg-slate-200/80 dark:bg-slate-800/80" />
      </div>
    </div>
  );
}
