import { NextRequest, NextResponse } from "next/server";
import { generateSpeech } from "@/lib/chat/tts";

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.text) return NextResponse.json({ error: "text is required" }, { status: 400 });

  try {
    const audio = await generateSpeech(String(body.text).slice(0, 2000));
    return new NextResponse(new Uint8Array(audio), { headers: { "Content-Type": "audio/mpeg" } });
  } catch (e) {
    // Not configured or failed — client falls back to browser speechSynthesis.
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 501 });
  }
}
