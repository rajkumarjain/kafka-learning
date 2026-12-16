"use client";
import { Box, PALETTE, isoStyles, makeProj } from "./kafka/iso";

const C = Math.cos(Math.PI / 6);
const LANES = [0, 1, 2];
const Y0 = 74;
const PITCH = 50;
const X_BROKER = 140;
const X_CONSUMER = 290;

/** Isometric overview: producers -> brokers (partitioned, replicated) -> consumer group, plus KRaft controllers. */
export function ArchitectureDiagram() {
  const Ymax = Y0 + LANES.length * PITCH;
  const ox = Ymax * C + 40;
  const oy = 90;
  const p = makeProj(ox, oy);
  const width = ox + (X_CONSUMER + 80) * C + 110;
  const height = oy + (X_CONSUMER + 80 + Ymax) * 0.5 + 20;

  const flow = (x: number, y: number, len: number, k: number) => {
    const [sx, sy] = p(x, y, 6);
    return (
      <g key={`${x}-${y}-${k}`} transform={`translate(${sx} ${sy})`}>
        <g
          className="iso-flow"
          style={{
            ["--dx" as string]: `${len * C}px`,
            ["--dy" as string]: `${len * 0.5}px`,
            ["--dur" as string]: "2.4s",
            animationDelay: `${-k * 1.2}s`,
          }}
        >
          <Box p={makeProj(0, 0)} x={0} y={0} w={7} d={7} h={7} pal={PALETTE.violet} sw={0.7} />
        </g>
      </g>
    );
  };

  const label = (x: number, y: number, z: number, text: string, anchor: "start" | "middle" = "middle") => {
    const [lx, ly] = p(x, y, z);
    return (
      <text x={lx} y={ly} fontSize={12} fill="#cbd5e1" textAnchor={anchor}>
        {text}
      </text>
    );
  };

  return (
    <svg viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} className="w-full" role="img" aria-label="Kafka architecture: producers, brokers, consumers and controllers">
      <style>{isoStyles}</style>

      {/* KRaft controller quorum, behind the brokers */}
      <Box p={p} x={X_BROKER} y={0} w={60} d={34} h={16} pal={PALETTE.amber} />
      {label(X_BROKER + 70, 6, 6, "KRaft controllers (metadata quorum)", "start")}

      {LANES.map((i) => {
        const y = Y0 + i * PITCH;
        const [a1, a2] = [p(34, y + 15, 3), p(X_BROKER, y + 17, 3)];
        const [b1, b2] = [p(X_BROKER + 60, y + 17, 3), p(X_CONSUMER, y + 15, 3)];
        return (
          <g key={i}>
            <line x1={a1[0]} y1={a1[1]} x2={a2[0]} y2={a2[1]} stroke="#475569" strokeDasharray="4 4" />
            <line x1={b1[0]} y1={b1[1]} x2={b2[0]} y2={b2[1]} stroke="#475569" strokeDasharray="4 4" />
            {[0, 1].map((k) => flow(36, y + 11, X_BROKER - 40, k))}
            {[0, 1].map((k) => flow(X_BROKER + 62, y + 13, X_CONSUMER - X_BROKER - 66, k))}

            <Box p={p} x={0} y={y} w={30} d={30} h={22} pal={PALETTE.violet} />
            <Box p={p} x={X_BROKER} y={y} w={60} d={34} h={30} pal={PALETTE.sky} />
            {/* partition slabs on top of each broker */}
            {[0, 1, 2].map((k) => (
              <Box key={k} p={p} x={X_BROKER + 6 + k * 17} y={y + 8} z={30} w={13} d={18} h={5} pal={k === 0 ? PALETTE.green : PALETTE.amber} sw={0.7} />
            ))}
            <Box p={p} x={X_CONSUMER} y={y} w={30} d={30} h={22} pal={PALETTE.green} />
            {label(X_BROKER + 66, y + 44, 0, `Broker ${i + 1}`, "start")}
          </g>
        );
      })}

      {label(15, Y0 - 12, 34, "Producers")}
      {label(X_BROKER + 30, Y0 - 12, 56, "Brokers (leader green, replicas amber)")}
      {label(X_CONSUMER + 15, Y0 - 12, 34, "Consumer group")}
    </svg>
  );
}
