export const DT = 0.1;
export const DURATION = 60;
export const BUDGET = 14;
export const SLA_LAG = 4000; // total backlog beyond which the SLA is breached
export const HOT_SHARE = 0.5; // fraction of unsalted traffic hitting partition 0

export type Config = {
  consumers: number;
  wide: boolean; // 12 partitions instead of 6
  batching: boolean; // batch DB writes: doubles per-consumer throughput
  salting: boolean; // salt hot key so load spreads evenly
};

export const COST = { consumer: 1, wide: 3, batching: 3, salting: 2 };
export const cost = (c: Config) =>
  c.consumers * COST.consumer + (c.wide ? COST.wide : 0) + (c.batching ? COST.batching : 0) + (c.salting ? COST.salting : 0);

export const partitionsOf = (c: Config) => (c.wide ? 12 : 6);
export const maxConsumers = (c: Config) => partitionsOf(c);

export const defaultConfig: Config = { consumers: 1, wide: false, batching: false, salting: false };

export function traffic(t: number) {
  if (t < 5) return 100;
  if (t < 15) return 100 + ((t - 5) / 10) * 350;
  if (t < 45) return 450;
  if (t < 50) return 450 - ((t - 45) / 5) * 300;
  return 150;
}

export type Sim = {
  t: number;
  lag: number[];
  status: "idle" | "running" | "breached" | "survived";
  peakLag: number;
};

export const makeSim = (): Sim => ({ t: 0, lag: Array(6).fill(0), status: "idle", peakLag: 0 });

export function step(s: Sim, c: Config): Sim {
  const P = partitionsOf(c);
  const lag = Array.from({ length: P }, (_, p) => s.lag[p] ?? 0);
  const rate = traffic(s.t);
  const share = (p: number) => (c.salting ? 1 / P : p === 0 ? HOT_SHARE : (1 - HOT_SHARE) / (P - 1));
  for (let p = 0; p < P; p++) lag[p] += rate * share(p) * DT;

  const C = Math.min(c.consumers, P);
  const cap = (c.batching ? 80 : 40) * DT;
  for (let k = 0; k < C; k++) {
    const mine: number[] = [];
    for (let p = k; p < P; p += C) mine.push(p); // round-robin assignment
    const need = mine.reduce((n, p) => n + lag[p], 0);
    if (need <= 0) continue;
    const used = Math.min(need, cap);
    for (const p of mine) lag[p] -= used * (lag[p] / need);
  }

  const total = lag.reduce((a, b) => a + b, 0);
  const t = s.t + DT;
  return {
    t,
    lag,
    peakLag: Math.max(s.peakLag, total),
    status: total > SLA_LAG ? "breached" : t >= DURATION ? "survived" : "running",
  };
}
