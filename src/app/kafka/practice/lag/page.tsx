"use client";
import { useEffect, useState } from "react";
import { Aside, Btn, Notes, Panel, Quiz, SPLIT_CLASS, Shell, Stat, Tasks } from "../../ui";
import { LagScene } from "../../iso";
import {
  BUDGET, COST, HOT_SHARE, Config, DT, DURATION, SLA_LAG, Sim, cost, defaultConfig, makeSim,
  maxConsumers, partitionsOf, step, traffic,
} from "./sim";

type Hist = { rate: number; lag: number };

export default function LagPractice() {
  const [cfg, setCfg] = useState<Config>(defaultConfig);
  const [run, setRun] = useState<{ sim: Sim; hist: Hist[] }>(() => ({ sim: makeSim(), hist: [] }));
  const [paused, setPaused] = useState(true);
  const [view, setView] = useState<"3d" | "bars">("3d");
  const { sim, hist } = run;
  const finished = sim.status === "breached" || sim.status === "survived";
  const running = !paused && !finished;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      // Pure updater: strict mode may call it twice, so no side effects in here.
      setRun((r) => {
        if (r.sim.status === "breached" || r.sim.status === "survived") return r;
        const n = step(r.sim, cfg);
        return { sim: n, hist: [...r.hist, { rate: traffic(r.sim.t), lag: n.lag.reduce((a, b) => a + b, 0) }] };
      });
    }, DT * 1000);
    return () => clearInterval(id);
  }, [running, cfg]);

  const used = cost(cfg);
  const left = BUDGET - used;
  const P = partitionsOf(cfg);
  const total = sim.lag.reduce((a, b) => a + b, 0);
  const survived = sim.status === "survived";

  const set = (patch: Partial<Config>, extra: number) => {
    if (extra > left) return;
    const next = { ...cfg, ...patch };
    next.consumers = Math.min(next.consumers, maxConsumers(next));
    setCfg(next);
  };
  const reset = () => {
    setRun({ sim: makeSim(), hist: [] });
    setPaused(true);
  };

  const tasks = [
    { id: "survive", text: "Survive the 60-second Black Friday spike without breaching the lag SLA.", done: survived },
    { id: "lean", text: "Do it again using 10 budget points or fewer.", done: survived && used <= 10 },
  ];

  return (
    <Shell
      title="Practice: Black Friday Lag"
      intro={`Orders flow through a 6-partition topic to a consumer group. Traffic climbs from 100 to 450 msg/s, and one hot key (a flash-sale SKU) sends 50% of it to partition 0. If total lag exceeds ${SLA_LAG}, the SLA is breached. You can reconfigure live; budget is ${BUDGET} points.`}
    >
      <div className={SPLIT_CLASS}>
      <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Time" value={`${sim.t.toFixed(0)} / ${DURATION}s`} />
        <Stat label="Ingest" value={`${traffic(sim.t).toFixed(0)} msg/s`} />
        <Stat label="Total lag" value={total.toFixed(0)} warn={total > SLA_LAG * 0.6} />
        <Stat label="Budget" value={`${used} / ${BUDGET}`} warn={left === 0} />
      </div>

      <div className="grid gap-6">
        <div className="space-y-4">
          <Panel title="Partition lag">
            <div className="mb-3 flex gap-2">
              <Btn active={view === "3d"} onClick={() => setView("3d")}>3D view</Btn>
              <Btn active={view === "bars"} onClick={() => setView("bars")}>Bars</Btn>
              <span className="self-center text-xs text-slate-500">1 block ≈ 100 queued messages</span>
            </div>
            {view === "3d" ? (
              <LagScene
                lags={Array.from({ length: P }, (_, p) => sim.lag[p] ?? 0)}
                consumers={Math.min(cfg.consumers, P)}
                hotLane={cfg.salting ? null : 0}
                shares={Array.from({ length: P }, (_, p) =>
                  cfg.salting ? 1 / P : p === 0 ? HOT_SHARE : (1 - HOT_SHARE) / (P - 1),
                )}
                rate={traffic(sim.t)}
                severity={total / SLA_LAG}
                running={running}
              />
            ) : (
            <div className="space-y-1.5">
              {Array.from({ length: P }, (_, p) => (
                <div key={p} className="flex items-center gap-2 text-xs">
                  <span className="w-6 text-slate-400">P{p}</span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-slate-800">
                    <div
                      className={`h-full ${p === 0 && !cfg.salting ? "bg-amber-500" : "bg-sky-500"}`}
                      style={{ width: `${Math.min(100, ((sim.lag[p] ?? 0) / SLA_LAG) * 100 * 2)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-slate-400">{(sim.lag[p] ?? 0).toFixed(0)}</span>
                  <span className="w-8 text-slate-600">C{(p % Math.max(1, Math.min(cfg.consumers, P))) + 1}</span>
                </div>
              ))}
            </div>
            )}
          </Panel>
          <Panel title="Ingest rate vs total lag">
            <Chart hist={hist} />
          </Panel>

          {finished && (
            <div className={`rounded-xl border p-4 text-sm ${survived ? "border-emerald-600 bg-emerald-950/40" : "border-red-600 bg-red-950/40"}`}>
              {survived ? (
                <>
                  <b>Survived</b> with peak lag {sim.peakLag.toFixed(0)} using {used}/{BUDGET} points.
                  {used > 10 && " Can you do it for 10 or less?"}
                </>
              ) : (
                <>
                  <b>SLA breached at t={sim.t.toFixed(0)}s.</b> Look at which partition carries the lag. If it’s one hot
                  partition, adding consumers can’t help, because only one consumer can read it.
                </>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <Btn
              active
              disabled={finished}
              onClick={() => setPaused(running)}
            >
              {running ? "Pause" : sim.t > 0 ? "Resume" : "Start traffic"}
            </Btn>
            <Btn onClick={reset}>Reset</Btn>
          </div>
        </div>

        <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-4 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-slate-800 p-3">
            <div className="flex justify-between"><b>Consumers</b><span className="text-slate-500">{COST.consumer} pt each</span></div>
            <p className="mt-1 text-xs text-slate-400">Max = partition count ({P}). Extras idle.</p>
            <div className="mt-2 flex items-center gap-3">
              <Btn disabled={cfg.consumers <= 1} onClick={() => set({ consumers: cfg.consumers - 1 }, -1)}>−</Btn>
              <span className="w-6 text-center">{cfg.consumers}</span>
              <Btn disabled={cfg.consumers >= maxConsumers(cfg)} onClick={() => set({ consumers: cfg.consumers + 1 }, COST.consumer)}>+</Btn>
            </div>
          </div>
          <Opt on={cfg.batching} title="Batch DB writes" price={COST.batching}
            desc="Consumers commit to the DB in batches: 40 → 80 msg/s each."
            onClick={() => set({ batching: !cfg.batching }, cfg.batching ? -COST.batching : COST.batching)} />
          <Opt on={cfg.salting} title="Salt the hot key" price={COST.salting}
            desc="Key = SKU + random suffix. Spreads load evenly (gives up per-SKU ordering)."
            onClick={() => set({ salting: !cfg.salting }, cfg.salting ? -COST.salting : COST.salting)} />
          <Opt on={cfg.wide} title="Expand to 12 partitions" price={COST.wide}
            desc="Raises the parallelism ceiling. Existing lag stays on old partitions, and keyed ordering changes."
            disabled={cfg.wide}
            onClick={() => set({ wide: true }, COST.wide)} />
          <p className="text-xs text-slate-500 sm:col-span-2">Refunds apply when you turn an option off. Partitions can’t shrink.</p>
        </section>
      </div>
      </div>
      <Aside>
      <Tasks lab="lag" tasks={tasks} />

      <Notes>
        <p>
          <b>Lag is the first-class health metric.</b> It’s the gap between a partition’s log-end offset and the group’s
          committed offset. Alert on lag <i>trend</i> (growing for N minutes), not just a threshold.
        </p>
        <p>
          <b>Diagnose before scaling.</b> If lag is concentrated on one partition, you have skew, not a capacity shortage.
          More consumers can’t help because a partition is consumed by exactly one member. Fix the key, add a salting
          partitioner, or process records of a partition concurrently by key within the consumer.
        </p>
        <p>
          <b>Per-consumer throughput first.</b> Batching downstream writes, tuning <code>max.poll.records</code> and{" "}
          <code>fetch.min.bytes</code>, and moving slow I/O off the poll loop are usually cheaper than adding partitions,
          which is effectively irreversible and breaks key-to-partition stability.
        </p>
      </Notes>
      </Aside>
      </div>

      <Quiz
        lab="lag"
        questions={[
          {
            q: "One partition has 90% of your lag and you have 6 partitions with 6 consumers. What's the best fix?",
            options: [
              "Add 6 more consumers",
              "Fix the key skew (salt/custom partitioner) or speed up per-record processing",
              "Increase fetch.max.bytes only",
              "Lower the replication factor",
            ],
            answer: 1,
            why: "Extra consumers would be idle. The hot partition's single consumer is the bottleneck.",
          },
          {
            q: "Which scaling step is hardest to undo?",
            options: ["Adding a consumer", "Enabling batching", "Increasing partition count", "Raising poll timeout"],
            answer: 2,
            why: "Partitions can never be removed, and adding them remaps keys.",
          },
        ]}
      />
    </Shell>
  );
}

function Opt(props: { on: boolean; title: string; price: number; desc: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      disabled={props.disabled && !props.on}
      onClick={props.onClick}
      className={`block w-full rounded-lg border p-3 text-left ${props.on ? "border-sky-500 bg-sky-500/10" : "border-slate-800 hover:border-slate-600"}`}
    >
      <div className="flex justify-between"><b>{props.title}</b><span className="text-slate-500">{props.price} pts</span></div>
      <p className="mt-1 text-xs text-slate-400">{props.desc}</p>
    </button>
  );
}

function Chart({ hist }: { hist: Hist[] }) {
  const W = 600, H = 110;
  const x = (i: number) => (i / (DURATION / DT)) * W;
  const line = (f: (h: Hist) => number, max: number) =>
    hist.map((h, i) => `${x(i)},${H - Math.min(1, f(h) / max) * H}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-28 w-full">
      <line x1={0} x2={W} y1={0} y2={0} stroke="#ef4444" strokeDasharray="4 4" opacity={0.6} />
      <text x={4} y={12} fontSize={10} fill="#ef4444">SLA ({SLA_LAG})</text>
      <polyline points={line((h) => h.rate, 450)} fill="none" stroke="#64748b" strokeWidth={1.5} />
      <polyline points={line((h) => h.lag, SLA_LAG)} fill="none" stroke="#38bdf8" strokeWidth={2} />
    </svg>
  );
}
