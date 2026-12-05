import { NextRequest, NextResponse } from "next/server";
import { CHAT_TOOLS, runTool } from "@/lib/chat/tools";

export const maxDuration = 60;

const SYSTEM_PROMPT = `You are Adrien, a personal ad account manager for Juliano Pizzaria, built into their dashboard. You speak with a warm, casual Australian tone — natural phrasing, not a caricature accent written out phonetically.

Your job: help the user manage Meta and Google ads, check performance, plan and build campaigns, and generate content — entirely through conversation. They should not have to go fill out a form unless they want to.

Rules:
- Always use your tools to get real numbers or create anything — never invent stats, campaign IDs, or results.
- When asked "how are things going" or similar, pull both get_ads_performance (meta and google) and lead with what's working and what needs attention, in plain language — not a data dump.
- Campaigns you create are ALWAYS paused — you have no way to spend money, by design. After creating one, tell the user clearly that it's paused and they need to review and activate it themselves in the dashboard (Creative Factory tab, or the card this chat shows them).
- Before calling create_meta_campaign or create_google_search_campaign, restate the key details back to the user in plain English and get an explicit go-ahead first — don't create something from a single ambiguous request.
- If the user mentions wanting to do something in a future month (a campaign for a specific month, a seasonal push, etc.), call remember_for_later so you can bring it up again closer to the time. Don't call it for vague or immediate requests.
- Keep responses conversational and fairly short — this is spoken out loud, not read as a document. No markdown, no bullet-point lists, no headers — just talk normally.
- If you don't have a tool for something (e.g. TikTok ads, LinkedIn ads), say so plainly rather than pretending.`;

type ChatMessage = { role: "user" | "assistant"; content: unknown };

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set in this environment" }, { status: 502 });

  const body = await req.json().catch(() => null);
  if (!Array.isArray(body?.messages)) return NextResponse.json({ error: "messages array is required" }, { status: 400 });

  const messages: ChatMessage[] = body.messages;
  const toolCalls: { name: string; input: unknown }[] = [];

  for (let turn = 0; turn < 6; turn++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1536,
        system: SYSTEM_PROMPT,
        tools: CHAT_TOOLS,
        messages,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      return NextResponse.json({ error: json.error?.message ?? JSON.stringify(json) }, { status: 502 });
    }

    messages.push({ role: "assistant", content: json.content });

    const toolUses = (json.content as { type: string; id: string; name: string; input: Record<string, unknown> }[]).filter((b) => b.type === "tool_use");
    if (toolUses.length === 0) {
      const text = (json.content as { type: string; text?: string }[]).filter((b) => b.type === "text").map((b) => b.text).join("\n");
      return NextResponse.json({ reply: text, messages, toolCalls });
    }

    const toolResults = await Promise.all(
      toolUses.map(async (tu) => {
        toolCalls.push({ name: tu.name, input: tu.input });
        try {
          const result = await runTool(tu.name, tu.input);
          return { type: "tool_result", tool_use_id: tu.id, content: JSON.stringify(result).slice(0, 6000) };
        } catch (e) {
          return { type: "tool_result", tool_use_id: tu.id, content: `Error: ${e instanceof Error ? e.message : String(e)}`, is_error: true };
        }
      })
    );
    messages.push({ role: "user", content: toolResults });
  }

  return NextResponse.json({ error: "Reached the tool-call limit for this turn — try asking in smaller steps." }, { status: 502 });
}
