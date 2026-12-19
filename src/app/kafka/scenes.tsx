"use client";
import React from "react";
import { Box, PALETTE, Palette, Proj, isoStyles, makeProj } from "./iso";

const C = Math.cos(Math.PI / 6);

/** Build a 3-face palette from any hex colour. */
function mix(hex: string, to: number, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * amt));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}
export const palFor = (hex: string): Palette => ({
  top: mix(hex, 255, 0.45),
  left: hex,
  right: mix(hex, 0, 0.25),
  stroke: mix(hex, 0, 0.65),
});

const GRAY: Palette = { top: "#94a3b8", left: "#64748b", right: "#475569", stroke: "#1e293b" };
const DEAD: Palette = { top: "#3b1d24", left: "#2a151b", right: "#1d0f13", stroke: "#7f1d1d" };

/** Shared isometric frame: `count` lanes running along x, producer wall behind them. */
function Frame({
  count, laneL, laneW, gap, maxZ, wall = "producers", label, children,
}: {
  count: number; laneL: number; laneW: number; gap: number; maxZ: number;
  wall?: string; label: string; children: (p: Proj, pitch: number) => React.ReactNode;
}) {
  const pitch = laneW + gap;
  const Ymax = count * pitch;
  const ox = Ymax * C + 60;
  const oy = maxZ + 40;
  const p = makeProj(ox, oy);
  const width = ox + (laneL + 60) * C + 150;
  const height = oy + (laneL + 60 + Ymax) * 0.5 + 24;
  return (
    <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full" role="img" aria-label={label}>
      <style>{isoStyles}</style>
      {wall && (
        <>
          <Box p={p} x={-34} y={-4} w={24} d={Ymax + 2} h={22} pal={PALETTE.violet} />
          <text
            x={p(-34, -4, 22)[0] + 4}
            y={p(-34, -4, 22)[1] - 12}
            fontSize={12}
            fontWeight={600}
            fill="#ede9fe"
            stroke="#080e19"
            strokeWidth={4}
            paintOrder="stroke"
            strokeLinejoin="round"
          >
            ▼ {wall}
          </text>
        </>
      )}
      {children(p, pitch)}
    </svg>
  );
}

/* ------------------------------------------------------------------ Lab 1 */

export type PartMsg = { id: number; user: string };

export function PartitionsScene({ logs, colors }: { logs: PartMsg[][]; colors: Record<string, string> }) {
  const CUBE = 12;
  const VISIBLE = 24;
  const laneL = CUBE * VISIBLE + 16;
  const laneW = 20;
  return (
    <Frame count={logs.length} laneL={laneL} laneW={laneW} gap={10} maxZ={24} label="Partitions with records">
      {(p, pitch) =>
        logs.map((log, i) => {
          const y = i * pitch;
          const shown = log.slice(-VISIBLE);
          const hidden = log.length - shown.length;
          const end = p(laneL + 6, y + laneW / 2, 0);
          return (
            <g key={i}>
              <Box p={p} x={0} y={y} w={laneL} d={laneW} h={4} pal={PALETTE.slab} />
              {shown.map((m, k) => (
                <g key={m.id} className="iso-drop">
                  <Box p={p} x={8 + k * CUBE} y={y + (laneW - 10) / 2} z={4} w={CUBE - 2} d={10} h={9} pal={palFor(colors[m.user] ?? "#38bdf8")} sw={0.8} />
                </g>
              ))}
              <text x={end[0] + 8} y={end[1] + 3} fontSize={10} fill="#94a3b8">
                P{i} · {log.length}
                {hidden > 0 ? ` (+${hidden} older)` : ""}
              </text>
            </g>
          );
        })
      }
    </Frame>
  );
}

/* ------------------------------------------------------------------ Lab 2 */

