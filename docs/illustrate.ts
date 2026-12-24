// Draws the README's illustrations from real data: the bundled sounds, the example film and what `check` says about it.
//   node docs/illustrate.ts        (needs ffmpeg, and rsvg-convert for demo.gif)
// It prints the first attempt that check.svg shows; the README quotes its lines.
// frames.png and listen.jpg are not made here: they are the output of `check --frames` and a screenshot of `ui`.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseClips, parsePlan } from "../src/check.ts";
import { BUNDLED, loadCatalog } from "../src/library.ts";

const DOCS = import.meta.dirname;
const ROOT = path.resolve(DOCS, "..");
const DEMO = path.join(ROOT, "examples", "demo");
const C = { paper: "#f4efe6", card: "#fffaf1", ink: "#1d2b2a", soft: "#5c6b67", line: "#d9cfbd", green: "#1f4b43", mint: "#8fc1b0", orange: "#d9522b", yellow: "#ffd166", night: "#14312c" };
const FONT = `font-family="Inter, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"`;

const sounds = loadCatalog(BUNDLED).sounds;
const sound = (name: string) => sounds.find((s) => path.parse(s.file).name === name)!;
const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

type TextOptions = { size?: number; fill?: string; weight?: number; anchor?: "start" | "middle" | "end" };
const text = (x: number, y: number, s: string, { size = 18, fill = C.ink, weight = 400, anchor = "start" }: TextOptions = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`;
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, width = 2, more = "") => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" ${more}/>`;
const svg = (w: number, h: number, title: string, body: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" ${FONT}>\n<title>${esc(title)}</title>\n${body.join("\n")}\n</svg>\n`;
const save = (name: string, w: number, h: number, title: string, body: string[]) => fs.writeFileSync(path.join(DOCS, name), svg(w, h, title, [rect(0, 0, w, h, C.paper, 20), ...body]));

/** Loudness over a file as `check` measures it (K-weighted, 20 ms at a time) at `bins` moments, 1 at the loudest. */
function envelope(file: string, bins: number): number[] {
  const weight = "biquad=b0=1.53512485958697:b1=-2.69169618940638:b2=1.19839281085285:a0=1:a1=-1.69065929318241:a2=0.73248077421585,biquad=b0=1:b1=-2:b2=1:a0=1:a1=-1.99004745483398:a2=0.99007225036621";
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-af", `aformat=sample_fmts=dblp:channel_layouts=mono:sample_rates=48000,${weight}`, "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
  const n = Math.floor(raw.length / 4);
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + raw.readFloatLE(i * 4) ** 2;
  const out = Array.from({ length: bins }, (_, b) => {
    const mid = Math.round((b / (bins - 1)) * n);
    return Math.sqrt(sum[Math.min(n, mid + 480)] - sum[Math.max(0, mid - 480)]);
  });
  const top = Math.max(...out);
  return out.map((v) => v / top);
}

/** A waveform `w` wide and at most `2h` high around `y`. */
function wave(file: string, x: number, y: number, w: number, h: number, fill: string): string {
  const env = envelope(file, Math.max(8, Math.round(w / 3)));
  const at = (i: number) => (x + (i / (env.length - 1)) * w).toFixed(1);
  const top = env.map((v, i) => `${at(i)},${(y - Math.max(0.02, v) * h).toFixed(1)}`);
  const bottom = env.map((v, i) => `${at(i)},${(y + Math.max(0.02, v) * h).toFixed(1)}`).reverse();
  return `<polygon points="${[...top, ...bottom].join(" ")}" fill="${fill}"/>`;
}

const file = (s: { file: string }) => path.join(BUNDLED, s.file);
const lufs = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}`;

// ---- Why: the loudest point of a whoosh, not its start, belongs on the cut.
function peak() {
  const s = sound("whoosh-soft");
  const cut = 2;
  const x = (t: number) => 60 + ((t - 1.6) / 1.3) * 880;
  const lane = (y: number, start: number, label: string, colour: string) => {
    const hit = start + s.peak_s!;
    return [
      text(60, y - 78, label, { size: 21, weight: 700 }),
      line(60, y, 940, y, C.line, 2),
      wave(file(s), x(start), y, x(start + s.duration_s!) - x(start), 58, colour),
      `<circle cx="${x(hit).toFixed(1)}" cy="${y}" r="8" fill="${C.yellow}" stroke="${C.ink}" stroke-width="2.5"/>`,
    ];
  };
  const late = x(cut + s.peak_s!);
  save("peak.svg", 1000, 480, `A whoosh started on the cut is loudest ${s.peak_s!.toFixed(2)} seconds after it; placed by its loudest point, it lands on the cut`, [
    ...lane(150, cut, "Started on the cut: it lands late", C.orange),
    ...lane(366, cut - s.peak_s!, "Placed by its loudest point: it lands on the cut", C.green),
    ...[[88, 250], [302, 436]].map(([from, to]) => line(x(cut), from, x(cut), to, C.ink, 3, `stroke-dasharray="7 6"`)),
    text(x(cut), 460, "the cut, 2.00 s", { size: 17, weight: 700, anchor: "middle" }),
    line(x(cut), 222, late, 222, C.orange, 3),
    line(late, 164, late, 230, C.orange, 3),
    text(late + 14, 228, `${s.peak_s!.toFixed(2)} s late, about ${Math.round(s.peak_s! * 30)} frames`, { size: 18, weight: 700, fill: C.orange }),
    `<circle cx="736" cy="454" r="7" fill="${C.yellow}" stroke="${C.ink}" stroke-width="2.5"/>`,
    text(752, 460, "loudest point of the file", { size: 17, fill: C.soft }),
  ]);
}

// ---- Why: the same volume setting is not the same loudness.
function loudness() {
  const rows = ["sparkle", "success", "whoosh-soft", "tap-soft", "click"].map(sound).sort((a, b) => b.level_lufs! - a.level_lufs!);
  const x = (v: number) => 240 + ((v + 26) / 26) * 640;
  const y = (i: number) => 112 + i * 52;
  const [top, low] = [rows[0], rows.at(-1)!];
  const bottom = y(rows.length - 1) + 30;
  save("loudness.svg", 1000, 440, "Five bundled sounds at the same volume setting, and how loud each one is", [
    text(60, 54, 'Five sounds, all at data-volume="1"', { size: 21, weight: 700 }),
    text(940, 54, "louder →", { size: 17, fill: C.soft, anchor: "end" }),
    ...[-25, -20, -15, -10, -5, 0].flatMap((v) => [line(x(v), 80, x(v), bottom, C.line, 1.5), text(x(v), bottom + 24, `${v}`.replace("-", "−"), { size: 16, fill: C.soft, anchor: "middle" })]),
    text(940, bottom + 24, "LUFS", { size: 16, fill: C.soft, anchor: "end" }),
    ...rows.flatMap((s, i) => [
      text(60, y(i) + 6, path.parse(s.file).name, { size: 19, weight: 600 }),
      `<circle cx="${x(s.level_lufs!).toFixed(1)}" cy="${y(i)}" r="11" fill="${s === top || s === low ? C.orange : C.green}"/>`,
      text(x(s.level_lufs!) + 20, y(i) + 6, lufs(s.level_lufs!), { size: 17, fill: C.soft }),
    ]),
    line(x(low.level_lufs!), bottom + 46, x(top.level_lufs!), bottom + 46, C.orange, 3),
    line(x(low.level_lufs!), bottom + 38, x(low.level_lufs!), bottom + 54, C.orange, 3),
    line(x(top.level_lufs!), bottom + 38, x(top.level_lufs!), bottom + 54, C.orange, 3),
    text((x(low.level_lufs!) + x(top.level_lufs!)) / 2, bottom + 70, `${(top.level_lufs! - low.level_lufs!).toFixed(0)} dB apart`, { size: 18, weight: 700, fill: C.orange, anchor: "middle" }),
  ]);
}

// ---- What `check` finds: the example with every effect at 0.3 against the finished one.
function firstAttempt() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motionmind-sfx-docs-"));
  try {
    fs.cpSync(DEMO, tmp, { recursive: true });
    const index = path.join(tmp, "index.html");
    const html = fs.readFileSync(index, "utf8").replace(/(<audio id="sfx-[^>]*data-volume=")[^"]*/g, "$10.3").replace(/(<audio id="sfx-done"[^>]*data-start=")[^"]*/, "$15.30");
    fs.writeFileSync(index, html);
    const say = (dir: string) => spawnSync(process.execPath, [path.join(ROOT, "src", "cli.ts"), "check", dir], { encoding: "utf8", env: { ...process.env, MOTIONMIND_SFX: BUNDLED } }).stdout;
    const levels = (out: string) => [...out.matchAll(/ ([a-z-]+) · lands \S+ · ([+−][\d.]+) dB to the music \(plan ([+−][\d.]+)\)/g)].map((m) => ({ name: m[1], off: num(m[2]) - num(m[3]) }));
    const num = (s: string) => Number(s.replace("−", "-"));
    const first = say(tmp);
    console.log(first);
    const [before, after] = [levels(first), levels(say(DEMO))];
    const x = (v: number) => 600 + v * 34;
    const y = (i: number) => 142 + i * 66;
    save("check.svg", 1000, 400, "How far each effect of the example is from its planned level, in the first attempt and after the check", [
      text(60, 54, "Distance from the planned level", { size: 21, weight: 700 }),
      rect(x(-3), 82, x(3) - x(-3), 226, C.mint, 8, `opacity="0.55"`),
      line(x(0), 82, x(0), 308, C.green, 2.5),
      text(x(0), 336, "as planned, ±3 dB", { size: 17, weight: 700, fill: C.green, anchor: "middle" }),
      text(x(-10), 336, "← too quiet", { size: 17, fill: C.soft }),
      text(x(10), 336, "too loud →", { size: 17, fill: C.soft, anchor: "end" }),
      ...before.flatMap((b, i) => {
        const a = after.find((v) => v.name === b.name)!;
        return [
          text(60, y(i) + 6, b.name, { size: 19, weight: 600 }),
          line(x(b.off), y(i), x(a.off), y(i), C.orange, 2.5, `stroke-dasharray="3 6" stroke-linecap="round"`),
          `<circle cx="${x(b.off).toFixed(1)}" cy="${y(i)}" r="10" fill="${C.paper}" stroke="${C.orange}" stroke-width="4"/>`,
          `<circle cx="${x(a.off).toFixed(1)}" cy="${y(i)}" r="11" fill="${C.green}"/>`,
          text(x(b.off) + (b.off > 0 ? 22 : -22), y(i) + 6, `${b.off > 0 ? "+" : "−"}${Math.abs(b.off).toFixed(0)} dB`, { size: 18, weight: 700, fill: C.orange, anchor: b.off > 0 ? "start" : "end" }),
        ];
      }),
      `<circle cx="70" cy="370" r="8" fill="${C.paper}" stroke="${C.orange}" stroke-width="3.5"/>`,
      text(88, 376, 'first attempt, every sound at data-volume="0.3"', { size: 17, fill: C.soft }),
      `<circle cx="560" cy="370" r="9" fill="${C.green}"/>`,
      text(578, 376, "after setting the values the check printed", { size: 17, fill: C.soft }),
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

// ---- The steps, who does each, and the way back.
function flow() {
  const w = 205, h = 230, gap = 26, top = 50;
  const x = (i: number) => 51 + i * (w + gap);
  const steps = [
    ["1  Plan", "Your agent writes it,", "you approve it"],
    ["2  Place", "Your agent, by each", "sound's loudest point"],
    ["3  Check", "The tool measures", "and prints the fixes"],
    ["4  Listen", "You rate at most", "five moments"],
  ];
  const cy = top + 78;
  const rows = [0, 1, 2].map((i) => rect(x(0) + 22, cy - 40 + i * 28, 48, 14, C.mint, 4) + rect(x(0) + 80, cy - 40 + i * 28, i === 1 ? 26 : 100, i === 1 ? 4 : 14, i === 1 ? C.soft : C.green, 4, i === 1 ? `transform="translate(0 5)"` : ""));
  const whoosh = sound("whoosh-soft");
  const hit = x(1) + 22 + (whoosh.peak_s! / whoosh.duration_s!) * 160;
  const mark = (i: number, ok: boolean) => {
    const [mx, my] = [x(2) + 34, cy - 33 + i * 28];
    return (ok ? `<path d="M${mx - 9} ${my} l6 7 l12 -14" ` : `<path d="M${mx - 7} ${my - 7} l14 14 m0 -14 l-14 14" `) + `fill="none" stroke="${ok ? C.green : C.orange}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` + rect(mx + 24, my - 7, [120, 92, 108][i], 14, ok ? C.mint : "#f0b49f", 4);
  };
  const arrow = `<defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${C.ink}"/></marker></defs>`;
  const base = top + h;
  save("flow.svg", 1000, 400, "Plan, place, check, listen; the ratings go into TASTE.md and steer the next plan", [
    arrow,
    ...steps.flatMap(([name, a, b], i) => [
      rect(x(i), top, w, h, C.card, 16, `stroke="${C.line}" stroke-width="2"`),
      text(x(i) + 22, top + 154, name, { size: 23, weight: 700 }),
      text(x(i) + 22, top + 184, a, { size: 16.5, fill: C.soft }),
      text(x(i) + 22, top + 206, b, { size: 16.5, fill: C.soft }),
      ...(i ? [line(x(i) - gap + 3, top + h / 2, x(i) - 3, top + h / 2, C.ink, 3, `marker-end="url(#a)"`)] : []),
    ]),
    ...rows,
    wave(file(whoosh), x(1) + 22, cy - 5, 160, 34, C.green),
    line(hit, cy - 48, hit, cy + 38, C.orange, 3),
    mark(0, true), mark(1, false), mark(2, true),
    `<circle cx="${x(3) + 52}" cy="${cy - 5}" r="30" fill="${C.green}"/><path d="M${x(3) + 43} ${cy - 20} v30 l25 -15z" fill="${C.card}"/>`,
    rect(x(3) + 98, cy - 33, 84, 24, C.yellow, 12), text(x(3) + 140, cy - 15, "Fits", { size: 15, weight: 700, anchor: "middle" }),
    rect(x(3) + 98, cy - 1, 84, 24, C.paper, 12, `stroke="${C.line}" stroke-width="1.5"`), text(x(3) + 140, cy + 16, "Too loud", { size: 15, anchor: "middle" }),
    `<path d="M${x(3) + w / 2} ${base + 3} v46 q0 18 -18 18 H${x(0) + w / 2 + 18} q-18 0 -18 -18 V${base + 4}" fill="none" stroke="${C.ink}" stroke-width="3" marker-end="url(#a)"/>`,
    rect(292, base + 48, 416, 38, C.yellow, 19),
    text(500, base + 73, "TASTE.md: your answers steer the next plan", { size: 17.5, weight: 700, anchor: "middle" }),
  ]);
}

