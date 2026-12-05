const ELEVENLABS_VOICE_ID_DEFAULT = "onwK4e9ZLuTAKqWW03F9"; // "Daniel" — a commonly-used ElevenLabs voice with a non-US accent; swap via ELEVENLABS_VOICE_ID once you've picked an Australian voice from their library, since voice availability/IDs can change

async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Text-to-speech via ElevenLabs. Returns raw MP3 bytes. Requires
 * ELEVENLABS_API_KEY — without it, callers should fall back to the
 * browser's built-in speechSynthesis (free, works everywhere, but a
 * noticeably more robotic voice with no specific-accent guarantee).
 *
 * ELEVENLABS_VOICE_ID picks which voice — browse ElevenLabs' voice library
 * for one tagged Australian and set its ID here, since the "right" voice is
 * a taste call, not something to hardcode confidently.
 */
export async function generateSpeech(text: string): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error("ELEVENLABS_API_KEY is not set in this environment");
  const voiceId = process.env.ELEVENLABS_VOICE_ID || ELEVENLABS_VOICE_ID_DEFAULT;

  const res = await withTimeout(
    (signal) =>
      fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "xi-api-key": apiKey },
        body: JSON.stringify({ text, model_id: "eleven_turbo_v2_5", voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
        signal,
      }),
    30000
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`ElevenLabs error: HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}
