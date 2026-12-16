export const DT = 0.1;
const RD = 1.0; // seconds for a follower to replicate a record
const CATCHUP = 3; // seconds for a restarted broker to rejoin the ISR

export type Acks = "0" | "1" | "all";
export type Status = "pending" | "acked" | "failed" | "lost" | "rejected";
export type Msg = { id: number; t: number; status: Status };
export type Broker = { alive: boolean; log: number[]; inIsr: boolean; syncAt: number | null };

export type Cluster = {
  t: number;
  rf: number;
  minIsr: number;
  acks: Acks;
  brokers: Broker[];
  leader: number | null;
  candidates: number[]; // brokers allowed to lead again after a full outage
  msgs: Msg[];
  failovers: number;
  log: string[];
};

export const makeCluster = (rf = 3, minIsr = 1, acks: Acks = "1"): Cluster => ({
  t: 0,
  rf,
  minIsr: Math.min(minIsr, rf),
  acks,
  brokers: [0, 1, 2].map((i) => ({ alive: true, log: [], inIsr: i < rf, syncAt: null })),
  leader: 0,
  candidates: [],
  msgs: [],
  failovers: 0,
  log: [],
});

const isReplica = (c: Cluster, b: number) => b < c.rf;
const isrAlive = (c: Cluster) =>
  c.brokers.map((b, i) => (isReplica(c, i) && b.alive && b.inIsr ? i : -1)).filter((i) => i >= 0);
export const isrAliveCount = (c: Cluster) => isrAlive(c).length;
const say = (c: Cluster, m: string) => ({ ...c, log: [`t=${c.t.toFixed(1)}s ${m}`, ...c.log].slice(0, 8) });

export function produce(c: Cluster): Cluster {
  const id = c.msgs.length;
  const base = { id, t: c.t };
  if (c.leader === null) {
    if (c.acks === "0")
      return say({ ...c, msgs: [...c.msgs, { ...base, status: "lost" }] }, `msg ${id}: acks=0, no leader. Producer thinks it's fine, record vanished`);
    return say({ ...c, msgs: [...c.msgs, { ...base, status: "rejected" }] }, `msg ${id} rejected: LEADER_NOT_AVAILABLE`);
  }
  const isr = isrAlive(c);
  if (c.acks === "all" && isr.length < c.minIsr)
    return say(
      { ...c, msgs: [...c.msgs, { ...base, status: "rejected" }] },
      `msg ${id} rejected: NOT_ENOUGH_REPLICAS (ISR=${isr.length} < min.insync=${c.minIsr})`,
    );
  const brokers = c.brokers.map((b, i) => (i === c.leader ? { ...b, log: [...b.log, id] } : b));
  return {
    ...c,
    brokers,
    msgs: [...c.msgs, { ...base, status: c.acks === "all" ? "pending" : "acked" }],
  };
}

function elect(c: Cluster, dead: number): Cluster {
  const cand = isrAlive(c)[0];
  if (cand === undefined) {
    return say(
      {
        ...c,
        leader: null,
        candidates: [dead],
        msgs: c.msgs.map((m) => (m.status === "pending" ? { ...m, status: "failed" } : m)),
      },
      `no in-sync replica alive. Partition OFFLINE (unclean election disabled)`,
    );
  }
  const L = c.brokers[cand].log;
  const inLog = new Set(L);
  const brokers = c.brokers.map((b, i) => (i !== cand && b.inIsr ? { ...b, log: b.log.filter((x) => inLog.has(x)) } : b));
  const msgs = c.msgs.map((m): Msg => {
    if (inLog.has(m.id)) return m;
    if (m.status === "acked") return { ...m, status: "lost" };
    if (m.status === "pending") return { ...m, status: "failed" };
    return m;
  });
  const lost = msgs.filter((m, i) => m.status === "lost" && c.msgs[i].status !== "lost").length;
  return say(
    { ...c, leader: cand, brokers, msgs, failovers: c.failovers + 1 },
    `broker ${cand} elected leader.${lost ? ` ${lost} ACKNOWLEDGED record(s) LOST` : " no acknowledged data lost"}`,
  );
}

export function kill(c: Cluster, b: number): Cluster {
  if (!c.brokers[b].alive) return c;
  const brokers = c.brokers.map((x, i) => (i === b ? { ...x, alive: false, inIsr: false, syncAt: null } : x));
  let n: Cluster = say({ ...c, brokers }, `broker ${b} down`);
  if (c.leader === b) n = elect(n, b);
  return n;
}

export function restore(c: Cluster, b: number): Cluster {
  if (c.brokers[b].alive) return c;
  let brokers = c.brokers.map((x, i) => (i === b ? { ...x, alive: true } : x));
  let n: Cluster = say({ ...c, brokers }, `broker ${b} up`);
  if (n.leader === null) {
    if (n.candidates.includes(b)) {
      brokers = brokers.map((x, i) => (i === b ? { ...x, inIsr: true } : x));
      n = say({ ...n, brokers, leader: b, candidates: [] }, `broker ${b} is back with its full log and leads again`);
    }
    return n;
  }
  brokers = brokers.map((x, i) => (i === b && isReplica(n, i) ? { ...x, syncAt: n.t + CATCHUP } : x));
  return { ...n, brokers };
}

export function tick(c: Cluster): Cluster {
  const t = c.t + DT;
  let brokers = c.brokers;
  if (c.leader !== null) {
    const L = brokers[c.leader].log;
    brokers = brokers.map((b, i) => {
      if (i === c.leader || !b.alive || !b.inIsr) return b;
      const log = [...b.log];
      while (log.length < L.length && t - c.msgs[L[log.length]].t >= RD) log.push(L[log.length]);
      return log.length === b.log.length ? b : { ...b, log };
    });
    brokers = brokers.map((b) =>
      b.syncAt !== null && t >= b.syncAt && b.alive ? { ...b, log: [...L], inIsr: true, syncAt: null } : b,
    );
  }
  let n: Cluster = { ...c, t, brokers };
  if (n.leader !== null && n.acks === "all") {
    const isr = isrAlive(n);
    const leaderLog = new Set(n.brokers[n.leader].log);
    n = {
      ...n,
      msgs: n.msgs.map((m): Msg => {
        if (m.status !== "pending" || !leaderLog.has(m.id)) return m;
        if (isr.length < n.minIsr) return { ...m, status: "failed" };
        return isr.every((i) => n.brokers[i].log.includes(m.id)) ? { ...m, status: "acked" } : m;
      }),
    };
  }
  return n;
}

export const count = (c: Cluster, s: Status) => c.msgs.filter((m) => m.status === s).length;
