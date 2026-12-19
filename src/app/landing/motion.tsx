"use client";
import { animate, motion, useInView, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { labs } from "../kafka/labs";
import { useProgress } from "../kafka/progress";

/** Fades and lifts its children in when they scroll into view. */
export function Reveal({ children, delay = 0, className = "" }: { children: React.ReactNode; delay?: number; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

/** Counts up to `to` the first time it is visible. */
export function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView || reduced) return;
    const c = animate(0, to, { duration: 1.4, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [inView, to, reduced]);
  // With reduced motion there is no animation: show the final value as soon as it is visible.
  const shown = reduced && inView ? to : n;
  return (
    <span ref={ref}>
      {shown}
      {suffix}
    </span>
  );
}

/** Personalised call to action based on saved lab progress. */
export function ContinueCard() {
  const { done } = useProgress();
  const total = labs.reduce((n, l) => n + l.tasks.length, 0);
  const complete = labs.reduce((n, l) => n + l.tasks.filter((t) => done.includes(`${l.id}:${t}`)).length, 0);
  const next = labs.find((l) => l.tasks.some((t) => !done.includes(`${l.id}:${t}`)));
  const started = complete > 0;

  return (
    <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-sky-500/10 to-violet-500/10 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-sky-300">{started ? "Welcome back" : "Ready when you are"}</p>
          <h3 className="mt-1 text-xl font-semibold">
            {!next ? "You finished every scenario 🎉" : started ? `Continue: ${next.title}` : `Start with ${labs[0].title}`}
          </h3>
          <div className="mt-3 flex items-center gap-3 text-sm text-slate-400">
            <div className="h-2 w-56 overflow-hidden rounded bg-slate-800">
              <motion.div
                className="h-full bg-gradient-to-r from-sky-400 to-violet-400"
                initial={{ width: 0 }}
                animate={{ width: `${(complete / total) * 100}%` }}
                transition={{ duration: 0.8 }}
              />
            </div>
            {complete}/{total} exercises
          </div>
        </div>
        <Link
          href={next?.href ?? "/scenarios"}
          className="rounded-full bg-sky-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition hover:scale-105 hover:bg-sky-400"
        >
          {started ? "Resume →" : "Start practicing →"}
        </Link>
      </div>
    </div>
  );
}
