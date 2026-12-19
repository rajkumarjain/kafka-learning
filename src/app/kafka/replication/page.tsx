"use client";
import { useEffect, useState } from "react";
import { Aside, Btn, Notes, Panel, Quiz, SPLIT_CLASS, Shell, Stat, Tasks } from "../ui";
import { ClusterScene } from "../scenes";
import { Acks, Cluster, DT, count, isrAliveCount, kill, makeCluster, produce, restore, tick } from "./sim";

export default function ReplicationLab() {
  const [c, setC] = useState<Cluster>(() => makeCluster(3, 1, "1"));
  const [view, setView] = useState<"3d" | "cards">("3d");

  useEffect(() => {
    const id = setInterval(() => setC((s) => tick(s)), DT * 1000);
    return () => clearInterval(id);
  }, []);

  const lost = count(c, "lost");
  const acked = count(c, "acked");
  const rejected = count(c, "rejected");

  const tasks = [
    {
      id: "lose-data",
      text: "Lose an acknowledged record: use acks=1, produce, then kill the leader (broker 0) right away.",
      done: lost > 0 && c.acks !== "0",
    },
    {
      id: "survive",
      text: "Survive a leader crash with zero loss: RF=3, acks=all, min.insync=2. Produce 5+ records, kill the leader, produce more.",
      done: c.rf === 3 && c.acks === "all" && c.minIsr === 2 && c.failovers >= 1 && acked >= 5 && lost === 0,
    },
    {
      id: "reject",
      text: "Choose safety over availability: with acks=all and min.insync=2, kill 2 brokers and see produce get rejected.",
      done: c.acks === "all" && c.minIsr >= 2 && rejected >= 1 && c.rf === 3,
    },
    {
      id: "offline",
      text: "Take the partition fully offline by killing all three replicas.",
      done: c.rf === 3 && c.leader === null,
    },
  ];

  const reconf = (patch: Partial<Pick<Cluster, "rf" | "minIsr" | "acks">>) => {
    const rf = patch.rf ?? c.rf;
    if (patch.rf !== undefined) setC(makeCluster(rf, Math.min(c.minIsr, rf), c.acks));
    else setC({ ...c, ...patch });
  };

  return (
    <Shell
      title="Lab 3: Replication & Durability"
      intro="One partition, three brokers. Tune acks, replication factor and min.insync.replicas, then crash brokers and see which guarantees actually hold."
    >
      <div className={SPLIT_CLASS}>
      <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Acked" value={String(acked)} />
        <Stat label="Lost (acked but gone)" value={String(lost)} warn={lost > 0} />
        <Stat label="Rejected" value={String(rejected)} warn={rejected > 0} />
        <Stat label="Leader" value={c.leader === null ? "OFFLINE" : `broker ${c.leader}`} warn={c.leader === null} />
      </div>

      <Panel title="Topic config">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <Group label="replication.factor (resets cluster)">
            {[1, 2, 3].map((n) => (
              <Btn key={n} active={c.rf === n} onClick={() => reconf({ rf: n })}>{n}</Btn>
            ))}
          </Group>
          <Group label="acks">
            {(["0", "1", "all"] as Acks[]).map((a) => (
              <Btn key={a} active={c.acks === a} onClick={() => reconf({ acks: a })}>{a}</Btn>
            ))}
          </Group>
          <Group label="min.insync.replicas">
            {[1, 2, 3].map((n) => (
              <Btn key={n} active={c.minIsr === n} disabled={n > c.rf} onClick={() => reconf({ minIsr: n })}>{n}</Btn>
            ))}
          </Group>
        </div>
      </Panel>

      <Panel title="Cluster">
        <div className="mb-3 flex items-center gap-2">
          <Btn active={view === "3d"} onClick={() => setView(view === "3d" ? "cards" : "3d")}>3D view</Btn>
          <span className="text-xs text-slate-500">
            blue = committed, amber = pending, <span className="text-red-400">red = acknowledged but lost</span>, grey = on a dead broker
          </span>
        </div>
        {view === "3d" && (
          <div className="mb-4">
            <ClusterScene
              brokers={c.brokers}
              statuses={c.msgs.map((m) => m.status)}
              leader={c.leader}
              rf={c.rf}
            />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {c.brokers.map((b, i) => {
            const replica = i < c.rf;
            return (
              <div
                key={i}
                className={`rounded-lg border p-3 ${
                  !b.alive ? "border-red-900 bg-red-950/30" : replica ? "border-slate-700" : "border-dashed border-slate-800 opacity-60"
                }`}
              >
                <div className="flex items-center justify-between text-sm">
                  <b>Broker {i}</b>
                  <span className="text-xs">
                    {!b.alive ? (
                      <span className="text-red-400">DOWN</span>
                    ) : c.leader === i ? (
                      <span className="text-sky-400">LEADER</span>
                    ) : !replica ? (
                      <span className="text-slate-500">no replica</span>
                    ) : b.inIsr ? (
                      <span className="text-emerald-400">follower · ISR</span>
                    ) : (
                      <span className="text-amber-400">out of sync</span>
                    )}
                  </span>
                </div>
                <div className="mt-2 flex min-h-6 flex-wrap gap-0.5">
                  {b.log.map((id) => {
                    const st = c.msgs[id].status;
                    return (
                      <span
                        key={id}
                        title={`record ${id} (${st})`}
                        className="h-4 w-4 rounded-sm"
                        style={{ background: st === "lost" ? "#ef4444" : st === "pending" ? "#fbbf24" : "#38bdf8" }}
                      />
                    );
                  })}
                </div>
                <div className="mt-3">
                  {b.alive ? (
                    <Btn disabled={!replica} onClick={() => setC(kill(c, i))}>Kill</Btn>
                  ) : (
                    <Btn onClick={() => setC(restore(c, i))}>Restart</Btn>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Btn onClick={() => setC(produce(c))}>Produce record</Btn>
          <Btn onClick={() => setC(makeCluster(c.rf, c.minIsr, c.acks))}>Reset cluster</Btn>
          <span className="text-xs text-slate-500">
            ISR size {isrAliveCount(c)}. Followers copy a record ~1s after the leader writes it. Yellow = not yet committed.
          </span>
        </div>
        <ul className="mt-3 space-y-0.5 font-mono text-xs text-slate-500">
          {c.log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </Panel>

      </div>
      <Aside>
      <Tasks lab="replication" tasks={tasks} />

      <Notes>
        <p>
          <b>The ISR.</b> Each partition has a leader and followers. The in-sync replica set is the leader plus followers that
          are keeping up. A record is <i>committed</i> once every ISR member has it, and only committed records are visible to
          consumers.
        </p>
        <p>
          <b>acks.</b> <code>0</code>: fire and forget. <code>1</code>: leader wrote it, but if it crashes before followers
          copy, the new leader never had the record: an acknowledged record is gone. <code>all</code>: the leader waits for the
          whole ISR.
        </p>
        <p>
          <b>acks=all alone isn’t enough.</b> If the ISR shrinks to just the leader, <code>all</code> means one copy. Pair it
          with <code>min.insync.replicas=2</code> so the broker refuses writes (<code>NotEnoughReplicas</code>) rather than
          accept data it can’t protect. The standard durable setup is RF=3, min.insync=2, acks=all, which tolerates one broker
          failure with no loss and no downtime, but not two. You are trading availability for consistency (CP-leaning).
        </p>
        <p>
          <b>Unclean leader election.</b> If every ISR member is down, Kafka can either wait (this lab) or promote an
          out-of-sync replica (<code>unclean.leader.election.enable=true</code>), restoring availability but silently losing
          records.
        </p>
      </Notes>
      </Aside>
      </div>

      <Quiz
        lab="replication"
        questions={[
          {
            q: "RF=3, acks=all, min.insync.replicas=2. Two brokers die. What happens to produce requests?",
            options: [
              "They succeed with one copy",
              "They are rejected with NotEnoughReplicas",
              "They are buffered by the broker",
              "A new replica is created automatically",
            ],
            answer: 1,
            why: "ISR size (1) is below min.insync (2), so the broker refuses writes to protect durability.",
          },
          {
            q: "Why can acks=1 lose acknowledged data?",
            options: [
              "Producers don't retry",
              "Consumers read uncommitted data",
              "The leader can crash before followers replicate and a follower without the record becomes leader",
              "Zookeeper drops messages",
            ],
            answer: 2,
            why: "The ack only proves the leader's disk/page cache had it, not that any follower did.",
          },
        ]}
      />
    </Shell>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-slate-500">{label}</span>
      {children}
    </div>
  );
}
