"use client";



/**
 * Isometric SVG primitives. Same idea as a classic isometric engine:
 * project(x, y, z) -> [ox + (x - y) * cos30, oy + (x + y) * 0.5 - z]
 * Larger x + y means nearer to the viewer, so draw in ascending (x + y) order.
 */
const C = Math.cos(Math.PI / 6);

export type Proj = (x: number, y: number, z?: number) => [number, number];
export const makeProj =
  (ox: number, oy: number): Proj =>
  (x, y, z = 0) => [ox + (x - y) * C, oy + (x + y) * 0.5 - z];

export type Palette = { top: string; left: string; right: string; stroke: string };

export const PALETTE = {
  slab: { top: "#1e293b", left: "#172033", right: "#0f1829", stroke: "#334155" },
  sky: { top: "#bae6fd", left: "#7dd3fc", right: "#38bdf8", stroke: "#0c4a6e" },
  amber: { top: "#fde68a", left: "#fbbf24", right: "#d97706", stroke: "#78350f" },
  red: { top: "#fecaca", left: "#f87171", right: "#dc2626", stroke: "#7f1d1d" },
  green: { top: "#bbf7d0", left: "#4ade80", right: "#16a34a", stroke: "#14532d" },
  violet: { top: "#ddd6fe", left: "#a78bfa", right: "#7c3aed", stroke: "#3b0764" },
} satisfies Record<string, Palette>;

const pts = (a: [number, number][]) => a.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/** A box with its back-left-bottom corner at (x, y, z); w along x, d along y, h up. */
export function Box({
  p, x, y, z = 0, w, d, h, pal, sw = 1.2,
}: {
  p: Proj; x: number; y: number; z?: number; w: number; d: number; h: number; pal: Palette; sw?: number;
}) {
  const common = { stroke: pal.stroke, strokeWidth: sw, strokeLinejoin: "round" as const };
  return (
    <g>
      {/* left face: the y + d side, visible from the front-left */}
      <polygon points={pts([p(x, y + d, z), p(x + w, y + d, z), p(x + w, y + d, z + h), p(x, y + d, z + h)])} fill={pal.left} {...common} />
      {/* right face: the x + w side */}
      <polygon points={pts([p(x + w, y + d, z), p(x + w, y, z), p(x + w, y, z + h), p(x + w, y + d, z + h)])} fill={pal.right} {...common} />
      {/* top */}
      <polygon points={pts([p(x, y, z + h), p(x + w, y, z + h), p(x + w, y + d, z + h), p(x, y + d, z + h)])} fill={pal.top} {...common} />
    </g>
  );
}

export const isoStyles = `
@keyframes iso-drop { from { transform: translateY(-14px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }
@keyframes iso-flow {
  0% { transform: translate(0,0); opacity: 0 }
  12% { opacity: 1 }
  88% { opacity: 1 }
  100% { transform: translate(var(--dx), var(--dy)); opacity: 0 }
}
.iso-drop { animation: iso-drop .25s ease-out both }
.iso-flow { animation: iso-flow var(--dur, 1.8s) linear infinite }
.iso-flow-paused { animation-play-state: paused }
`;

/** ---------- Kafka lag scene: partitions as lanes, lag as stacked blocks ---------- */

const LANE_L = 190; // lane length (x)
const LANE_W = 24; // lane width (y)
const GAP = 10;
const BLOCK = 17;
const BLOCK_H = 7;
const MAX_BLOCKS = 16;
const LAG_PER_BLOCK = 100;

export function LagScene({
  lags, consumers, hotLane, shares, rate, severity, running,
}: {
  lags: number[];
  consumers: number; // active consumers (<= partitions)
  hotLane: number | null; // lane highlighted amber (skewed), or null
  shares: number[]; // fraction of traffic per lane
  rate: number;
  severity: number; // 0..1 of SLA
  running: boolean;
}) {
  const P = lags.length;
  const pitch = LANE_W + GAP;
  const Ymax = P * pitch;
  const maxZ = MAX_BLOCKS * BLOCK_H + 28;
  const ox = Ymax * C + 60;
  const oy = maxZ + 40;
  const p = makeProj(ox, oy);

  const width = ox + (LANE_L + 70) * C + 70;
  const height = oy + (LANE_L + 60 + Ymax) * 0.5 + 24;

  const dx = (LANE_L - 56) * C;
  const dy = (LANE_L - 56) * 0.5;

  const towerPal = severity > 0.75 ? PALETTE.red : PALETTE.sky;

  return (
    <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full" role="img" aria-label="Partition lag in isometric view">
      <style>{isoStyles}</style>

      {/* producer wall behind the lanes */}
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
        ▼ producers
      </text>

      {lags.map((lag, i) => {
        const y = i * pitch;
        const hot = hotLane === i;
        const blocks = Math.min(MAX_BLOCKS, Math.ceil(lag / LAG_PER_BLOCK - 0.25));
        const pal = hot ? PALETTE.amber : towerPal;
        const flowers = Math.min(6, Math.ceil((rate * (shares[i] ?? 0)) / 30));
        const consumer = i % Math.max(1, consumers);
        const hasConsumer = consumers > 0;
        const labelAt = p(LANE_L + 34, y + LANE_W / 2, 0);

        return (
          <g key={i}>
            <Box p={p} x={0} y={y} w={LANE_L} d={LANE_W} h={4} pal={PALETTE.slab} />

            {/* messages flowing along the lane */}
            {Array.from({ length: flowers }, (_, k) => {
              const [sx, sy] = p(12, y + LANE_W / 2 - 4, 4);
              return (
                <g key={k} transform={`translate(${sx} ${sy})`}>
                  <g
                    className={`iso-flow ${running ? "" : "iso-flow-paused"}`}
                    style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ["--dur" as string]: "1.8s", animationDelay: `${(-k * 1.8) / flowers}s` }}
                  >
                    <Box p={makeProj(0, 0)} x={0} y={0} w={8} d={8} h={8} pal={PALETTE.violet} sw={0.8} />
                  </g>
                </g>
              );
            })}

            {/* lag tower */}
            {Array.from({ length: blocks }, (_, k) => (
              <g key={k} className="iso-drop">
                <Box
                  p={p}
                  x={LANE_L - BLOCK - 8}
                  y={y + (LANE_W - BLOCK) / 2}
                  z={4 + k * BLOCK_H}
                  w={BLOCK}
                  d={BLOCK}
                  h={BLOCK_H - 0.5}
                  pal={pal}
                  sw={0.9}
                />
              </g>
            ))}

            {/* consumer cube at the end of the lane */}
            {hasConsumer && (
              <Box p={p} x={LANE_L + 6} y={y + 3} z={0} w={18} d={LANE_W - 6} h={14} pal={consumer < consumers ? PALETTE.green : PALETTE.slab} />
            )}
            <text x={labelAt[0] + 26} y={labelAt[1] + 3} fontSize={10} fill="#94a3b8">
              P{i} · {Math.round(lag)}
              {hasConsumer ? ` · C${consumer + 1}` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