// ---- Every bundled sound, with its loudest point.
function pack() {
  const cols = 4, w = 214, h = 118;
  const height = 76 + Math.ceil(sounds.length / cols) * h + 14;
  save("sounds.svg", 1000, height, "Waveforms of the bundled sounds, each with its loudest point marked", [
    text(60, 48, `${sounds.length} sounds, each measured`, { size: 21, weight: 700 }),
    line(824, 32, 824, 54, C.orange, 3), text(834, 49, "loudest point", { size: 17, fill: C.soft }),
    ...sounds.flatMap((s, i) => {
      const [x, y] = [60 + (i % cols) * (w + 8), 76 + Math.floor(i / cols) * h];
      const hit = x + 14 + (s.peak_s! / s.duration_s!) * (w - 28);
      return [
        rect(x, y, w, h - 8, C.card, 12, `stroke="${C.line}" stroke-width="1.5"`),
        text(x + 14, y + 25, path.parse(s.file).name, { size: 17, weight: 700 }),
        text(x + w - 14, y + 25, `${s.duration_s!.toFixed(2)} s`, { size: 15, fill: C.soft, anchor: "end" }),
        wave(file(s), x + 14, y + 67, w - 28, 27, C.green),
        line(hit, y + 36, hit, y + 98, C.orange, 3),
      ];
    }),
  ]);
}

