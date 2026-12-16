"use client";
import { useEffect, useState } from "react";
import { Aside, Btn, Notes, Panel, Quiz, SPLIT_CLASS, Shell, Stat, Tasks } from "../ui";
import { GroupsScene } from "../scenes";
import { CAP, DT, Group, addConsumer, makeGroup, removeConsumer, setRate, tick, totalLag } from "./sim";

const COLORS = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#f472b6", "#fb923c", "#2dd4bf", "#a3e635", "#e879f9", "#f87171", "#60a5fa", "#facc15"];

export default function GroupsLab() {
  const [g, setG] = useState<Group>(() => makeGroup(6));
  const [running, setRunning] = useState(true);
  const [view, setView] = useState<"3d" | "bars">("3d");

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setG((s) => tick(s)), DT * 1000);
    return () => clearInterval(id);
  }, [running]);

  const lag = totalLag(g);
  const idle = g.consumers.filter((c) => !g.owner.includes(c));
  const allAssigned = g.consumers.length === g.P && g.owner.every((o) => o !== null);
  const spiked = g.spikeAt !== null;

  const act = (f: (s: Group) => Group) => setG(f);

  const tasks = [
    { id: "all-assigned", text: "Add consumers until each of the 6 partitions has its own consumer.", done: allAssigned },
    {
      id: "idle",
      text: "Add a 7th consumer and watch it sit idle (consumers beyond partition count do nothing).",
      done: idle.length > 0,
    },
    {
      id: "coop",
      text: "Switch to cooperative rebalancing and add/remove a consumer so fewer than all partitions move.",
      done: g.rebalances.some((r) => r.coop && r.moved > 0 && r.moved < r.P),
    },
    {
      id: "spike",
      text: "Hit 'Traffic spike' (120 msg/s) and bring total lag under 100 within 20s. Careful: 5 consumers is not enough!",
      done: spiked && g.t - (g.spikeAt ?? 0) > 20 && lag < 100,
    },
  ];

  return (
    <Shell
      title="Lab 2: Consumer Groups & Rebalancing"
      intro="Within a group, each partition is read by exactly one consumer. That caps parallelism at the partition count, and every membership change triggers a rebalance."
    >
      <div className={SPLIT_CLASS}>
      <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Consumers / Partitions" value={`${g.consumers.length} / ${g.P}`} />
        <Stat label="Ingest rate" value={`${g.rate} msg/s`} />
        <Stat label="Group capacity" value={`${Math.min(g.consumers.length, g.P) * CAP} msg/s`} />
        <Stat label="Total lag" value={lag.toFixed(0)} warn={lag > 300} />
      </div>

      <Panel title="Consumer group: order-processors (each consumer handles 25 msg/s)">
        <div className="mb-4 flex flex-wrap gap-2">
          <Btn active={view === "3d"} onClick={() => setView(view === "3d" ? "bars" : "3d")}>3D view</Btn>
          <Btn onClick={() => act(addConsumer)}>+ add consumer</Btn>
          <Btn onClick={() => setG(makeGroup(6))}>Reset</Btn>
          <Btn onClick={() => setRunning(!running)}>{running ? "Pause" : "Resume"}</Btn>
          <Btn active={g.coop} onClick={() => setG({ ...g, coop: !g.coop })}>
            Rebalance: {g.coop ? "cooperative-sticky" : "eager (stop-the-world)"}
          </Btn>
          <Btn active={g.rate >= 120} onClick={() => setG(setRate(g, g.rate >= 120 ? 60 : 120))}>
            {g.rate >= 120 ? "Back to 60/s" : "Traffic spike (120/s)"}
          </Btn>
        </div>

        {view === "3d" && (
          <div className="mb-4">
            <GroupsScene
              owner={g.owner}
              paused={g.pausedUntil.map((u) => u > g.t)}
              lag={g.lag}
              consumers={g.consumers}
              colorOf={(id) => COLORS[(id - 1) % COLORS.length]}
            />
            <p className="text-xs text-slate-500">1 block ≈ 10 queued messages. Grey towers are paused during a rebalance. Use ✕ below to crash a consumer.</p>
          </div>
        )}
        <div className={`grid gap-4 ${view === "3d" ? "" : "md:grid-cols-2"}`}>
          <div className={view === "3d" ? "hidden" : ""}>
            <h3 className="mb-2 text-xs uppercase tracking-wide text-slate-500">Partitions</h3>
            <div className="space-y-2">
              {g.owner.map((o, p) => {
                const paused = g.pausedUntil[p] > g.t;
                const color = o === null ? "#475569" : COLORS[(o - 1) % COLORS.length];
                return (
                  <div key={p} className="flex items-center gap-2 text-xs">
                    <span className="w-6 text-slate-400">P{p}</span>
                    <div className="relative h-5 flex-1 overflow-hidden rounded bg-slate-800">
                      <div
                        className="h-full"
                        style={{ width: `${Math.min(100, g.lag[p] / 3)}%`, background: color, opacity: paused ? 0.35 : 1 }}
                      />
                    </div>
                    <span className="w-28 text-right text-slate-400">
                      {o === null ? "unassigned" : `C${o}`} · lag {g.lag[p].toFixed(0)}
                      {paused && " ⏸"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs uppercase tracking-wide text-slate-500">Consumers</h3>
            <div className="flex flex-wrap gap-2">
              {g.consumers.length === 0 && <p className="text-sm text-slate-500">No consumers. Lag is piling up.</p>}
              {g.consumers.map((c) => {
                const owns = g.owner.map((o, p) => (o === c ? p : -1)).filter((p) => p >= 0);
                const isIdle = owns.length === 0;
                return (
                  <div
                    key={c}
                    className={`rounded-lg border p-2 text-xs ${isIdle ? "border-dashed border-slate-700 text-slate-500" : "border-slate-700"}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <b style={{ color: COLORS[(c - 1) % COLORS.length] }}>C{c}</b>
                      <button
                        className="text-slate-500 hover:text-red-400"
                        title="crash"
                        onClick={() => act((s) => removeConsumer(s, c))}
                      >
                        ✕
                      </button>
                    </div>
                    <div>{isIdle ? "IDLE" : `P${owns.join(", P")}`}</div>
                    {owns.length > 1 && <div className="text-amber-400">over capacity if &gt;25/s</div>}
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Rebalances so far: {g.rebalances.length}
              {g.rebalances.length > 0 &&
                ` (last moved ${g.rebalances[g.rebalances.length - 1].moved}/${g.P} partitions, ${g.rebalances[g.rebalances.length - 1].coop ? "cooperative" : "eager"})`}
            </p>
          </div>
        </div>
      </Panel>

      </div>
      <Aside>
      <Tasks lab="groups" tasks={tasks} />

      <Notes>
        <p>
          <b>One partition, one consumer.</b> The group coordinator assigns each partition to a single member, preserving order
          within the partition. More consumers than partitions means the extras idle, so partition count is your parallelism
          ceiling. This is why you size partitions for peak, not average.
        </p>
        <p>
          <b>Granularity matters.</b> 6 partitions on 5 consumers: one consumer owns 2 partitions and needs double the
          throughput. Capacity is bounded by the busiest consumer, not the average.
        </p>
        <p>
          <b>Rebalance protocols.</b> Eager rebalancing (<code>RangeAssignor</code>, <code>RoundRobinAssignor</code>) revokes
          every partition from every member, then reassigns, a stop-the-world pause across the whole group.{" "}
          <code>CooperativeStickyAssignor</code> revokes only partitions that must move, so the rest keep consuming. Static
          membership (<code>group.instance.id</code>) avoids rebalances on quick restarts, and the new KIP-848 protocol moves
          assignment logic to the broker.
        </p>
      </Notes>
      </Aside>
      </div>

      <Quiz
        lab="groups"
        questions={[
          {
            q: "A topic has 4 partitions and a group has 6 consumers. How many are actively consuming?",
            options: ["6", "4", "2", "All, sharing partitions"],
            answer: 1,
            why: "Each partition goes to one consumer, so 2 consumers are idle standbys.",
          },
          {
            q: "What is the main advantage of cooperative rebalancing?",
            options: [
              "Messages are delivered exactly once",
              "Only moved partitions pause, others keep consuming",
              "It adds partitions automatically",
              "It removes the group coordinator",
            ],
            answer: 1,
            why: "Incremental rebalance avoids the stop-the-world revoke of all partitions.",
          },
        ]}
      />
    </Shell>
  );
}
