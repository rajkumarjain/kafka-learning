"use client";
import { motion } from "framer-motion";
import { Box, PALETTE, Palette, makeProj } from "../kafka/iso";
import { palFor } from "../kafka/scenes";
import { Actor, Kind, PStep, TopicState } from "./data";

const C = Math.cos(Math.PI / 6);

const PAL: Record<Exclude<Kind, "topic">, Palette> = {
  client: PALETTE.violet,
  service: PALETTE.sky,
  store: PALETTE.amber,
  consumer: PALETTE.green,
};
const GRAY: Palette = { top: "#94a3b8", left: "#64748b", right: "#475569", stroke: "#1e293b" };
const TAG_COLORS = ["#38bdf8", "#f472b6", "#fbbf24", "#34d399", "#a78bfa", "#fb923c"];

const TOPIC_W = 92;
const TOPIC_D = 26;
const SIZE = 34;

const sizeOf = (a: Actor) => (a.kind === "topic" ? { w: TOPIC_W, d: TOPIC_D } : { w: SIZE, d: SIZE });

/** Tags get colours in the order they first appear, so they are always distinct. */
export function tagColors(steps: PStep[]): Record<string, string> {
  const out: Record<string, string> = {};
  const add = (t?: string) => {
    if (t && !(t in out)) out[t] = TAG_COLORS[Object.keys(out).length % TAG_COLORS.length];
  };
  for (const s of steps) {
    add(s.tag);
    for (const st of Object.values(s.topics ?? {})) st.items.forEach((i) => add(i.tag));
  }
  return out;
}

/** Topic state at a given step: the latest definition at or before the step wins. */
function topicsAt(steps: PStep[], step: number) {
  const out: Record<string, TopicState> = {};
  for (let i = 0; i < Math.min(step, steps.length); i++) {
    const t = steps[i].topics;
    if (t) for (const [k, v] of Object.entries(t)) out[k] = v;
  }
  return out;
}

export function PatternScene({ actors, steps, step }: { actors: Actor[]; steps: PStep[]; step: number }) {
  const maxX = Math.max(...actors.map((a) => a.x + sizeOf(a).w));
  const maxY = Math.max(...actors.map((a) => a.y + sizeOf(a).d));
  const ox = (maxY + 20) * C + 50;
  const oy = 80;
  const p = makeProj(ox, oy);
  const width = ox + (maxX + 30) * C + 110;
  const height = oy + (maxX + maxY + 30) * 0.5 + 50;

  const colors = tagColors(steps);
  const byId = Object.fromEntries(actors.map((a) => [a.id, a]));
  const centre = (id: string): [number, number] => {
    const a = byId[id];
    const { w, d } = sizeOf(a);
    return p(a.x + w / 2, a.y + d / 2, a.kind === "topic" ? 14 : 30);
  };

  const current = step > 0 ? steps[step - 1] : null;
  const active = new Set(current ? [current.from, current.to] : []);
  const topics = topicsAt(steps, step);
  const pairs = Array.from(new Set(steps.filter((s) => s.from !== s.to).map((s) => `${s.from}>${s.to}`)));
  const sorted = [...actors].sort((a, b) => a.x + a.y - (b.x + b.y));
  const halo = { stroke: "#080e19", strokeWidth: 4, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

  return (
    <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full" role="img" aria-label="Pattern flow in isometric view">
      {pairs.map((pr) => {
        const [f, t] = pr.split(">");
        const a = centre(f);
        const b = centre(t);
        const on = current && current.from === f && current.to === t;
        return (
          <line key={pr} x1={a[0]} y1={a[1] + 14} x2={b[0]} y2={b[1] + 14} stroke={on ? "#38bdf8" : "#334155"} strokeWidth={on ? 2 : 1.2} strokeDasharray="5 5" />
        );
      })}

      {sorted.map((a) => {
        const { w, d } = sizeOf(a);
        const dim = current && !active.has(a.id);
        const label = p(a.x + w / 2, a.y + d + 6, 0);
        const ring = active.has(a.id);
        return (
          <g key={a.id} opacity={dim ? 0.5 : 1} style={{ transition: "opacity .3s" }}>
            {a.kind === "topic" ? (
              <>
                <Box p={p} x={a.x} y={a.y} w={w} d={d} h={6} pal={PALETTE.slab} />
                {(topics[a.id]?.items ?? []).slice(0, 10).map((item, k) => {
                  const cell = 8.4;
                  const committed = k < (topics[a.id]?.committed ?? 0);
                  const cx = a.x + 3 + k * cell + (cell - 1.4) / 2;
                  const top = p(cx, a.y + d / 2, 15);
                  return (
                    <g key={k} className="iso-drop">
                      <Box
                        p={p}
                        x={a.x + 3 + k * cell}
                        y={a.y + 5}
                        z={6}
                        w={cell - 1.4}
                        d={d - 10}
                        h={9}
                        pal={committed ? GRAY : palFor(colors[item.tag] ?? "#38bdf8")}
                        sw={0.7}
                      />
                      <text x={top[0]} y={top[1] - 4} fontSize={8} fontWeight={700} textAnchor="middle" fill="#f1f5f9" {...halo} strokeWidth={3}>
                        {item.label}
                      </text>
                    </g>
                  );
                })}
              </>
            ) : (
              <Box p={p} x={a.x} y={a.y} w={w} d={d} h={a.kind === "store" ? 16 : 26} pal={PAL[a.kind]} />
            )}
            {ring && <ellipse cx={label[0]} cy={label[1] - 2} rx={4} ry={2} fill="#38bdf8" />}
            <text x={label[0]} y={label[1] + 14} fontSize={12} fontWeight={ring ? 600 : 400} textAnchor="middle" fill="#e2e8f0" {...halo}>
              {a.label}
            </text>
          </g>
        );
      })}

      {/* travelling message, coloured by its tag */}
      {current &&
        (() => {
          const [fx, fy] = centre(current.from);
          const [tx, ty] = centre(current.to);
          const same = current.from === current.to;
          const pk = makeProj(0, 0);
          const color = current.tag ? colors[current.tag] : "#e2e8f0";
          return (
            <motion.g
              key={`${step}`}
              initial={{ x: fx, y: fy - 14 }}
              animate={same ? { x: fx, y: [fy - 14, fy - 30, fy - 14] } : { x: tx, y: ty - 14 }}
              transition={{ duration: same ? 0.9 : 1.0, ease: "easeInOut" }}
            >
              <Box p={pk} x={-6} y={-6} w={12} d={12} h={12} pal={palFor(color)} sw={1} />
              {current.badge && (
                <text x={0} y={-24} fontSize={11} fontWeight={700} textAnchor="middle" fill={color} {...halo}>
                  {current.badge}
                </text>
              )}
            </motion.g>
          );
        })()}
    </svg>
  );
}