// ---- The example film playing over its plan.
function film() {
  const [W, H, FPS, LENGTH, ZOOM] = [960, 560, 15, 8, 1.25];
  /** The loop starts at this frame, once the title is there: the first frame is what a page shows before it plays. */
  const FIRST = 11;
  const plan = parsePlan(fs.readFileSync(path.join(DEMO, "plan", "sfx.md"), "utf8"));
  const clips = parseClips(fs.readFileSync(path.join(DEMO, "index.html"), "utf8"));
  const x = (t: number) => 24 + (t / LENGTH) * (W - 48);
  const long = (c: (typeof clips)[number]) => { const s = sounds.find((v) => path.basename(v.file) === path.basename(c.src)); return Math.min(c.duration!, s?.duration_s ?? Infinity); };
  const still = [
    rect(0, 0, W, H, C.night),
    text(24, 418, "effects", { size: 15, fill: C.mint }), text(24, 498, "music", { size: 15, fill: C.mint }),
    ...clips.map((c) => (c.id === "music" ? wave(path.join(DEMO, c.src), x(c.start!), 520, x(c.start! + c.duration!) - x(c.start!), 20, "#3f766a") : wave(path.join(DEMO, c.src), x(c.start!), 450, x(c.start! + long(c)) - x(c.start!), 28, C.yellow))),
  ];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motionmind-sfx-docs-"));
  try {
    for (let i = 0; i < LENGTH * FPS; i++) {
      const t = ((i + FIRST) % (LENGTH * FPS)) / FPS;
      const on = plan.findLast((r) => t >= r.time - 0.5 / FPS && t < r.time + 0.7);
      const body = [
        ...still,
        ...plan.flatMap((r, k) => {
          const y = 34 + k * 70;
          const lit = r === on;
          const hot = lit && r.sound ? C.yellow : null;
          return [
            rect(684, y - 10, 256, 62, hot ?? (lit ? "#2b5a50" : "#1c3f38"), 10),
            text(698, y + 14, `${r.time.toFixed(2)}  ${r.sound ?? "silent on purpose"}`, { size: 17, weight: 700, fill: hot ? C.ink : r.sound ? "#fff" : C.mint }),
            text(698, y + 38, r.event, { size: 15, fill: hot ? C.ink : C.mint }),
            r.sound ? "" : `<circle cx="${x(r.time)}" cy="450" r="6" fill="none" stroke="${C.mint}" stroke-width="2"/>`,
          ];
        }),
        line(x(t), 404, x(t), 544, on?.sound ? C.yellow : "#fff", 2.5),
      ];
      const name = path.join(tmp, String(i).padStart(4, "0"));
      fs.writeFileSync(`${name}.svg`, svg(W, H, "", body));
      execFileSync("rsvg-convert", ["-z", String(ZOOM), "-o", `${name}.png`, `${name}.svg`]);
    }
    execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(tmp, "%04d.png"), "-i", path.join(DEMO, "renders", "demo.mp4"), "-filter_complex",
      `[1:v]fps=${FPS},scale=${640 * ZOOM}:-2,split[u][v];[u]trim=start_frame=${FIRST},setpts=PTS-STARTPTS[late];[v]trim=end_frame=${FIRST}[early];[late][early]concat[f];[0:v][f]overlay=${24 * ZOOM}:${24 * ZOOM}:shortest=1,split[a][b];[a]palettegen=max_colors=96:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, "-loop", "0", path.join(DOCS, "demo.gif")]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

peak();
loudness();
firstAttempt();
flow();
pack();
film();
