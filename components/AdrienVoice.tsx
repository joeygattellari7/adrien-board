"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AdrienAvatar, { AvatarState } from "./AdrienAvatar";

type TranscriptEntry = { role: "user" | "assistant"; text: string };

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
  const [started, setStarted] = useState(false);
  const [levels, setLevels] = useState<number[] | undefined>(undefined);

  const rawMessagesRef = useRef<{ role: "user" | "assistant"; content: unknown }[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const elevenLabsAvailableRef = useRef<boolean | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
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

  function stopLevelLoop() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setLevels(undefined);
  }

  function startLevelLoop(audio: HTMLAudioElement) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      const source = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        setLevels(Array.from(data).map((v) => v / 255));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Web Audio API unavailable or blocked — the CSS fallback animation in
      // AdrienAvatar still conveys motion, just not truly amplitude-driven.
    }
  }

  async function speak(text: string) {
    setAvatarState("speaking");
    if (elevenLabsAvailableRef.current !== false) {
      try {
        const res = await fetch("/api/chat/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (res.ok) {
          elevenLabsAvailableRef.current = true;
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            setAvatarState("idle");
            stopLevelLoop();
          };
          await audio.play();
          startLevelLoop(audio);
          return;
        }
        elevenLabsAvailableRef.current = false;
      } catch {
        elevenLabsAvailableRef.current = false;
      }
    }
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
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
    setStarted(true);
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
    recognition.onend = () => setAvatarState((s) => (s === "listening" ? "idle" : s));
    recognition.start();
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = textInput;
    setTextInput("");
    sendMessage(text);
  }

  const micButton = micSupported && (
    <button
      onClick={toggleListening}
      disabled={avatarState === "thinking" || avatarState === "speaking"}
      className={`rounded-full flex items-center justify-center transition disabled:opacity-40 ${
        started ? "w-12 h-12 text-lg" : "w-16 h-16 text-2xl"
      } ${avatarState === "listening" ? "bg-emerald-600" : "bg-white text-black"}`}
    >
      🎙️
    </button>
  );

  if (!started) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-8 px-4 relative">
        <Link href="/dashboard" className="absolute top-5 left-5 text-xs text-white/25 hover:text-white/50 transition">
          Dashboard →
        </Link>
        <AdrienAvatar state={avatarState} levels={levels} />
        {micButton}
        {!micSupported && (
          <p className="text-xs text-white/30 text-center max-w-xs">
            Voice needs Chrome or Edge — type instead.
          </p>
        )}
        <form onSubmit={handleTextSubmit} className="w-full max-w-sm flex gap-2">
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type here…"
            className="flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm text-white"
          />
          <button type="submit" className="rounded-lg bg-white text-black text-sm font-semibold px-4 py-2">
            Send
          </button>
        </form>
      </div>
    );
  }

  // Once talking: Adrien drops to a corner, the conversation takes the floor.
  return (
    <div className="min-h-screen bg-black flex flex-col">
      <Link href="/dashboard" className="fixed top-5 left-5 z-10 text-xs text-white/25 hover:text-white/50 transition">
        Dashboard →
      </Link>
      <div className="fixed top-5 right-5 z-10">
        <AdrienAvatar state={avatarState} compact levels={levels} />
      </div>

      <div className="flex-1 max-w-2xl w-full mx-auto px-4 pt-8 pb-28 space-y-3 overflow-y-auto">
        {transcript.map((t, i) => (
          <div key={i} className={`text-sm ${t.role === "user" ? "text-right" : "text-left"}`}>
            <span className={`inline-block rounded-xl px-3.5 py-2 max-w-[85%] ${t.role === "user" ? "bg-white text-black" : "bg-white/10 text-white"}`}>
              {t.text}
            </span>
          </div>
        ))}
      </div>

      <div className="fixed bottom-0 inset-x-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-6 pb-5 px-4">
        <form onSubmit={handleTextSubmit} className="max-w-2xl mx-auto flex items-center gap-2">
          {micButton}
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Or type here…"
            className="flex-1 rounded-lg border border-white/15 bg-transparent px-3 py-2 text-sm text-white"
          />
          <button type="submit" className="rounded-lg bg-white text-black text-sm font-semibold px-4 py-2">
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
