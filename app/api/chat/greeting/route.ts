import { NextResponse } from "next/server";
import { getNotesToSurface, markNoteSurfaced } from "@/lib/chat/memory";

export async function GET() {
  const notes = await getNotesToSurface();
  await Promise.all(notes.map((n) => markNoteSurfaced(n.id)));

  let greeting = "G'day! What can I help you with today — a performance check, building a campaign, or planning out some content?";
  if (notes.length > 0) {
    const callbacks = notes.map((n) => n.text.charAt(0).toLowerCase() + n.text.slice(1)).join(", and ");
    greeting = `G'day! Before we start — last time we spoke, you mentioned ${callbacks}. Want to pick that up, or is there something else on today?`;
  }

  return NextResponse.json({ greeting, recalledNotes: notes });
}
