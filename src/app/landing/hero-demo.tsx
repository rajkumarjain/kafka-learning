"use client";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Box, PALETTE, isoStyles, makeProj } from "../kafka/iso";
import { palFor } from "../kafka/scenes";

const C = Math.cos(Math.PI / 6);
const USERS = [
  { name: "alice", color: "#38bdf8" },
  { name: "bob", color: "#f472b6" },
  { name: "carol", color: "#fbbf24" },
  { name: "dave", color: "#34d399" },
];
const LANES = 3;
const LANE_L = 210;
const LANE_W = 22;
const PITCH = LANE_W + 24;
const SLOT = 21;
const VISIBLE = 9;
const FLIGHT = 1100; // ms for a record to reach its partition
const CONSUME_AFTER = 2300; // ms until the consumer has read it

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
// Same key, same partition, always. This is the whole routing rule in one line.
const partitionOf = (user: number) => hash(USERS[user].name) % LANES;

type Ev = { id: number; user: number; part: number; offset: number; born: number };

export function HeroDemo() {
  const reduced = useReducedMotion();
  const [events, setEvents] = useState<Ev[]>([]);
  // Starts at 0 so prerendering is deterministic; the interval below sets the real time in the browser.
  const [now, setNow] = useState(0);
  const [auto, setAuto] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const nextId = useRef(1);
  const offsets = useRef<number[]>(Array(LANES).fill(0));

  const send = (user: number) => {
    const part = partitionOf(user);
    const ev: Ev = { id: nextId.current++, user, part, offset: offsets.current[part]++, born: Date.now() };
    setEvents((e) => [...e.slice(-59), ev]);
    setPicked(user);
  };

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!auto || reduced) return;
    const id = setInterval(() => send(Math.floor(Math.random() * USERS.length)), 1300);
    return () => clearInterval(id);
  }, [auto, reduced]);

  /* ---------------- geometry */
  const Ymax = LANES * PITCH;
  const ox = Ymax * C + 100;
  const oy = 70;
  const p = makeProj(ox, oy);
  const width = ox + (LANE_L + 60) * C + 60;
  const height = oy + (LANE_L + 50 + Ymax) * 0.5 + 80;
  const midY = Ymax / 2 - 12;
  const halo = { stroke: "#080e19", strokeWidth: 4, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

  const arrived = (e: Ev) => now - e.born >= FLIGHT;
  const consumed = (e: Ev) => now - e.born >= CONSUME_AFTER;
  const lanes = Array.from({ length: LANES }, (_, i) => events.filter((e) => e.part === i));
  const last = events[events.length - 1];

  return (
    <div className="relative pb-4">
      <style>{isoStyles}</style>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-400">Produce an event as:</span>
        {USERS.map((u, i) => (
          <button
            key={u.name}
            onClick={() => send(i)}
            className={`group flex items-center gap-2 rounded-full border px-3 py-1.5 transition hover:scale-105 active:scale-95 ${
              picked === i ? "border-white/60 bg-white/10" : "border-slate-700 bg-slate-900/60 hover:border-slate-500"
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: u.color }} />
            <span className="text-slate-100">{u.name}</span>
            <span className="text-xs text-slate-500">→ P{partitionOf(i)}</span>
          </button>
        ))}
        <button
          onClick={() => setAuto(!auto)}
          disabled={!!reduced}
          className="ml-auto rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          {auto && !reduced ? "⏸ Auto-stream on" : "▶ Auto-stream off"}
        </button>
      </div>

      <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full h-auto" role="img" aria-label="Live Kafka demo: producer, three partitions, consumers">
        {/* producer */}
        <Box p={p} x={-96} y={midY} w={30} d={30} h={26} pal={PALETTE.violet} />
        <text x={p(-81, midY + 34, 0)[0]} y={p(-81, midY + 34, 0)[1] + 18} fontSize={12} fontWeight={600} textAnchor="middle" fill="#ddd6fe" {...halo}>
          Producer
        </text>

        {lanes.map((evs, i) => {
          const y = i * PITCH;
          const done = evs.filter(arrived);
          const shown = done.slice(-VISIBLE);
          const readUpTo = evs.filter(consumed).length;
          const lastRead = [...evs].reverse().find(consumed);
          const lbl = p(LANE_L + 52, y + LANE_W / 2, 0);
          return (
            <g key={i}>
              <Box p={p} x={0} y={y} w={LANE_L} d={LANE_W} h={4} pal={PALETTE.slab} />

              {shown.map((e, k) => {
                const isRead = consumed(e);
                return (
                  <g key={e.id} className="iso-drop">
                    <Box
                      p={p}
                      x={8 + k * SLOT}
                      y={y + 3}
                      z={4}
                      w={SLOT - 3}
                      d={LANE_W - 6}
                      h={9}
                      pal={isRead ? { top: "#94a3b8", left: "#64748b", right: "#475569", stroke: "#1e293b" } : palFor(USERS[e.user].color)}
                      sw={0.8}
                    />
                    <text x={p(8 + k * SLOT + (SLOT - 3) / 2, y + LANE_W / 2, 14)[0]} y={p(8 + k * SLOT + (SLOT - 3) / 2, y + LANE_W / 2, 14)[1] - 3} fontSize={8} fontWeight={700} textAnchor="middle" fill="#f1f5f9" {...halo} strokeWidth={3}>
                      {e.offset}
                    </text>
                  </g>
                );
              })}

              {/* consumer for this partition, pulses when it reads */}
              <motion.g
                key={lastRead?.id ?? 0}
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
                animate={lastRead && now - lastRead.born < CONSUME_AFTER + 500 ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                transition={{ duration: 0.45 }}
              >
                <Box p={p} x={LANE_L + 14} y={y + 1} w={22} d={LANE_W - 2} h={18} pal={PALETTE.green} />
              </motion.g>
              <text x={lbl[0]} y={lbl[1] + 4} fontSize={9} fontWeight={400} fill="#94a3b8" {...halo}>
                P{i} · consumer C{i + 1}
              </text>
              <text x={lbl[0]} y={lbl[1] + 15} fontSize={8} fontWeight={400} fill="#64748b" {...halo}>
                read {readUpTo} / stored {done.length}
              </text>
            </g>
          );
        })}

        {/* flying records */}
        {events
          .filter((e) => !arrived(e))
          .map((e) => {
            const y = e.part * PITCH + LANE_W / 2;
            const arrivedBefore = events.filter((o) => o.part === e.part && o.born < e.born && arrived(o)).length;
            const slot = Math.min(arrivedBefore, VISIBLE - 1);
            const s = p(-81, midY + 15, 30);
            const m = p(2, y, 16);
            const t = p(8 + slot * SLOT + (SLOT - 3) / 2, y, 14);
            return (
              <motion.g
                key={e.id}
                initial={{ x: s[0], y: s[1], opacity: 0 }}
                animate={{ x: [s[0], m[0], t[0]], y: [s[1], m[1], t[1]], opacity: 1 }}
                transition={{ duration: FLIGHT / 1000, times: [0, 0.35, 1], ease: "easeInOut" }}
              >
                <Box p={makeProj(0, 0)} x={-6} y={-6} w={12} d={12} h={12} pal={palFor(USERS[e.user].color)} sw={1} />
              </motion.g>
            );
          })}
      </svg>

      <div className="mt-2 flex min-h-6 flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs text-slate-400">
        {last ? (
          <>
            <span>
              <span style={{ color: USERS[last.user].color }}>●</span> key=<b className="text-slate-200">{USERS[last.user].name}</b> → hash % {LANES} = partition{" "}
              <b className="text-slate-200">{last.part}</b>, offset <b className="text-slate-200">{last.offset}</b>
            </span>
            <span className="text-slate-600">same key, same partition, always in order</span>
          </>
        ) : (
          <span className="text-slate-500">Click a name above to publish an event.</span>
        )}
      </div>
    </div>
  );
}
