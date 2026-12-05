"use client";

export type AvatarState = "idle" | "listening" | "thinking" | "speaking";

const STATE_COPY: Record<AvatarState, string> = {
  idle: "Tap the mic to talk",
  listening: "Listening…",
  thinking: "Thinking…",
  speaking: "Speaking…",
};

/** A simple animated "robotic head" for Adrien — geometric, not photorealistic, state-driven via CSS. */
export default function AdrienAvatar({ state }: { state: AvatarState }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className={`relative w-40 h-40 rounded-[2.5rem] border-2 flex items-center justify-center transition-colors duration-500 ${
          state === "listening"
            ? "border-emerald-400 bg-emerald-500/10 shadow-[0_0_60px_-10px_rgba(52,211,153,0.6)]"
            : state === "thinking"
              ? "border-amber-400 bg-amber-500/10 shadow-[0_0_60px_-10px_rgba(251,191,36,0.6)]"
              : state === "speaking"
                ? "border-violet-400 bg-violet-500/10 shadow-[0_0_60px_-10px_rgba(167,139,250,0.7)]"
                : "border-white/15 bg-white/[0.04]"
        }`}
      >
        {/* Outer pulse ring, only while listening/speaking */}
        {(state === "listening" || state === "speaking") && (
          <span
            className={`absolute inset-0 rounded-[2.5rem] animate-ping opacity-20 ${state === "listening" ? "bg-emerald-400" : "bg-violet-400"}`}
            style={{ animationDuration: "1.6s" }}
          />
        )}

        {/* Eyes */}
        <div className="flex gap-6 absolute top-12">
          {[0, 1].map((i) => (
            <span
              key={i}
              className={`block w-3 h-3 rounded-full transition-all duration-300 ${
                state === "thinking" ? "animate-pulse" : ""
              } ${
                state === "listening" ? "bg-emerald-400" : state === "thinking" ? "bg-amber-400" : state === "speaking" ? "bg-violet-400" : "bg-white/40"
              }`}
            />
          ))}
        </div>

        {/* Mouth — a bar that "talks" while speaking, flat otherwise */}
        <div className="absolute bottom-11">
          {state === "speaking" ? (
            <div className="flex items-end gap-1 h-4">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-violet-400"
                  style={{
                    height: "100%",
                    animation: `adrien-talk 0.9s ease-in-out ${i * 0.1}s infinite`,
                  }}
                />
              ))}
            </div>
          ) : (
            <span className={`block w-10 h-1 rounded-full ${state === "listening" ? "bg-emerald-400" : "bg-white/30"}`} />
          )}
        </div>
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
