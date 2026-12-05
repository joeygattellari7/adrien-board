"use client";

import { useEffect, useRef, useState } from "react";
import AdrienAvatar, { AvatarState } from "./AdrienAvatar";

type TranscriptEntry = { role: "user" | "assistant"; text: string };

// The Web Speech API has no official TypeScript lib types and is only
// available (prefixed) in Chromium-based browsers today — Safari and
// Firefox don't support SpeechRecognition, so the mic button is hidden
// there and the text box is the only way in.
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: { transcript: string }[][] } & Record<string, unknown>) => void) | null;
  onerror: ((e: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function AdrienVoice() {
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [avatarState, setAvatarState] = useState<AvatarState>("idle");
  const [micSupported, setMicSupported] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [ttsMode, setTtsMode] = useState<"elevenlabs" | "browser" | null>(null);

  const rawMessagesRef = useRef<{ role: "user" | "assistant"; content: unknown }[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const elevenLabsAvailableRef = useRef<boolean | null>(null);

  useEffect(() => {
    const SpeechRecognitionCtor = (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (SpeechRecognitionCtor) {
      setMicSupported(true);
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = "en-AU";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognitionRef.current = recognition;
    }

    fetch("/api/chat/greeting")
      .then((r) => r.json())
      .then((data) => {
        setTranscript([{ role: "assistant", text: data.greeting }]);
        speak(data.greeting);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function speak(text: string) {
    setAvatarState("speaking");
    // Only probe the ElevenLabs endpoint once per page load — after the
    // first miss (no key configured), skip straight to the free browser
    // voice instead of a wasted network round-trip on every reply.
    if (elevenLabsAvailableRef.current !== false) {
      try {
        const res = await fetch("/api/chat/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (res.ok) {
          elevenLabsAvailableRef.current = true;
          setTtsMode("elevenlabs");
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => setAvatarState("idle");
          await audio.play();
          return;
        }
        elevenLabsAvailableRef.current = false;
      } catch {
        elevenLabsAvailableRef.current = false;
      }
    }
    setTtsMode("browser");
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      // Accent doesn't matter — just pick the best-sounding free voice
      // available. Browsers' own "enhanced"/network voices (often labeled
      // Google/Natural/Neural) sound far less robotic than the default.
      const best =
        voices.find((v) => /en-/i.test(v.lang) && /(google|natural|neural)/i.test(v.name)) ??
        voices.find((v) => /en-/i.test(v.lang) && v.localService === false) ??
        voices.find((v) => /en-/i.test(v.lang)) ??
        voices[0];
      if (best) utterance.voice = best;
      utterance.onend = () => setAvatarState("idle");
      window.speechSynthesis.speak(utterance);
    } else {
      setAvatarState("idle");
    }
  }

  async function sendMessage(text: string) {
    if (!text.trim()) return;
    setTranscript((prev) => [...prev, { role: "user", text }]);
    rawMessagesRef.current.push({ role: "user", content: text });
    setAvatarState("thinking");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: rawMessagesRef.current }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errorText = `Sorry, I hit a snag: ${data.error ?? "something went wrong"}.`;
        setTranscript((prev) => [...prev, { role: "assistant", text: errorText }]);
        speak(errorText);
        return;
      }
      rawMessagesRef.current = data.messages;
      setTranscript((prev) => [...prev, { role: "assistant", text: data.reply }]);
      speak(data.reply);
    } catch {
      const errorText = "Sorry, I couldn't reach the server just then — give it another go.";
      setTranscript((prev) => [...prev, { role: "assistant", text: errorText }]);
      speak(errorText);
    }
  }

  function toggleListening() {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    if (avatarState === "listening") {
      recognition.stop();
      return;
    }
    setAvatarState("listening");
    recognition.onresult = (e) => {
      const said = e.results[e.results.length - 1][0].transcript;
      sendMessage(said);
    };
    recognition.onerror = () => setAvatarState("idle");
    recognition.onend = () => {
      setAvatarState((s) => (s === "listening" ? "idle" : s));
    };
    recognition.start();
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = textInput;
    setTextInput("");
    sendMessage(text);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pb-8">
      <section className="rounded-2xl border-2 border-violet-500/25 bg-violet-950/10 p-6 md:p-8 shadow-sm flex flex-col items-center">
        <AdrienAvatar state={avatarState} />

        {micSupported ? (
          <button
            onClick={toggleListening}
            disabled={avatarState === "thinking" || avatarState === "speaking"}
            className={`mt-6 rounded-full w-16 h-16 flex items-center justify-center text-2xl transition disabled:opacity-40 ${
              avatarState === "listening" ? "bg-emerald-600" : "bg-white text-black"
            }`}
          >
            🎙️
          </button>
        ) : (
          <div className="mt-6 text-xs text-white/40 text-center max-w-xs">
            Voice input needs a Chromium-based browser (Chrome, Edge) — use the text box below here instead.
          </div>
        )}

        {ttsMode === "browser" && (
          <div className="mt-2 text-[10px] text-white/40">Using your browser's free built-in voice.</div>
        )}

        <div className="w-full mt-8 space-y-3 max-h-80 overflow-y-auto">
          {transcript.map((t, i) => (
            <div key={i} className={`text-sm ${t.role === "user" ? "text-right" : "text-left"}`}>
              <span className={`inline-block rounded-xl px-3 py-2 max-w-[85%] ${t.role === "user" ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                {t.text}
              </span>
            </div>
          ))}
        </div>

        <form onSubmit={handleTextSubmit} className="w-full mt-4 flex gap-2">
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type here instead…"
            className="flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm"
          />
          <button type="submit" className="rounded-lg bg-white text-black text-sm font-semibold px-4 py-2">
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
