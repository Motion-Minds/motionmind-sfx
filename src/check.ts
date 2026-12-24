// `motionmind-sfx check`: compare the approved SFX plan with the <audio> clips of a video project, before rendering, and
// show the picture around each planned time (`--frames`), because a plan can name the wrong moment.
// It measures; it does not listen. Problems are things that are wrong on paper, notes are for a person's ear.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDir, isFile, show, UserError } from "./files.ts";
import { frameChanges, frameSheet } from "./frames.ts";
import { durationOf, snapshot } from "./hyperframes.ts";
import { BUNDLED, libraryDir, loadCatalog } from "./library.ts";
import { measureHit, stretchLufs, toLufs, toPower } from "./loudness.ts";
import type { Project } from "./project.ts";

/** A hit may land this far (seconds) from its planned time: about two frames at 30 fps. */
const TOLERANCE = 0.06;
/** Hits closer than this are layers of one moment. */
const ONE_MOMENT = 0.25;
/** An effect may be this far (dB) from its planned level. */
const LEVEL_TOLERANCE = 3;
/** Seconds around a planned time that `--frames` shows; the middle one is the planned time itself. */
const AROUND = [-0.5, -0.25, -0.1, 0, 0.1, 0.25, 0.5];
/** Mean change between two frames (0–255) below which the picture counts as still. */
const STILL = 0.3;
/** An effect this far (dB) under the music at its moment is probably not heard. */
const COVERED = -15;
/** Moments in any 10 s above which a film sounds busy: under music or a voice, and with effects alone. */
const BUSY = { led: 5, alone: 16 };

export interface PlanRow {
  time: number;
  event: string;
  /** File name without folder and extension; null for a moment that stays silent on purpose. */
  sound: string | null;
  /** dB against the music; with effects alone only the differences between rows count. Null when not given. */
  level: number | null;
}

export interface Clip {
  id: string;
  src: string;
  /** Null when the composition gives something other than a number of seconds. */
  start: number | null;
  duration: number | null;
  mediaStart: number;
  volume: number;
}

/** A planned sound that was found in the video. */
export interface PlacedSound {
  sound: string;
  event: string;
  /** Film time of its loudest moment, and its loudness there with its volume applied. */
  lands: number;
  level: number;
  /** Probably hidden under the music. */
  covered: boolean;
}

const stem = (file: string) => path.posix.basename(file.trim().replaceAll("\\", "/")).replace(/\.[a-z0-9]+$/i, "").toLowerCase();
const SILENT = /^(|-+|–|—|silen(ce|t)|none|hening)$/i;

