"use client";

export type AvatarState = "idle" | "listening" | "thinking" | "speaking";

const STATE_COPY: Record<AvatarState, string> = {
  idle: "Tap the mic to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

const STATE_COLOR: Record<AvatarState, string> = {
  idle: "rgba(139,92,246,0.55)",
  listening: "rgba(52,211,153,0.6)",
  thinking: "rgba(251,191,36,0.6)",
  speaking: "rgba(167,139,250,0.75)",
};

const BAR_COUNT = 28;

/**
 * Adrien's face — the reference photo inside a ring of bars that actually
 * move: driven by real playback amplitude when `levels` is supplied (the
 * ElevenLabs audio path), falling back to a CSS-animated loop so it never
 * just sits there as a flat, static picture even on the browser-TTS path
 * (which can't expose amplitude data).
 */
export default function AdrienAvatar({ state, compact = false, levels }: { state: AvatarState; compact?: boolean; levels?: number[] }) {
  const color = STATE_COLOR[state];
  const active = state !== "idle";
  const size = compact ? 72 : 240;
  const ringSize = size * 1.3;
  const animated = state === "listening" || state === "speaking";

  return (
    <div className={`flex flex-col items-center ${compact ? "gap-1.5" : "gap-4"}`}>
      <div className="relative" style={{ width: ringSize, height: ringSize }}>
        {/* Reactive bar ring */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" style={{ transform: "rotate(-90deg)" }}>
          {Array.from({ length: BAR_COUNT }).map((_, i) => {
            const angle = (i / BAR_COUNT) * 360;
            const level = levels?.[i % (levels.length || 1)] ?? 0;
            const baseLen = animated ? 4 + level * 10 : 2.5;
            const radius = 46;
            const rad = (angle * Math.PI) / 180;
            const x1 = 50 + radius * Math.cos(rad);
            const y1 = 50 + radius * Math.sin(rad);
            const x2 = 50 + (radius + baseLen) * Math.cos(rad);
            const y2 = 50 + (radius + baseLen) * Math.sin(rad);
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={color}
                strokeWidth="2"
                strokeLinecap="round"
                opacity={animated ? 0.55 + level * 0.45 : 0.3}
                style={
                  !levels && animated
                    ? { animation: `adrien-bar-opacity 0.8s ease-in-out ${(i % 7) * 0.08}s infinite` }
                    : undefined
                }
              />
            );
          })}
        </svg>

        {active && (
          <span
            className="absolute inset-0 m-auto rounded-full blur-xl animate-pulse"
            style={{ width: size, height: size, background: color, animationDuration: state === "thinking" ? "1.8s" : "1.1s" }}
          />
        )}

        <div
          className="absolute inset-0 m-auto rounded-full overflow-hidden transition-shadow duration-500"
          style={{ width: size, height: size, boxShadow: `0 0 ${compact ? 18 : 40}px ${color}, 0 0 ${compact ? 4 : 10}px ${color}` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/adrien/adrien-face.jpg" alt="Adrien" className="w-full h-full object-cover" />
        </div>
      </div>
      {!compact && <div className="text-sm text-white/50">{STATE_COPY[state]}</div>}

      <style jsx>{`
        @keyframes adrien-bar-opacity {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 1; }
        }
      `}</style>
    </div>
  );
}