export function GroupsScene({
  owner, paused, lag, consumers, colorOf,
}: {
  owner: (number | null)[];
  paused: boolean[];
  lag: number[];
  consumers: number[];
  colorOf: (id: number) => string;
}) {
  const P = owner.length;
  const idle = consumers.filter((c) => !owner.includes(c));
  const lanes = P + (idle.length ? 1 : 0);
  const laneL = 190;
  const laneW = 22;
  const BLOCK = 15;
  const UNIT = 10;
  return (
    <Frame count={lanes} laneL={laneL} laneW={laneW} gap={10} maxZ={16 * 7 + 28} label="Consumer group assignment">
      {(p, pitch) => (
        <>
          {owner.map((o, i) => {
            const y = i * pitch;
            const blocks = Math.min(16, Math.ceil(lag[i] / UNIT - 0.25));
            const col = o === null ? null : colorOf(o);
            const tower = paused[i] ? GRAY : col ? palFor(col) : PALETTE.sky;
            const lbl = p(laneL + 34, y + laneW / 2, 0);
            return (
              <g key={i}>
                <Box p={p} x={0} y={y} w={laneL} d={laneW} h={4} pal={paused[i] ? DEAD : PALETTE.slab} />
                {Array.from({ length: blocks }, (_, k) => (
                  <g key={k} className="iso-drop">
                    <Box p={p} x={laneL - BLOCK - 8} y={y + (laneW - BLOCK) / 2} z={4 + k * 7} w={BLOCK} d={BLOCK} h={6.5} pal={tower} sw={0.9} />
                  </g>
                ))}
                {col && <Box p={p} x={laneL + 6} y={y + 3} w={18} d={laneW - 6} h={14} pal={palFor(col)} />}
                <text x={lbl[0] + 26} y={lbl[1] + 3} fontSize={10} fill="#94a3b8">
                  P{i} · {Math.round(lag[i])} · {o === null ? "unassigned" : `C${o}`}
                  {paused[i] ? " ⏸ rebalancing" : ""}
                </text>
              </g>
            );
          })}
          {idle.length > 0 && (() => {
            const y = P * pitch;
            const lbl = p(10, y + laneW / 2, 0);
            return (
              <g>
                <Box p={p} x={0} y={y} w={laneL} d={laneW} h={2} pal={DEAD} />
                {idle.map((c, k) => (
                  <Box key={c} p={p} x={10 + k * 26} y={y + 3} z={2} w={18} d={laneW - 6} h={12} pal={GRAY} />
                ))}
                <text x={lbl[0] + 230} y={lbl[1] + 40} fontSize={10} fill="#64748b">idle: {idle.map((c) => `C${c}`).join(", ")}</text>
              </g>
            );
          })()}
        </>
      )}
    </Frame>
  );
}

/* ------------------------------------------------------------------ Lab 3 */

export type ClusterView = {
  brokers: { alive: boolean; log: number[]; inIsr: boolean }[];
  statuses: string[]; // status per message id
  leader: number | null;
  rf: number;
};

export function ClusterScene({ brokers, statuses, leader, rf }: ClusterView) {
  const CUBE = 12;
  const VISIBLE = 22;
  const laneL = CUBE * VISIBLE + 16;
  const laneW = 26;
  return (
    <Frame count={brokers.length} laneL={laneL} laneW={laneW} gap={20} maxZ={30} label="Brokers and their logs">
      {(p, pitch) =>
        brokers.map((b, i) => {
          const y = i * pitch;
          const replica = i < rf;
          const shown = b.log.slice(-VISIBLE);
          const role = !b.alive ? "DOWN" : leader === i ? "LEADER" : !replica ? "no replica" : b.inIsr ? "follower · ISR" : "out of sync";
          const markPal = !b.alive ? DEAD : leader === i ? PALETTE.green : !replica ? PALETTE.slab : b.inIsr ? PALETTE.sky : PALETTE.amber;
          const lbl = p(laneL + 34, y + laneW / 2, 0);
          return (
            <g key={i} opacity={replica ? 1 : 0.55}>
              <Box p={p} x={0} y={y} w={laneL} d={laneW} h={4} pal={!b.alive ? DEAD : PALETTE.slab} />
              {shown.map((id, k) => {
                const st = statuses[id];
                const pal = !b.alive ? GRAY : st === "lost" ? PALETTE.red : st === "pending" ? PALETTE.amber : PALETTE.sky;
                return (
                  <g key={id} className="iso-drop">
                    <Box p={p} x={8 + k * CUBE} y={y + (laneW - 12) / 2} z={4} w={CUBE - 2} d={12} h={10} pal={pal} sw={0.8} />
                  </g>
                );
              })}
              <Box p={p} x={laneL + 6} y={y + 4} w={18} d={laneW - 8} h={leader === i && b.alive ? 24 : 12} pal={markPal} />
              <text x={lbl[0] + 26} y={lbl[1] + 3} fontSize={11} fill={b.alive ? "#cbd5e1" : "#f87171"}>
                Broker {i} · {role}
              </text>
            </g>
          );
        })
      }
    </Frame>
  );
}

/* ------------------------------------------------------------------ Offset reset */

export type OffsetRec = { st: "ok" | "bad" | "pending" | "skipped" | "lost"; dup: number };

