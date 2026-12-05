"use client";

import { useMemo } from "react";

export type AvatarState = "idle" | "listening" | "thinking" | "speaking";

const STATE_COPY: Record<AvatarState, string> = {
  idle: "Tap the mic to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

// Per-state accent color, layered on top of the base blue/violet palette
// used everywhere else in the app (hero glow, Content Studio, etc.) rather
// than introducing a new one.
const STATE_COLOR: Record<AvatarState, string> = {
  idle: "#8b5cf6", // violet-500
  listening: "#34d399", // emerald-400
  thinking: "#fbbf24", // amber-400
  speaking: "#a78bfa", // violet-400
};

// A deterministic scatter of small "circuit" nodes across the face, with a
// handful wired together by trace lines — seeded, not random, so it's
// stable across server/client renders.
function useCircuitNodes() {
  return useMemo(() => {
    const nodes: { x: number; y: number; r: number }[] = [];
    let seed = 7;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let i = 0; i < 46; i++) {
      const x = 40 + rand() * 120;
      const y = 30 + rand() * 170;
      nodes.push({ x, y, r: 0.8 + rand() * 1.1 });
    }
    const traces = [
      [0, 5], [5, 12], [12, 20], [3, 9], [9, 18], [18, 27], [27, 33],
      [2, 7], [7, 14], [14, 22], [22, 30], [1, 6], [6, 13], [13, 21],
      [15, 24], [24, 31], [31, 38], [8, 16], [16, 25], [25, 34], [34, 41],
    ];
    return { nodes, traces };
  }, []);
}

/** Adrien's avatar — a holographic, circuit-patterned head, state-reactive. */
export default function AdrienAvatar({ state }: { state: AvatarState }) {
  const { nodes, traces } = useCircuitNodes();
  const color = STATE_COLOR[state];
  const active = state === "listening" || state === "speaking" || state === "thinking";

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-56 h-64">
        {active && (
          <span
            className="absolute inset-0 rounded-full blur-2xl opacity-30 animate-pulse"
            style={{ background: color, animationDuration: state === "thinking" ? "1.8s" : "1.2s" }}
          />
        )}

        <svg viewBox="0 0 200 240" className="relative w-full h-full" style={{ filter: `drop-shadow(0 0 18px ${color}99)` }}>
          <defs>
            <linearGradient id="adrien-face-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0.05" />
            </linearGradient>
            <filter id="adrien-glow">
              <feGaussianBlur stdDeviation="1.1" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Head + shoulders silhouette */}
          <path
            d="M100 18
               C138 18 158 46 158 82
               C158 108 150 122 150 140
               C150 150 170 160 182 185
               L182 232 L18 232
               L18 185
               C30 160 50 150 50 140
               C50 122 42 108 42 82
               C42 46 62 18 100 18 Z"
            fill="url(#adrien-face-fill)"
            stroke={color}
            strokeWidth="1.4"
            strokeOpacity="0.85"
            filter="url(#adrien-glow)"
          />

          {/* Inner jaw/cheek contour line, for a bit of facial structure */}
          <path
            d="M62 95 C66 125 78 150 100 156 C122 150 134 125 138 95"
            fill="none"
            stroke={color}
            strokeWidth="0.8"
            strokeOpacity="0.5"
          />

          {/* Circuit trace lines connecting nodes */}
          {traces.map(([a, b], i) => {
            const n1 = nodes[a];
            const n2 = nodes[b];
            if (!n1 || !n2) return null;
            return (
              <line
                key={i}
                x1={n1.x}
                y1={n1.y}
                x2={n2.x}
                y2={n2.y}
                stroke={color}
                strokeWidth="0.5"
                strokeOpacity="0.35"
              />
            );
          })}

          {/* Circuit nodes */}
          {nodes.map((n, i) => (
            <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={color} opacity={0.5} />
          ))}

          {/* Eyes */}
          {[72, 128].map((cx, i) => (
            <circle
              key={i}
              cx={cx}
              cy={92}
              r={state === "thinking" ? 4 : 3.2}
              fill={color}
              className={state === "thinking" ? "animate-pulse" : ""}
              filter="url(#adrien-glow)"
            />
          ))}

          {/* Mouth */}
          {state === "speaking" ? (
            <g>
              {[0, 1, 2, 3, 4].map((i) => (
                <rect
                  key={i}
                  x={80 + i * 10}
                  y={128}
                  width="4"
                  height="10"
                  rx="2"
                  fill={color}
                  style={{ transformOrigin: `${82 + i * 10}px 133px`, animation: `adrien-talk 0.9s ease-in-out ${i * 0.1}s infinite` }}
                />
              ))}
            </g>
          ) : (
            <rect x="80" y="131" width="40" height="2.5" rx="1.25" fill={color} opacity="0.8" />
          )}
        </svg>
      </div>

      <div className="text-sm text-white/50">{STATE_COPY[state]}</div>

      <style jsx>{`
        @keyframes adrien-talk {
          0%, 100% { transform: scaleY(0.3); }
          50% { transform: scaleY(1); }
        }
      `}</style>
    </div>
  );
}
