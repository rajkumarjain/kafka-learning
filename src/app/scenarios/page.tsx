"use client";
import Link from "next/link";
import { labs } from "../kafka/labs";
import { useProgress } from "../kafka/progress";

export default function KafkaIndex() {
  const { done, clear } = useProgress();
  const total = labs.reduce((n, l) => n + l.tasks.length, 0);
  const complete = labs.reduce((n, l) => n + l.tasks.filter((t) => done.includes(`${l.id}:${t}`)).length, 0);

  return (
    <main className="mx-auto max-w-6xl px-5 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Practical Scenarios</h1>
      <p className="mt-2 max-w-2xl text-slate-400">
        Hands-on 3D simulations that make you break Kafka on purpose. Each scenario has exercises that
        verify themselves, plus a short quiz. New to Kafka? Start with the{" "}
        <Link href="/" className="text-sky-400 hover:underline">overview</Link>.
      </p>
      <div className="mt-6 flex items-center gap-4 text-sm text-slate-400">
        <div className="h-2 w-64 overflow-hidden rounded bg-slate-800">
          <div className="h-full bg-sky-500" style={{ width: `${(complete / total) * 100}%` }} />
        </div>
        {complete}/{total} complete
        <button onClick={clear} className="text-xs text-slate-600 hover:text-slate-300">
          reset progress
        </button>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {labs.map((l) => {
          const n = l.tasks.filter((t) => done.includes(`${l.id}:${t}`)).length;
          return (
            <Link
              key={l.id}
              href={l.href}
              className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 transition hover:border-sky-500"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-medium">{l.title}</h2>
                {l.kind === "practice" && (
                  <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">practice</span>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-400">{l.summary}</p>
              <p className="mt-3 text-xs text-slate-500">
                {n}/{l.tasks.length} exercises
              </p>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
