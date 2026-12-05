"use client";

export type AvatarState = "idle" | "listening" | "thinking" | "speaking";

const STATE_COPY: Record<AvatarState, string> = {
  idle: "Tap the mic to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

const STATE_COLOR: Record<AvatarState, string> = {
  idle: "rgba(139,92,246,0.55)", // violet-500
  listening: "rgba(52,211,153,0.6)", // emerald-400
  thinking: "rgba(251,191,36,0.6)", // amber-400
  speaking: "rgba(167,139,250,0.75)", // violet-400
};

/** Adrien's face — your reference photo, with a state-reactive glow ring. No attempt to fake lip-sync on a photo; the ring/label carry the state instead. */
export default function AdrienAvatar({ state, compact = false }: { state: AvatarState; compact?: boolean }) {
  const color = STATE_COLOR[state];
  const active = state !== "idle";
  const size = compact ? 72 : 240;

  return (
    <div className={`flex flex-col items-center ${compact ? "gap-1.5" : "gap-4"}`}>
      <div className="relative" style={{ width: size, height: size }}>
        {active && (
          <span
            className="absolute inset-0 rounded-full blur-xl animate-pulse"
            style={{ background: color, animationDuration: state === "thinking" ? "1.8s" : "1.1s" }}
          />
        )}
        <div
          className="absolute inset-0 rounded-full overflow-hidden transition-shadow duration-500"
          style={{ boxShadow: `0 0 ${compact ? 18 : 40}px ${color}, 0 0 ${compact ? 4 : 10}px ${color}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/adrien/adrien-face.jpg" alt="Adrien" className="w-full h-full object-cover" />
        </div>
      </div>
      {!compact && <div className="text-sm text-white/50">{STATE_COPY[state]}</div>}
    </div>
  );
}