/** Rows of the first Markdown table with a Time and a Sound column. */
export function parsePlan(text: string): PlanRow[] {
  const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.replace(/[`*]/g, "").trim());
  const lines = text.split(/\r?\n/);
  const head = lines.findIndex((l) => l.trim().startsWith("|") && ["time", "sound"].every((h) => cells(l).some((c) => c.toLowerCase() === h)));
  if (head < 0) throw new UserError("The SFX plan has no table with the columns Time and Sound.");
  const names = cells(lines[head]).map((c) => c.toLowerCase());
  const col = (row: string[], name: string) => row[names.indexOf(name)] ?? "";
  const rows: PlanRow[] = [];
  for (const line of lines.slice(head + 2)) {
    if (!line.trim().startsWith("|")) break;
    const row = cells(line);
    const time = /^\d+(\.\d+)?(?=\s*s?$)/.exec(col(row, "time"))?.[0];
    if (time === undefined) throw new UserError(`SFX plan: Time must be one number of seconds, got '${col(row, "time")}'.`);
    const sound = col(row, "sound");
    const level = col(row, "level").replace(/[−–]/, "-");
    if (level && !/^[+-]?\d+(\.\d+)?(\s*dB)?$/i.test(level)) throw new UserError(`SFX plan: Level must be one number of dB, got '${col(row, "level")}'.`);
    rows.push({ time: Number(time), event: col(row, "event"), sound: SILENT.test(sound) ? null : stem(sound), level: level ? Number.parseFloat(level) : null });
  }
  return rows;
}

/** The <audio> clips of a composition file. */
export function parseClips(html: string): Clip[] {
  return [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<audio\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)].map(([, tag]) => {
    const attr = (name: string) => {
      const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
      return m ? m[1] ?? m[2] ?? m[3] : undefined;
    };
    const seconds = (name: string, missing: number | null) => {
      const value = attr(name)?.trim();
      return value === undefined ? missing : value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
    };
    return {
      id: attr("id") ?? "(no id)",
      src: attr("src") ?? "",
      start: seconds("data-start", 0),
      duration: seconds("data-duration", null),
      mediaStart: seconds("data-media-start", 0) ?? 0,
      volume: seconds("data-volume", 1) ?? 1,
    };
  });
}

const db = (volume: number) => (volume > 0 ? 20 * Math.log10(volume) : -Infinity);
const isSfx = (clip: Clip) => /(^|\/)assets\/sfx\//.test(clip.src);

const signed = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}`;

/** What to do about an effect that is `off` dB away from its planned level. */
function volumeFix(volume: number, off: number): string {
  const wanted = volume * 10 ** (-off / 20);
  if (wanted <= 1) return `set data-volume="${wanted.toFixed(2)}"`;
  const short = 20 * Math.log10(wanted);
  if (short <= LEVEL_TOLERANCE) return 'set data-volume="1"';
  return `even data-volume="1" is ${short.toFixed(0)} dB short; choose a louder sound or lower the music`;
}

/**
 * Sheets with the picture around each time, one row per time, and between which two frames it changes most. The frames
 * come from the source, so this works before the first render and never shows an outdated video.
 */
async function pictureAt(src: string, out: string, times: number[]): Promise<{ sheets: string[]; moves: Map<number, { text: string; off: boolean }> }> {
  const duration = durationOf(fs.readFileSync(path.join(src, "index.html"), "utf8"));
  const near = (time: number) => AROUND.map((d) => Number(Math.min(Math.max(0, time + d), duration - 0.02).toFixed(3)));
  const all = [...new Set(times.flatMap(near))].sort((a, b) => a - b);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motionmind-sfx-"));
  try {
    const files = await snapshot(src, all, path.join(tmp, "shots"));
    const frame = new Map(all.map((time, i) => [time, files[i]]));

    const moves = new Map<number, { text: string; off: boolean }>();
    for (const time of times) {
      const at = [...new Set(near(time))];
      const changes = await frameChanges(at.map((t) => frame.get(t)!));
      // Per second: the outer frames are further apart than the inner ones.
      const speed = changes.map((c, i) => c / (at[i + 1] - at[i]));
      const most = speed.indexOf(Math.max(...speed));
      const still = Math.max(...changes) < STILL;
      // A sound may land on the movement or just after it (an item that has arrived), not before it.
      const off = still || at[most] > time + 0.05 || at[most + 1] < time - 0.2;
      moves.set(time, { off, text: still ? "hardly any movement in the picture" : `picture moves most ${at[most].toFixed(2)}–${at[most + 1].toFixed(2)}s` });
    }
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    return { moves, sheets: await frameSheet(times.map((t) => near(t).map((n) => frame.get(n)!)), AROUND.indexOf(0), out) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Whether manifest.json has an entry that names the file and gives a licence. */
function inManifest(value: unknown, name: string): boolean {
  if (!value || typeof value !== "object") return false;
  const entries = Object.entries(value);
  const licence = entries.some(([k, v]) => /^licen[cs]e$/i.test(k) && typeof v === "string" && v.trim() !== "");
  if (licence && entries.some(([, v]) => typeof v === "string" && path.posix.basename(v) === name)) return true;
  return entries.some(([k, v]) => (path.posix.basename(k) === name && !!v && typeof v === "object" && Object.entries(v).some(([a, b]) => /^licen[cs]e$/i.test(a) && !!b)) || inManifest(v, name));
}

function readManifest(file: string): unknown {
  if (!isFile(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    throw new UserError(`${file} is not valid JSON: ${(err as Error).message}`);
  }
}

export async function check(project: Project, opts: { frames?: boolean; library?: string } = {}): Promise<{ lines: string[]; ok: boolean; placed: PlacedSound[] }> {
  const { src, index, manifest: manifestFile } = project;
  const planFile = project.plans.find(isFile);
  if (!planFile) throw new UserError(`No SFX plan yet: write ${show(project.plans.at(-1)!)} (motionmind-sfx skill) and get it approved first.`);

  const plan = parsePlan(fs.readFileSync(planFile, "utf8"));
  const clips = parseClips(fs.readFileSync(index, "utf8"));
  const problems: string[] = [];
  const notes: string[] = [];

  const scenes = path.join(src, "compositions");
  for (const file of isDir(scenes) ? fs.readdirSync(scenes, { recursive: true }).map(String) : []) {
    if (file.endsWith(".html") && parseClips(fs.readFileSync(path.join(scenes, file), "utf8")).some(isSfx)) {
      problems.push(`compositions/${file} holds SFX; put them in index.html, where times are film times (not checked here)`);
    }
  }

  const file = (clip: Clip) => path.resolve(src, clip.src);
  const licences = new Map([BUNDLED, libraryDir(opts.library)].flatMap((lib) => loadCatalog(lib).sounds).filter((s) => s.license).map((s) => [s.sha1, s.license]));
  const manifest = readManifest(manifestFile);
  const beds = clips.filter((c) => !isSfx(c) && c.start !== null && c.volume > 0 && isFile(file(c)));

  /** Loudness of music and voice together from `reach` seconds before a film time to as long after it; null when neither plays. */
  const bedAt = async (time: number, reach: number): Promise<number | null> => {
    let power = 0;
    for (const bed of beds) {
      const from = Math.max(bed.start!, time - reach);
      const to = Math.min(bed.duration === null ? Infinity : bed.start! + bed.duration, time + reach);
      if (to - from < 0.05) continue;
      const lufs = await stretchLufs(file(bed), from - bed.start! + bed.mediaStart, to - from);
      if (lufs !== null) power += toPower(lufs + db(bed.volume));
    }
    return power ? toLufs(power) : null;
  };

  const placed: { clip: Clip; name: string; peak: number; lands: number; level: number }[] = [];
  const unlicensed = new Map<string, string[]>();
  for (const clip of clips.filter(isSfx)) {
    const name = path.posix.basename(clip.src);
    if (!isFile(file(clip))) {
      problems.push(`${clip.id}: ${clip.src} does not exist`);
      continue;
    }
    if (!licences.has(createHash("sha1").update(fs.readFileSync(file(clip))).digest("hex")) && !inManifest(manifest, name)) {
      unlicensed.set(name, [...(unlicensed.get(name) ?? []), clip.id]);
    }
    if (clip.start === null) {
      problems.push(`${clip.id}: data-start must be a number of seconds`);
      continue;
    }
    // Only the part that plays: a single key cut from a long recording must not be judged by the loudest key.
    const hit = await measureHit(file(clip), clip.mediaStart, clip.duration ?? undefined);
    if (!hit) {
      problems.push(`${clip.id}: ${name} is silent or cannot be read`);
      continue;
    }
    placed.push({ clip, name, peak: hit.peak_s, lands: clip.start + hit.peak_s, level: hit.level_lufs + db(clip.volume) });
  }

  for (const [name, ids] of unlicensed) problems.push(`${ids.join(", ")}: no licence recorded for ${name} (SFX catalogue or ${show(manifestFile)})`);

  // Pair each planned sound with the nearest clip of that name, closest pairs first, so repeats do not swap places.
  const pairs = plan
    .flatMap((row) => placed.filter((p) => stem(p.name) === row.sound).map((p) => ({ row, p, off: p.lands - row.time })))
    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
  const byRow = new Map<PlanRow, (typeof pairs)[number]>();
  const used = new Set<(typeof placed)[number]>();
  for (const pair of pairs) {
    if (byRow.has(pair.row) || used.has(pair.p)) continue;
    byRow.set(pair.row, pair);
    used.add(pair.p);
  }

  // With effects alone the loudest planned one is the reference, on paper and in the clips.
  const levelled = [...byRow.values()].filter(({ row }) => row.level !== null);
  const loudest = { plan: Math.max(...levelled.map(({ row }) => row.level!)), clip: Math.max(...levelled.map(({ p }) => p.level)) };
  const times = [...new Set(plan.filter((r) => r.sound).map((r) => r.time))].sort((a, b) => a - b);
  const picture = opts.frames && times.length ? await pictureAt(src, path.join(project.state, "frames"), times) : null;

  const table: string[] = [];
  const found: PlacedSound[] = [];
  for (const row of [...plan].sort((a, b) => a.time - b.time)) {
    const at = `${row.time.toFixed(2).padStart(6)}s`;
    if (row.sound === null) {
      table.push(`  · ${at}  silent on purpose${row.event ? ` · ${row.event}` : ""}`);
      continue;
    }
    const pair = byRow.get(row);
    if (!pair) {
      table.push(`  ✗ ${at}  ${row.sound} · missing`);
      problems.push(`${row.sound} at ${row.time} s is in the plan but not in index.html`);
      continue;
    }
    const { p, off } = pair;
    const late = Math.abs(off) > TOLERANCE;
    // The plan's level is against the music over about 3 s, so that one drum beat or a dip before a hit does not decide it.
    // The music where the sound belongs: a misplaced clip gets its time and its volume right in one go.
    const bed = beds.length ? await bedAt(row.time, 1.5) : null;
    const heard = bed !== null && bed > -60;
    const level = heard ? p.level - bed : beds.length ? null : p.level - loudest.clip;
    const planned = row.level === null ? null : beds.length ? row.level : row.level - loudest.plan;
    const wrong = level !== null && planned !== null && Math.abs(level - planned) > LEVEL_TOLERANCE;
    const against = level === null || (!heard && planned === null) ? `${p.level.toFixed(1)} LUFS` : `${signed(level)} dB to the ${heard ? "music" : "loudest effect"}${planned === null ? "" : ` (plan ${signed(planned)})`}`;
    const moves = picture ? ` · ${picture.moves.get(row.time)!.text}` : "";
    table.push(`  ${late || wrong ? "✗" : "✓"} ${at}  ${row.sound} · lands ${p.lands.toFixed(2)}s · ${against}${moves}`);
    if (wrong) problems.push(`${p.clip.id}: ${row.sound} is ${Math.abs(level - planned).toFixed(0)} dB ${level > planned ? "louder" : "quieter"} than planned → ${volumeFix(p.clip.volume, level - planned)}`);
    if (picture?.moves.get(row.time)!.off) notes.push(`${row.sound} at ${row.time} s: ${picture.moves.get(row.time)!.text}; look at its row of frames: if that movement is the event, the plan's Time is wrong`);
    if (row.level === null) notes.push(`${row.sound} at ${row.time} s has no Level in the plan, so its loudness is not checked`);
    else if (level === null) notes.push(`${p.clip.id}: no music plays around ${row.time} s, so the level of ${row.sound} is not checked`);
    if (late) {
      const start = row.time - p.peak;
      const fix = start >= 0 ? `set data-start="${start.toFixed(2)}"` : `its build-up needs ${p.peak.toFixed(2)} s; skip ${(-start).toFixed(2)} s of it with data-media-start, data-start="0"`;
      problems.push(`${p.clip.id}: ${row.sound} lands ${Math.abs(off).toFixed(2)} s ${off > 0 ? "late" : "early"} → ${fix}`);
    }
    const masker = heard ? await bedAt(p.lands, 0.2) : null;
    const covered = masker !== null && p.level - masker < COVERED;
    found.push({ sound: row.sound, event: row.event, lands: p.lands, level: p.level, covered });
    if (covered) notes.push(`${p.clip.id}: ${row.sound} at ${row.time} s is ${(masker - p.level).toFixed(0)} dB under the music and may not be heard`);
  }
  for (const p of placed) if (!used.has(p)) problems.push(`${p.clip.id}: ${p.name} at ${p.lands.toFixed(2)} s is not in the plan`);

  const moments: number[] = [];
  for (const { lands } of [...placed].sort((a, b) => a.lands - b.lands)) if (!moments.length || lands - moments[moments.length - 1] > ONE_MOMENT) moments.push(lands);
  const busiest = moments.map((from) => ({ from, count: moments.filter((m) => m >= from && m < from + 10).length })).sort((a, b) => b.count - a.count)[0];
  const limit = beds.length ? BUSY.led : BUSY.alone;
  if (busiest && busiest.count > limit) {
    notes.push(`${busiest.count} moments in the 10 s from ${busiest.from.toFixed(1)} s (usually up to ${limit} ${beds.length ? "under music or a voice" : "with effects alone"}); drop the ones nobody would miss`);
  }
  if (placed.length && !beds.length) notes.push("no music or voice: −14 LUFS is hard to reach with effects alone; check the LUFS after rendering");

  return {
    ok: !problems.length,
    placed: found,
    lines: [
      `${show(planFile)} ↔ ${show(index)} · ${plan.filter((r) => r.sound).length} planned · ${placed.length} placed · ${moments.length} moments`,
      ...table,
      ...(picture ? [`Frames ${AROUND[0]} to +${AROUND.at(-1)} s around each time, planned time outlined, rows ${times.map((t) => `${t}s`).join(" · ")}:`, ...picture.sheets.map((f) => `  ${show(f)}`)] : []),
      ...problems.map((p) => `✗ ${p}`),
      ...notes.map((n) => `! ${n}`),
      problems.length ? `${problems.length} problem(s) to fix.` : `Timing, levels, files and licences match the plan. ${picture ? "Look at the frames: is each outlined one the moment itself?" : "Whether the plan matches the picture: run it with --frames."}`,
    ],
  };
}
