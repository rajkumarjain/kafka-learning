"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useProgress } from "./progress";

export type Task = { id: string; text: string; done: boolean };

export function Shell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <Link href="/scenarios" className="text-xs text-slate-500 hover:text-sky-400">
        ← All scenarios
      </Link>
      <h1 className="mt-1 text-2xl font-semibold">{title}</h1>
      <p className="mt-1 max-w-3xl text-sm text-slate-400">{intro}</p>
      <div className="mt-6 space-y-6">{children}</div>
    </main>
  );
}

/** Two-column lab layout: simulation on the left, exercises + deep dive on the right. */
export const SPLIT_CLASS = "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]";

export function Aside({ children }: { children: React.ReactNode }) {
  return (
    <aside className="space-y-6 lg:sticky lg:top-16 lg:max-h-[calc(100vh-5rem)] lg:overflow-y-auto lg:pr-1">
      {children}
    </aside>
  );
}

export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-slate-800 bg-slate-900/50 p-4 ${className}`}>
      {title && <h2 className="mb-3 text-sm font-medium text-slate-300">{title}</h2>}
      {children}
    </section>
  );
}

export function Tasks({ lab, tasks }: { lab: string; tasks: Task[] }) {
  const { done, mark } = useProgress();
  useEffect(() => {
    tasks.forEach((t) => {
      if (t.done) mark(`${lab}:${t.id}`);
    });
  });
  return (
    <Panel title="Exercises">
      <ul className="space-y-2 text-sm">
        {tasks.map((t) => {
          const ok = t.done || done.includes(`${lab}:${t.id}`);
          return (
            <li key={t.id} className="flex gap-2">
              <span className={ok ? "text-emerald-400" : "text-slate-600"}>{ok ? "✓" : "○"}</span>
              <span className={ok ? "text-slate-500 line-through" : "text-slate-200"}>{t.text}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function Notes({ children }: { children: React.ReactNode }) {
  return (
    <Panel title="Deep dive">
      <div className="space-y-3 text-sm leading-6 text-slate-400 [&_b]:text-slate-200 [&_code]:rounded [&_code]:bg-slate-800 [&_code]:px-1">
        {children}
      </div>
    </Panel>
  );
}

export type Question = { q: string; options: string[]; answer: number; why: string };

export function Quiz({ lab, questions }: { lab: string; questions: Question[] }) {
  const { done, mark } = useProgress();
  const [picked, setPicked] = useState<Record<number, number>>({});
  const allRight = questions.every((q, i) => picked[i] === q.answer);
  useEffect(() => {
    if (allRight) mark(`${lab}:quiz`);
  });
  const persisted = done.includes(`${lab}:quiz`);

  return (
    <Panel title={`Quiz ${persisted ? "✓ complete" : ""}`}>
      <div className="space-y-5 text-sm">
        {questions.map((q, i) => (
          <div key={i}>
            <p className="font-medium text-slate-200">{q.q}</p>
            <div className="mt-2 space-y-1">
              {q.options.map((o, j) => {
                const chosen = picked[i] === j;
                const right = chosen && j === q.answer;
                const wrong = chosen && j !== q.answer;
                return (
                  <button
                    key={j}
                    onClick={() => setPicked({ ...picked, [i]: j })}
                    className={`block w-full rounded border px-3 py-1.5 text-left ${
                      right
                        ? "border-emerald-600 bg-emerald-950/40"
                        : wrong
                          ? "border-red-600 bg-red-950/40"
                          : "border-slate-800 text-slate-400 hover:border-slate-600"
                    }`}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
            {picked[i] === q.answer && <p className="mt-2 text-xs text-emerald-400">{q.why}</p>}
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  const { active, className = "", ...rest } = props;
  return (
    <button
      {...rest}
      className={`rounded-md border px-3 py-1.5 text-sm disabled:opacity-40 ${
        active ? "border-sky-500 bg-sky-500/20 text-white" : "border-slate-700 text-slate-200 hover:bg-slate-800"
      } ${className}`}
    />
  );
}

export function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-lg font-medium ${warn ? "text-red-400" : ""}`}>{value}</div>
    </div>
  );
}
