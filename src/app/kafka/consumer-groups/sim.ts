export const DT = 0.1;
export const CAP = 25; // msgs/sec one consumer can process
const PAUSE = 2; // seconds a moved partition is unavailable during rebalance

export type Rebalance = { coop: boolean; moved: number; P: number };

export type Group = {
  t: number;
  P: number;
  consumers: number[]; // ids
  nextId: number;
  owner: (number | null)[];
  pausedUntil: number[];
  lag: number[];
  rate: number;
  coop: boolean;
  rebalances: Rebalance[];
  spikeAt: number | null;
};

export const makeGroup = (P = 6): Group => ({
  t: 0,
  P,
  consumers: [],
  nextId: 1,
  owner: Array(P).fill(null),
  pausedUntil: Array(P).fill(0),
  lag: Array(P).fill(0),
  rate: 60,
  coop: false,
  rebalances: [],
  spikeAt: null,
});

/** Eager: fresh range assignment. Cooperative: sticky, only move what must move. */
function assign(prev: (number | null)[], consumers: number[], coop: boolean): (number | null)[] {
  const P = prev.length;
  const next: (number | null)[] = Array(P).fill(null);
  if (consumers.length === 0) return next;
  const C = consumers.length;
  const base = Math.floor(P / C);
  const extra = P % C;

  if (!coop) {
    const sorted = [...consumers].sort((a, b) => a - b);
    let p = 0;
    sorted.forEach((c, i) => {
      const q = base + (i < extra ? 1 : 0);
      for (let k = 0; k < q; k++) next[p++] = c;
    });
    return next;
  }

  // sticky: consumers currently holding the most keep the larger quotas
  const held = (c: number) => prev.filter((o) => o === c).length;
  const order = [...consumers].sort((a, b) => held(b) - held(a) || a - b);
  const quota = new Map<number, number>();
  order.forEach((c, i) => quota.set(c, base + (i < extra ? 1 : 0)));
  const have = new Map<number, number>(consumers.map((c) => [c, 0]));
  for (let p = 0; p < P; p++) {
    const o = prev[p];
    if (o !== null && have.has(o) && have.get(o)! < quota.get(o)!) {
      next[p] = o;
      have.set(o, have.get(o)! + 1);
    }
  }
  for (let p = 0; p < P; p++) {
    if (next[p] !== null) continue;
    const c = order.find((x) => have.get(x)! < quota.get(x)!)!;
    next[p] = c;
    have.set(c, have.get(c)! + 1);
  }
  return next;
}

function rebalance(s: Group, consumers: number[]): Group {
  const owner = assign(s.owner, consumers, s.coop);
  const pausedUntil = [...s.pausedUntil];
  let moved = 0;
  for (let p = 0; p < s.P; p++) {
    if (owner[p] !== s.owner[p]) moved++;
    // Eager = stop-the-world: every partition pauses. Cooperative: only moved ones.
    if (owner[p] !== null && (!s.coop || owner[p] !== s.owner[p])) pausedUntil[p] = s.t + PAUSE;
  }
  const rebalances = [...s.rebalances];
  if (consumers.length > 0) rebalances.push({ coop: s.coop, moved, P: s.P });
  return { ...s, consumers, owner, pausedUntil, rebalances };
}

export const addConsumer = (s: Group) =>
  s.consumers.length >= 12 ? s : rebalance({ ...s, nextId: s.nextId + 1 }, [...s.consumers, s.nextId]);
export const removeConsumer = (s: Group, id: number) =>
  rebalance(s, s.consumers.filter((c) => c !== id));
export const setRate = (s: Group, rate: number) => ({
  ...s,
  rate,
  spikeAt: rate >= 120 && s.spikeAt === null ? s.t : rate < 120 ? null : s.spikeAt,
});

export function tick(s: Group): Group {
  const t = s.t + DT;
  const lag = s.lag.map((l) => l + (s.rate / s.P) * DT);
  for (const c of s.consumers) {
    const mine: number[] = [];
    for (let p = 0; p < s.P; p++) if (s.owner[p] === c && s.pausedUntil[p] <= t) mine.push(p);
    const need = mine.reduce((n, p) => n + lag[p], 0);
    if (need <= 0) continue;
    const budget = Math.min(need, CAP * DT);
    for (const p of mine) lag[p] -= budget * (lag[p] / need);
  }
  return { ...s, t, lag };
}

export const totalLag = (s: Group) => s.lag.reduce((a, b) => a + b, 0);
