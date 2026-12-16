"use client";
import { useState } from "react";
import { Aside, Btn, Notes, Panel, Quiz, SPLIT_CLASS, Shell, Tasks } from "../ui";
import { PartitionsScene } from "../scenes";

type Mode = "user" | "composite" | "null";
type Msg = { user: string; key: string | null; mode: Mode; id: number };

const USERS = ["alice", "bob", "carol", "dave", "erin"];
const COLORS: Record<string, string> = {
  alice: "#38bdf8",
  bob: "#a78bfa",
  carol: "#34d399",
  dave: "#fbbf24",
  erin: "#f472b6",
};

// FNV-1a. Real Kafka uses murmur2, but the idea is identical: hash(key) % partitions.
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

type State = {
  n: number;
  mode: Mode;
  logs: Msg[][];
  rr: number;
  nextId: number;
  lastBurst: { mode: Mode; n: number; maxShare: number } | null;
};

const init: State = {
  n: 3,
  mode: "user",
  logs: [[], [], []],
  rr: 0,
  nextId: 1,
  lastBurst: null,
};

function send(s: State, users: string[]): State {
  const logs = s.logs.map((l) => [...l]);
  let rr = s.rr;
  let id = s.nextId;
  for (const user of users) {
    const key =
      s.mode === "user" ? user : s.mode === "composite" ? `${user}:${Math.floor(Math.random() * 1e6)}` : null;
    const p = key === null ? rr++ % s.n : hash(key) % s.n;
    logs[p].push({ user, key, mode: s.mode, id: id++ });
  }
  return { ...s, logs, rr, nextId: id };
}

function burst(s: State): State {
  const users: string[] = [];
  for (let i = 0; i < 40; i++) users.push(Math.random() < 0.55 ? "alice" : USERS[1 + Math.floor(Math.random() * 4)]);
  const next = send(s, users);
  const counts = new Array(s.n).fill(0);
  // Measure just this burst: the last 40 ids.
  const first = s.nextId;
  next.logs.forEach((l, p) => l.forEach((m) => m.id >= first && counts[p]++));
  return { ...next, lastBurst: { mode: s.mode, n: s.n, maxShare: Math.max(...counts) / 40 } };
}

