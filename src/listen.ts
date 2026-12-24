// The few moments of a rendered video a person should hear, and what they said about them. Nobody but a person can say
// whether a sound fits, so the numbers only choose where to listen. Answers are kept in .sfx/listen.json and as lines in
// TASTE.md, which agents read before planning the next video.
import fs from "node:fs";
import path from "node:path";
import { check, type PlacedSound } from "./check.ts";
import { isFile, show, stamp, UserError, writeAtomic } from "./files.ts";
import type { Project } from "./project.ts";

/** What a listener can say about one sound. */
export const SFX_VERDICTS = {
  fits: "Fits",
  "too-loud": "Too loud",
  "too-quiet": "Too quiet",
  "wrong-sound": "Wrong sound",
  "off-time": "Off time",
  "not-needed": "Not needed",
} as const;
export type SfxVerdict = keyof typeof SFX_VERDICTS;

export const isSfxVerdict = (value: unknown): value is SfxVerdict => typeof value === "string" && Object.hasOwn(SFX_VERDICTS, value);

/** Seconds played before and after a moment: enough to hear it in its place. */
export const LISTEN_AROUND = 1.5;

export interface ListenMoment {
  id: number;
  at_s: number;
  sounds: string[];
  event: string;
  question: string;
  verdict: { value: SfxVerdict; note: string | null; by: string; at: string } | null;
}

export interface ListenList {
  /** Size and time of the video the list was made for: a new render needs new ears. */
  video: string;
  created_at: string;
  moments: ListenMoment[];
}

const MOST = 5;
const MAX_NOTE = 500;
const listFile = (p: Project) => path.join(p.state, "listen.json");

const videoId = (file: string) => {
  const s = fs.statSync(file);
  return `${s.size}-${Math.round(s.mtimeMs)}`;
};

