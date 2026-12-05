async function withTimeout<T>(fn: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timeout);
  }
}

function redisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url, token };
}

async function redisCommand(command: (string | number)[]): Promise<unknown> {
  const config = redisConfig();
  if (!config) throw new Error("no redis configured");
  const res = await withTimeout(
    (signal) =>
      fetch(config.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify(command),
        signal,
      }),
    8000
  );
  const json = await res.json();
  if (!res.ok) throw new Error(`Redis error: ${JSON.stringify(json)}`);
  return json.result;
}

export type MemoryNote = {
  id: string;
  text: string; // short summary of what was discussed, e.g. "Wants to launch a back-to-school campaign in August"
  relevantMonth?: number; // 1-12 — set when the conversation mentioned a specific future month
  createdAt: string;
  surfacedAt?: string; // last time this was brought back up in a greeting, so it doesn't repeat every single sign-in
};

// Same in-memory-fallback pattern as scheduler.ts/library.ts — not
// persistent across cold starts without Redis configured.
const memoryStore = new Map<string, MemoryNote>();

export function chatMemoryBackend(): "redis" | "memory" {
  return redisConfig() ? "redis" : "memory";
}

export async function listMemoryNotes(): Promise<MemoryNote[]> {
  if (!redisConfig()) {
    return [...memoryStore.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  const ids = (await redisCommand(["SMEMBERS", "chat:memory:index"])) as string[];
  if (!ids || ids.length === 0) return [];
  const notes = await Promise.all(
    ids.map(async (id) => {
      const raw = (await redisCommand(["GET", `chat:memory:${id}`])) as string | null;
      return raw ? (JSON.parse(raw) as MemoryNote) : null;
    })
  );
  return notes.filter((n): n is MemoryNote => n !== null).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveMemoryNote(note: MemoryNote): Promise<void> {
  if (!redisConfig()) {
    memoryStore.set(note.id, note);
    return;
  }
  await redisCommand(["SET", `chat:memory:${note.id}`, JSON.stringify(note)]);
  await redisCommand(["SADD", "chat:memory:index", note.id]);
}

export async function addMemoryNote(text: string, relevantMonth?: number): Promise<MemoryNote> {
  const note: MemoryNote = { id: crypto.randomUUID(), text, relevantMonth, createdAt: new Date().toISOString() };
  await saveMemoryNote(note);
  return note;
}

/**
 * Notes worth bringing up right now — their month is this month or next,
 * and they haven't been surfaced in the last 14 days (so Adrien mentions it
 * once, not on every single sign-in).
 */
export async function getNotesToSurface(): Promise<MemoryNote[]> {
  const notes = await listMemoryNotes();
  const now = new Date();
  const thisMonth = now.getMonth() + 1;
  const nextMonth = (thisMonth % 12) + 1;
  return notes.filter((n) => {
    if (!n.relevantMonth) return false;
    if (n.relevantMonth !== thisMonth && n.relevantMonth !== nextMonth) return false;
    if (n.surfacedAt && Date.now() - new Date(n.surfacedAt).getTime() < 14 * 86_400_000) return false;
    return true;
  });
}

export async function markNoteSurfaced(id: string): Promise<void> {
  const notes = await listMemoryNotes();
  const note = notes.find((n) => n.id === id);
  if (!note) return;
  note.surfacedAt = new Date().toISOString();
  await saveMemoryNote(note);
}