export default function PartitionsLab() {
  const [s, setS] = useState<State>(init);
  const [view, setView] = useState<"3d" | "bars">("3d");

  const partitionsOf = (user: string, mode?: Mode) => {
    const set = new Set<number>();
    s.logs.forEach((l, p) => l.forEach((m) => m.user === user && (!mode || m.mode === mode) && set.add(p)));
    return set;
  };
  const count = (user: string) => s.logs.reduce((n, l) => n + l.filter((m) => m.user === user).length, 0);

  const tasks = [
    {
      id: "same-key",
      text: "Key mode 'user': send 3+ messages for alice and see they all land in one partition.",
      done: s.mode === "user" && count("alice") >= 3 && partitionsOf("alice", "user").size === 1,
    },
    {
      id: "null-key",
      text: "Switch to 'null key' and send until one user's messages are spread over 2+ partitions (ordering lost).",
      done: USERS.some((u) => partitionsOf(u, "null").size >= 2),
    },
    {
      id: "remap",
      text: "Using 'user' keys, send for a user, ADD a partition, send again. Catch a key moving to a new partition.",
      done: USERS.some((u) => partitionsOf(u, "user").size >= 2),
    },
    {
      id: "hot",
      text: "Send the skewed burst with 4+ partitions and fix the hot partition: max partition share <= 45%.",
      done: !!s.lastBurst && s.lastBurst.n >= 4 && s.lastBurst.maxShare <= 0.45,
    },
  ];

  const total = s.logs.reduce((n, l) => n + l.length, 0);

  return (
    <Shell
      title="Lab 1: Partitions & Keys"
      intro="A topic is split into partitions. The producer picks the partition, usually by hashing the key. Order is guaranteed only inside one partition."
    >
      <div className={SPLIT_CLASS}>
      <div className="min-w-0 space-y-6">
      <Panel title="Topic: user-events">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Key strategy</span>
          {(["user", "composite", "null"] as Mode[]).map((m) => (
            <Btn key={m} active={s.mode === m} onClick={() => setS({ ...s, mode: m })}>
              {m === "user" ? "key = userId" : m === "composite" ? "key = userId + random" : "null key (round-robin)"}
            </Btn>
          ))}
          <span className="ml-4 text-slate-500">Partitions: {s.n}</span>
          <Btn
            disabled={s.n >= 8}
            onClick={() => setS({ ...s, n: s.n + 1, logs: [...s.logs, []] })}
          >
            + add partition
          </Btn>
          <span className="text-xs text-slate-600">(Kafka can’t remove partitions)</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {USERS.map((u) => (
            <Btn key={u} onClick={() => setS(send(s, [u]))}>
              <span style={{ color: COLORS[u] }}>●</span> send {u}
            </Btn>
          ))}
          <Btn onClick={() => setS(burst(s))}>Send skewed burst (40, 55% alice)</Btn>
          <Btn onClick={() => setS({ ...init })}>Reset topic</Btn>
        </div>

        <div className="mt-4 flex items-center gap-2">
          <Btn active={view === "3d"} onClick={() => setView("3d")}>3D view</Btn>
          <Btn active={view === "bars"} onClick={() => setView("bars")}>Flat view</Btn>
          <span className="text-xs text-slate-500">each block = one record, coloured by user; newest on the right</span>
        </div>
        {view === "3d" && (
          <div className="mt-2">
            <PartitionsScene logs={s.logs} colors={COLORS} />
          </div>
        )}
        <div className={view === "3d" ? "hidden" : "mt-5 space-y-2"}>
          {s.logs.map((log, p) => {
            const share = total ? (log.length / total) * 100 : 0;
            return (
              <div key={p} className="flex items-center gap-3">
                <div className="w-20 shrink-0 text-xs text-slate-400">partition {p}</div>
                <div className="flex min-h-7 flex-1 flex-wrap gap-0.5 rounded border border-slate-800 bg-slate-950/60 p-1">
                  {log.slice(-48).map((m) => (
                    <span
                      key={m.id}
                      title={`offset ${log.indexOf(m)} key=${m.key ?? "null"}`}
                      className="h-4 w-4 rounded-sm"
                      style={{ background: COLORS[m.user] }}
                    />
                  ))}
                </div>
                <div className="w-24 shrink-0 text-right text-xs text-slate-400">
                  {log.length} ({share.toFixed(0)}%)
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
          {USERS.map((u) => (
            <span key={u}>
              <span style={{ color: COLORS[u] }}>■</span> {u} in partitions [{[...partitionsOf(u)].sort().join(", ") || "-"}]
            </span>
          ))}
        </div>
      </Panel>

      </div>
      <Aside>
      <Tasks lab="partitions" tasks={tasks} />

      <Notes>
        <p>
          <b>Routing.</b> With a key, the default partitioner computes <code>murmur2(key) % numPartitions</code>. Same key,
          same partition, so all events for one user are strictly ordered. With a null key, the producer spreads batches
          across partitions (sticky/round-robin), which maximizes balance but gives up per-entity ordering.
        </p>
        <p>
          <b>Adding partitions changes the modulus.</b> Existing records stay where they are, but new records for a key may
          land elsewhere, so a consumer can see a user’s events out of order across partitions. Choose a generous
          partition count up front, or plan a migration to a new topic.
        </p>
        <p>
          <b>Hot partitions.</b> A skewed key distribution means one partition (and one consumer, one broker disk) takes
          most of the load. Salting the key (userId + suffix) fixes balance but breaks ordering for that user. Alternatives:
          a custom partitioner that spreads only known hot keys over N sub-partitions, or splitting the stream.
        </p>
      </Notes>
      </Aside>
      </div>

      <Quiz
        lab="partitions"
        questions={[
          {
            q: "Order of records is guaranteed...",
            options: ["Across the whole topic", "Within a single partition", "Within a consumer group", "Per broker"],
            answer: 1,
            why: "Each partition is an append-only log with monotonically increasing offsets. There is no global order.",
          },
          {
            q: "You raise a topic from 6 to 12 partitions. What happens to keyed records?",
            options: [
              "Old records are rebalanced automatically",
              "Nothing, hashing is stable",
              "New records for some keys go to different partitions",
              "Producers fail until restarted",
            ],
            answer: 2,
            why: "hash(key) % 12 differs from hash(key) % 6 for many keys, so per-key ordering breaks across the change.",
          },
        ]}
      />
    </Shell>
  );
}