/** At most five moments, the least certain first, returned in film order. Sounds that peak together are one moment. */
export function pickMoments(placed: PlacedSound[]): Omit<ListenMoment, "verdict">[] {
  const groups: PlacedSound[][] = [];
  for (const p of [...placed].sort((a, b) => a.lands - b.lands)) {
    const last = groups.at(-1);
    if (last && p.lands - last[0].lands <= 0.25) last.push(p);
    else groups.push([p]);
  }
  if (!groups.length) return [];
  const loudness = (g: PlacedSound[]) => Math.max(...g.map((p) => p.level));
  const loudest = groups.reduce((a, b) => (loudness(b) > loudness(a) ? b : a));
  const seen = new Set<string>();
  const ranked = groups.map((g) => {
    const fresh = g.some((p) => !seen.has(p.sound));
    for (const p of g) seen.add(p.sound);
    const [rank, question] =
      g.some((p) => p.covered) ? [0, "Can you hear it at all?"]
      : g === loudest ? [1, "Is it too loud for this moment?"]
      : g === groups[0] ? [2, "Is it the right way to start?"]
      : g === groups.at(-1) ? [3, "Does it round off the film?"]
      : [fresh ? 4 : 5, "Does this sound fit what you see?"];
    return { g, rank, question } as { g: PlacedSound[]; rank: number; question: string };
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.g[0].lands - b.g[0].lands)
    .slice(0, MOST)
    .sort((a, b) => a.g[0].lands - b.g[0].lands)
    .map(({ g, question }, i) => ({ id: i + 1, at_s: Number(g[0].lands.toFixed(2)), sounds: [...new Set(g.map((p) => p.sound))], event: [...new Set(g.map((p) => p.event).filter(Boolean))].join(" + "), question }));
}

/** The saved list, keeping only what has the expected shape: the file sits in the workspace, where anything can write. */
function parse(file: string): ListenList | null {
  if (!isFile(file)) return null;
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<ListenList> | null;
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const moments = (Array.isArray(raw?.moments) ? raw.moments : [])
    .filter((m) => m && Number.isInteger(m.id) && Number.isFinite(m.at_s) && m.at_s >= 0 && Array.isArray(m.sounds))
    .slice(0, MOST)
    .map((m) => ({
      id: m.id, at_s: m.at_s, sounds: m.sounds.map(text).filter(Boolean), event: text(m.event), question: text(m.question),
      verdict: m.verdict && isSfxVerdict(m.verdict.value) ? { value: m.verdict.value, note: text(m.verdict.note) || null, by: text(m.verdict.by), at: text(m.verdict.at) } : null,
    }));
  return moments.length ? { video: text(raw?.video), created_at: text(raw?.created_at), moments } : null;
}

/** The list for the current video, or null; `outdated` when there is one for an earlier render. */
export function readList(p: Project): { list: ListenList | null; outdated: boolean } {
  let list: ListenList | null = null;
  try {
    list = parse(listFile(p));
  } catch {
    /* not JSON: as if there were none */
  }
  const current = list !== null && p.video !== null && list.video === videoId(p.video);
  return { list: current ? list : null, outdated: list !== null && !current };
}

/** The list for the current video: the one that exists, with its answers, or a new one after a render. */
export async function listen(p: Project, opts: { library?: string } = {}): Promise<{ list: ListenList; warnings: string[] }> {
  if (!p.video) throw new UserError("No rendered video found; render the project first, or name the file with --video.");
  const existing = readList(p).list;
  if (existing) return { list: existing, warnings: [] };

  const video = videoId(p.video);
  const result = await check(p, opts);
  const moments = pickMoments(result.placed).map((m) => ({ ...m, verdict: null }));
  if (!moments.length) throw new UserError("No planned sound is placed in this video, so there is nothing to listen to.");
  const list: ListenList = { video, created_at: stamp(), moments };
  writeAtomic(listFile(p), JSON.stringify(list, null, 2) + "\n");
  const newer = fs.statSync(p.index).mtimeMs > fs.statSync(p.video).mtimeMs;
  return {
    list,
    warnings: [
      ...(newer ? ["Warning: the project changed after this video was rendered; the video may not have the sounds listed here."] : []),
      ...(result.ok ? [] : ["Warning: `motionmind-sfx check` still finds problems; fix those before asking anyone to listen."]),
    ],
  };
}

export function formatList(p: Project, list: ListenList): string[] {
  const open = list.moments.filter((m) => !m.verdict).length;
  return [
    `${show(p.video!)}: ${list.moments.length} moments to listen to, ${open ? `${open} not rated yet` : "all rated"}`,
    ...list.moments.map((m) => `  #${m.id}  ${m.at_s.toFixed(2)} s · ${m.sounds.join(" + ")}${m.event ? ` · ${m.event}` : ""}  ${m.verdict ? `→ ${SFX_VERDICTS[m.verdict.value]}${m.verdict.note ? ` "${m.verdict.note}"` : ""} (${m.verdict.by})` : `· ${m.question}`}`),
    ...(open ? ["Rate them in the browser with `motionmind-sfx ui <project>`, or pass on what the listener says with `motionmind-sfx rate`."] : []),
  ];
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Put `line` under the feedback rules of TASTE.md, replacing the line that starts with `key`. */
function writeTaste(file: string, name: string, key: string, line: string) {
  const lines = (isFile(file) ? fs.readFileSync(file, "utf8") : `# TASTE – ${name}\n`).split("\n");
  const old = lines.findIndex((l) => l.startsWith(key));
  if (old >= 0) lines[old] = line;
  else {
    let head = lines.findIndex((l) => /^##\s.*feedback rules/i.test(l));
    if (head < 0) {
      while (lines.length && !lines.at(-1)!.trim()) lines.pop();
      head = lines.push("", "## Feedback rules (append-only)", "") - 2;
    }
    let end = lines.findIndex((l, i) => i > head && /^#{1,2}\s/.test(l));
    if (end < 0) end = lines.length;
    // After the section's last line of text; the template's empty bullet is a placeholder.
    while (end > head + 1 && /^\s*-?\s*$/.test(lines[end - 1])) lines.splice(--end, 1);
    lines.splice(end, 0, line, "");
  }
  writeAtomic(file, lines.join("\n"));
}

/** Save one answer. Synchronous from read to write, so two answers in the same process cannot overwrite each other. */
export function rate(p: Project, r: { id: number; verdict: SfxVerdict; note?: string; by?: string }): ListenMoment {
  if (!isSfxVerdict(r.verdict)) throw new UserError(`Unknown verdict: ${r.verdict} (${Object.keys(SFX_VERDICTS).join(" | ")})`);
  const note = oneLine(r.note ?? "") || null;
  if (note && note.length > MAX_NOTE) throw new UserError(`Note is longer than ${MAX_NOTE} characters.`);
  const by = oneLine(r.by ?? "").slice(0, 60) || "listener";
  const { list, outdated } = readList(p);
  if (!list) throw new UserError(outdated ? "The video was rendered again after this list was made; run `motionmind-sfx listen` for a new one." : "No listening list yet; run `motionmind-sfx listen` first.");
  const m = list.moments.find((x) => x.id === r.id);
  if (!m) throw new UserError(`No moment #${r.id}; this video has #1 to #${list.moments.length}.`);
  m.verdict = { value: r.verdict, note, by, at: stamp() };
  writeAtomic(listFile(p), JSON.stringify(list, null, 2) + "\n");
  const key = oneLine(`- SFX ${p.label} · ${m.at_s.toFixed(2)} s · ${m.sounds.join(" + ")} ·`);
  writeTaste(p.taste, p.label, key, `${key} ${oneLine(m.event) || "no event given"}: **${SFX_VERDICTS[r.verdict].toLowerCase()}**${note ? ` "${note}"` : ""} (${by}, ${m.verdict.at.slice(0, 10)})`);
  return m;
}
