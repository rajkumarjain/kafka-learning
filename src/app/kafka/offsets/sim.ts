/**
 * Offset-reset scenario.
 *
 * A consumer group processed offsets 0..19. A buggy deploy corrupted offsets 10..15.
 * Producers keep writing, retention keeps deleting old records, and the player must
 * replay the bad range without losing or double-applying anything.
 */
export const DT = 0.1;
export const BAD_FROM = 10;
export const BAD_TO = 15;
export const MAX_RECORDS = 44;
const PRODUCE_EVERY = 5; // ticks (0.5 s)
const PROCESS_EVERY = 2; // ticks (0.2 s)
const RETAIN_EVERY = 40; // ticks (4 s) -> log-start advances

export type St = "ok" | "bad" | "pending" | "skipped" | "lost";
export type Rec = { st: St; dup: number };
export type Policy = "latest" | "earliest" | "error";
export type Strategy = "earliest" | "latest" | "offset" | "shift";

export type Sim = {
  tick: number;
  recs: Rec[];
  logStart: number;
  pos: number; // committed offset of the group
  consumersRunning: boolean;
  fixed: boolean;
  idempotent: boolean;
  holdRetention: boolean;
  policy: Policy;
  errors: number;
  resets: number;
  log: string[];
};

export const makeSim = (): Sim => ({
  tick: 0,
  recs: Array.from({ length: 20 }, (_, i): Rec => ({ st: i >= BAD_FROM && i <= BAD_TO ? "bad" : "ok", dup: 0 })),
  logStart: 2,
  pos: 20,
  consumersRunning: true,
  fixed: false,
  idempotent: false,
  holdRetention: false,
  policy: "latest",
  errors: 0,
  resets: 0,
  log: ["Consumer group is running. A bad deploy corrupted offsets 10-15."],
});

const say = (s: Sim, m: string): Sim => ({ ...s, log: [m, ...s.log].slice(0, 7) });
export const time = (s: Sim) => s.tick * DT;

function process(s: Sim): Sim {
  const recs = s.recs.slice();
  let { pos } = s;

  if (pos < s.logStart) {
    // Committed offset points at deleted data: auto.offset.reset decides what happens.
    if (s.policy === "error")
      return say({ ...s, consumersRunning: false }, "Consumer crashed: OFFSET_OUT_OF_RANGE (auto.offset.reset=error). Loud failure, nothing skipped.");
    if (s.policy === "earliest")
      return say({ ...s, pos: s.logStart }, `OFFSET_OUT_OF_RANGE: jumped to earliest (${s.logStart}). Deleted records are gone.`);
    let skipped = 0;
    for (let i = pos; i < recs.length; i++) if (recs[i].st === "pending") { recs[i] = { ...recs[i], st: "skipped" }; skipped++; }
    return say({ ...s, recs, pos: recs.length }, `OFFSET_OUT_OF_RANGE: auto.offset.reset=latest skipped ${skipped} unprocessed record(s)!`);
  }
  if (pos >= recs.length) return s;

  const r = recs[pos];
  const corrupt = pos >= BAD_FROM && pos <= BAD_TO && !s.fixed;
  const replay = r.st !== "pending";
  recs[pos] = {
    st: corrupt ? "bad" : "ok",
    // Re-applying a record to a non-idempotent sink repeats its side effect.
    dup: r.dup + (replay && !s.idempotent ? 1 : 0),
  };
  pos++;
  return { ...s, recs, pos };
}

export function tickSim(s: Sim): Sim {
  let n: Sim = { ...s, tick: s.tick + 1 };

  if (n.tick % PRODUCE_EVERY === 0 && n.recs.length < MAX_RECORDS)
    n = { ...n, recs: [...n.recs, { st: "pending", dup: 0 }] };

  if (n.tick % RETAIN_EVERY === 0 && !n.holdRetention && n.logStart < n.recs.length) {
    const recs = n.recs.slice();
    const r = recs[n.logStart];
    // Deleting a record that was never processed correctly is permanent data loss.
    if (r.st === "pending" || r.st === "bad") recs[n.logStart] = { ...r, st: "lost" };
    n = say({ ...n, recs, logStart: n.logStart + 1 }, `Retention deleted offset ${n.logStart}${r.st === "pending" || r.st === "bad" ? " (it was NOT correctly processed: lost)" : ""}.`);
  }

  if (n.consumersRunning && n.tick % PROCESS_EVERY === 0) n = process(n);
  return n;
}

/* -------------------------------------------------------------- reset */
function resetTarget(s: Sim, strategy: Strategy, value: number): number {
  const raw =
    strategy === "earliest" ? s.logStart :
    strategy === "latest" ? s.recs.length :
    strategy === "offset" ? value :
    s.pos + value; // shift-by (negative = rewind)
  return Math.max(s.logStart, Math.min(s.recs.length, raw));
}

export function preview(s: Sim, strategy: Strategy, value: number) {
  const target = resetTarget(s, strategy, value);
  const replay = Math.max(0, s.pos - target);
  let skipped = 0;
  for (let i = s.pos; i < target; i++) if (s.recs[i]?.st === "pending") skipped++;
  return { target, replay, skipped };
}

export function executeReset(s: Sim, strategy: Strategy, value: number): Sim {
  if (s.consumersRunning)
    return say({ ...s, errors: s.errors + 1 }, "ERROR: group is not EMPTY. Stop every consumer, then reset (UnknownMemberId / rebalance would overwrite it).");
  const { target, skipped } = preview(s, strategy, value);
  const recs = s.recs.slice();
  for (let i = s.pos; i < target; i++) if (recs[i].st === "pending") recs[i] = { ...recs[i], st: "skipped" };
  return say(
    { ...s, recs, pos: target, resets: s.resets + 1 },
    `Offsets reset ${s.pos} -> ${target}${skipped ? `. WARNING: ${skipped} unprocessed record(s) skipped (data loss)` : target < s.pos ? `. ${s.pos - target} record(s) will be replayed` : ""}.`,
  );
}

/* -------------------------------------------------------------- actions */
export const setConsumers = (s: Sim, on: boolean): Sim => say({ ...s, consumersRunning: on }, on ? "Consumers started." : "Consumers stopped. Group is now EMPTY.");
export const deployFix = (s: Sim): Sim => say({ ...s, fixed: true }, "Deployed consumer v2 with the bug fixed.");
export const toggleIdempotent = (s: Sim): Sim => say({ ...s, idempotent: !s.idempotent }, s.idempotent ? "Sink is now append-only (replays duplicate)." : "Sink is now an idempotent upsert keyed by (partition, offset).");
export const toggleHold = (s: Sim): Sim => say({ ...s, holdRetention: !s.holdRetention }, s.holdRetention ? "Retention back to default." : "Retention extended (retention.ms raised): no more deletions.");
export const setPolicy = (s: Sim, policy: Policy): Sim => ({ ...s, policy });

/* -------------------------------------------------------------- metrics */
export function metrics(s: Sim) {
  const c = { ok: 0, bad: 0, pending: 0, skipped: 0, lost: 0 };
  let dups = 0;
  for (const r of s.recs) { c[r.st]++; dups += r.dup; }
  const lag = Math.max(0, s.recs.length - Math.max(s.pos, s.logStart));
  return { ...c, dups, lag, loss: c.skipped + c.lost };
}

/** Everything is correctly processed exactly once. */
export function isClean(s: Sim) {
  const m = metrics(s);
  return s.resets > 0 && s.fixed && m.bad === 0 && m.loss === 0 && m.dups === 0 && m.pending === 0 && s.pos >= s.recs.length;
}