export function OffsetScene({
  recs, logStart, pos, target,
}: {
  recs: OffsetRec[];
  logStart: number;
  pos: number; // committed offset
  target: number | null; // dry-run reset target
}) {
  const CUBE = 8;
  const MAX = 44;
  const laneL = MAX * CUBE + 24;
  const laneW = 22;
  const gap = 46;
  const halo = { stroke: "#080e19", strokeWidth: 4, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };
  const LOST: Palette = { top: "#450a0a", left: "#7f1d1d", right: "#450a0a", stroke: "#fca5a5" };

  return (
    <Frame count={2} laneL={laneL} laneW={laneW} gap={gap} maxZ={96} label="Kafka log, consumer offsets and sink table">
      {(p, pitch) => {
        const x = (k: number) => 10 + k * CUBE;
        const y0 = 0;
        const y1 = pitch;
        const marker = (k: number, z: number, text: string, color: string, pal: Palette) => {
          const [tx, ty] = p(x(k) + CUBE / 2, y0 + laneW / 2, z + 6);
          return (
            <g key={text}>
              <Box p={p} x={x(k) + 2} y={y0 + laneW / 2 - 1.5} z={4} w={3} d={3} h={z} pal={pal} sw={0.6} />
              <text x={tx} y={ty - 4} fontSize={11} fontWeight={700} textAnchor="middle" fill={color} {...halo}>
                {text}
              </text>
            </g>
          );
        };
        const lane0 = p(0, y0 + laneW + 4, 0);
        const lane1 = p(0, y1 + laneW + 4, 0);
        return (
          <>
            {/* lane 0: the Kafka partition log */}
            <Box p={p} x={0} y={y0} w={laneL} d={laneW} h={4} pal={PALETTE.slab} />
            {recs.map((r, i) => {
              if (i < logStart) return <Box key={i} p={p} x={x(i)} y={y0 + 5} z={4} w={CUBE - 1.5} d={laneW - 10} h={1} pal={GRAY} sw={0.4} />;
              const pal =
                r.st === "bad" ? PALETTE.red : r.st === "skipped" ? PALETTE.violet : r.st === "lost" ? LOST : i < pos ? PALETTE.sky : PALETTE.amber;
              return (
                <g key={i} className="iso-drop">
                  <Box p={p} x={x(i)} y={y0 + 4} z={4} w={CUBE - 1.5} d={laneW - 8} h={8} pal={pal} sw={0.7} />
                </g>
              );
            })}
            {marker(Math.min(pos, MAX), 34, `▼ group offset ${pos}`, "#86efac", PALETTE.green)}
            {marker(Math.min(logStart, MAX), 16, `log-start ${logStart}`, "#cbd5e1", { top: "#cbd5e1", left: "#94a3b8", right: "#64748b", stroke: "#1e293b" })}
            {marker(Math.min(recs.length, MAX), 16, `log-end ${recs.length}`, "#fcd34d", PALETTE.amber)}
            {target !== null && target !== pos && marker(Math.min(target, MAX), 58, `reset → ${target} (dry run)`, "#7dd3fc", PALETTE.sky)}
            <text x={lane0[0] + 6} y={lane0[1] + 28} fontSize={11} fill="#94a3b8" {...halo}>Kafka partition (one block per offset)</text>

            {/* lane 1: the sink table fed by the consumer */}
            <Box p={p} x={0} y={y1} w={laneL} d={laneW} h={4} pal={PALETTE.slab} />
            {recs.map((r, i) => {
              if (r.st === "pending") return null;
              if (r.st === "skipped" || r.st === "lost")
                return <Box key={i} p={p} x={x(i)} y={y1 + 4} z={4} w={CUBE - 1.5} d={laneW - 8} h={1.5} pal={PALETTE.red} sw={0.5} />;
              const base = r.st === "bad" ? PALETTE.red : PALETTE.green;
              return (
                <g key={i} className="iso-drop">
                  <Box p={p} x={x(i)} y={y1 + 4} z={4} w={CUBE - 1.5} d={laneW - 8} h={7} pal={base} sw={0.7} />
                  {r.dup > 0 &&
                    Array.from({ length: Math.min(r.dup, 3) }, (_, k) => (
                      <Box key={k} p={p} x={x(i)} y={y1 + 4} z={11 + k * 5} w={CUBE - 1.5} d={laneW - 8} h={4.5} pal={PALETTE.amber} sw={0.6} />
                    ))}
                </g>
              );
            })}
            <text x={lane1[0] + 6} y={lane1[1] + 28} fontSize={11} fill="#94a3b8" {...halo}>
              Sink table: green ok · red corrupt / gap · amber stack = applied twice
            </text>
          </>
        );
      }}
    </Frame>
  );
}
