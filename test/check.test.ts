import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseClips, parsePlan } from "../src/check.ts";
import { cli, clip, ffmpeg, PLAN, project, skip, tempDir } from "./helpers.ts";

test("the plan table gives times, sounds and silent moments", () => {
  assert.deepEqual(parsePlan(`intro\n\n${PLAN}| 2.00 | cut | \`Whooshes/Whoosh-Soft.ogg\` | -3 | x |\n| 4.5 s | cards | — | | |\n\n| Time | Sound |`), [
    { time: 2, event: "cut", sound: "whoosh-soft", level: -3 },
    { time: 4.5, event: "cards", sound: null, level: null },
  ]);
  assert.throws(() => parsePlan(`${PLAN}| 1-2 | cut | click | | |`), /one number of seconds/);
  assert.deepEqual(["+3", "−4.5 dB", ""].map((l) => parsePlan(`${PLAN}| 1 | cut | click | ${l} | |`)[0].level), [3, -4.5, null]);
  assert.throws(() => parsePlan(`${PLAN}| 1 | cut | click | soft | |`), /Level must be one number of dB/);
  assert.throws(() => parsePlan("no table"), /columns Time and Sound/);
});

test("audio clips are read whatever the attribute order, comments are not", () => {
  const [a, b, ...rest] = parseClips(`<!-- <audio src="old.wav"> --><audio data-volume='0.5' src="a>b.wav" id=x\n data-start="1.5"></audio><audio id="y" src="c.wav" data-start="intro + 2">`);
  assert.deepEqual(a, { id: "x", src: "a>b.wav", start: 1.5, duration: null, mediaStart: 0, volume: 0.5 });
  assert.equal(b.start, null);
  assert.equal(rest.length, 0);
});

test("a sound placed by its peak passes; one started at the cut is late", { skip }, (t) => {
  const plan = "| 2.00 | cut | whoosh-soft | | |\n| 3 | cards | — | | |\n";
  const good = project(tempDir(t), plan, clip("s1", "sfx/whoosh-soft.ogg", "1.71")).check();
  assert.equal(good.code, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /silent on purpose/);
  const late = project(tempDir(t), plan, clip("s1", "sfx/whoosh-soft.ogg", "2")).check();
  assert.equal(late.code, 1);
  assert.match(late.stdout, /s1: whoosh-soft lands 0\.29 s late → set data-start="1\.71"/);
});

test("missing, unplanned, unlicensed and scene-level sounds are problems", { skip }, (t) => {
  const v = project(tempDir(t), "| 2 | cut | whoosh-soft | | |\n", clip("s1", "sfx/click.ogg", "1") + clip("s2", "sfx/mine.wav", "5"));
  ffmpeg("-f", "lavfi", "-i", "sine=1000:d=0.2", path.join(v.src, "assets", "sfx", "mine.wav"));
  fs.mkdirSync(path.join(v.src, "compositions"));
  fs.writeFileSync(path.join(v.src, "compositions", "hook.html"), clip("s3", "sfx/click.ogg", "0"));
  const res = v.check();
  assert.equal(res.code, 1);
  assert.match(res.stdout, /whoosh-soft at 2 s is in the plan but not in index\.html/);
  assert.match(res.stdout, /s1: click\.ogg at 1\.01 s is not in the plan/);
  assert.match(res.stdout, /s2: no licence recorded for mine\.wav/);
  assert.match(res.stdout, /compositions\/hook\.html holds SFX/);
  fs.writeFileSync(path.join(v.root, "manifest.json"), JSON.stringify({ sfx: [{ file: "sfx/mine.wav", license: "CC0" }] }));
  assert.doesNotMatch(v.check().stdout, /no licence/);
});

test("an effect under loud music is a note, not a problem", { skip }, (t) => {
  const v = project(tempDir(t), "| 2 | tap | click | | |\n", clip("m", "audio/music.wav", "0") + clip("s1", "sfx/click.ogg", "1.99", 'data-volume="0.1"'));
  ffmpeg("-f", "lavfi", "-i", "anoisesrc=d=5:a=0.3:seed=1", v.music);
  const res = v.check();
  assert.equal(res.code, 0, res.stdout);
  assert.match(res.stdout, /! s1: click at 2 s is \d+ dB under the music/);
});

test("an effect away from its planned level is a problem that comes with the volume to set", { skip }, (t) => {
  const v = project(tempDir(t), "| 2 | cut | whoosh-soft | -3 | |\n", "");
  ffmpeg("-f", "lavfi", "-i", "anoisesrc=d=5:a=0.05:seed=1", v.music);
  const write = (volume: string) => v.write(clip("m", "audio/music.wav", "0") + clip("s1", "sfx/whoosh-soft.ogg", "1.71", `data-volume="${volume}"`));
  write("1");
  const loud = v.check();
  assert.equal(loud.code, 1);
  const fix = /s1: whoosh-soft is \d+ dB louder than planned → set data-volume="([\d.]+)"/.exec(loud.stdout)?.[1];
  assert.ok(fix, loud.stdout);
  write(fix);
  assert.equal(v.check().code, 0);
  write("0.01");
  assert.match(v.check().stdout, /quieter than planned/);
});

test("a volume that is nearly enough at 1 is simply 1, and a licence is asked for once per file", { skip }, (t) => {
  const noise = (file: string) => ffmpeg("-f", "lavfi", "-i", "anoisesrc=d=8:a=0.05:seed=1", file);
  const lines = (level: number, volume: number) => {
    const v = project(tempDir(t), `| 2 | cut | mine | ${level} | |\n| 5 | cut | mine | | |\n`, clip("m", "audio/music.wav", "0") + clip("a", "sfx/mine.wav", "2", `data-volume="${volume}"`) + clip("b", "sfx/mine.wav", "5", 'data-volume="1"'));
    noise(v.music);
    ffmpeg("-f", "lavfi", "-i", "anoisesrc=d=0.2:a=0.05:seed=2", path.join(v.src, "assets", "sfx", "mine.wav"));
    return v.check().stdout;
  };
  assert.match(lines(2, 0.5), /a: mine is \d+ dB quieter than planned → set data-volume="1"/);
  const far = lines(12, 0.5);
  assert.match(far, /even data-volume="1" is 1\d dB short/);
  assert.equal(far.match(/no licence recorded/g)?.length, 1);
  assert.match(far, /✗ a, b: no licence recorded for mine\.wav/);
});

test("a misplaced clip gets the volume for where it belongs", { skip }, (t) => {
  // Loud music until 5 s, quiet after: the clip sits in the loud part, the plan wants it in the quiet one.
  const v = project(tempDir(t), "| 8 | cut | whoosh-soft | -3 | |\n", "");
  ffmpeg("-f", "lavfi", "-i", "anoisesrc=d=10:a=0.1:seed=1", "-af", "volume='if(lt(t,5),1,0.1)':eval=frame", v.music);
  const write = (start: string, volume: string) => v.write(clip("m", "audio/music.wav", "0") + clip("s1", "sfx/whoosh-soft.ogg", start, `data-volume="${volume}"`));
  write("1", "0.5");
  const out = v.check().stdout;
  const [, volume] = /set data-volume="([\d.]+)"/.exec(out) ?? [], [, start] = /set data-start="([\d.]+)"/.exec(out) ?? [];
  assert.ok(volume && start, out);
  write(start, volume);
  assert.equal(v.check().code, 0);
});

test("with effects alone, levels are compared with the loudest one", { skip }, (t) => {
  // Same file twice: 12 dB apart is a quarter of the volume.
  const plan = "| 2 | cut | whoosh-soft | 0 | |\n| 6 | cut | whoosh-soft | -12 | |\n";
  const clips = (second: string) => clip("s1", "sfx/whoosh-soft.ogg", "1.71", 'data-volume="0.8"') + clip("s2", "sfx/whoosh-soft.ogg", "5.71", `data-volume="${second}"`);
  assert.equal(project(tempDir(t), plan, clips("0.2")).check().code, 0);
  assert.match(project(tempDir(t), plan, clips("0.8")).check().stdout, /s2: whoosh-soft is 12 dB louder than planned → set data-volume="0\.20"/);
});

test("--frames shows when the picture moves away from the planned time", { skip: skip || (process.platform === "win32" && "needs a POSIX fake npx") }, (t) => {
  // Stands in for `hyperframes snapshot`: black before 3.3 s, white after.
  const bin = tempDir(t);
  fs.writeFileSync(path.join(bin, "npx"), `#!${process.execPath}
const { execFileSync } = require("node:child_process"), fs = require("node:fs"), a = process.argv;
const out = a[a.indexOf("-o") + 1];
fs.mkdirSync(out, { recursive: true });
a[a.indexOf("--at") + 1].split(",").forEach((s, i) => execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=" + (s < 3.3 ? "black" : "white") + ":s=160x90", "-frames:v", "1", out + "/frame-" + String(i).padStart(2, "0") + "-at-" + s + "s.png"]));
`, { mode: 0o755 });
  const at = (time: number) => {
    const v = project(tempDir(t), `| ${time} | cut | whoosh-soft | 0 | |\n`, clip("s1", "sfx/whoosh-soft.ogg", (time - 0.29).toFixed(2)));
    return { ...v, res: cli(["check", v.src, "--frames"], { PATH: `${bin}${path.delimiter}${process.env.PATH}` }) };
  };
  const wrong = at(3);
  assert.equal(wrong.res.code, 0, wrong.res.stdout + wrong.res.stderr);
  assert.match(wrong.res.stdout, /! whoosh-soft at 3 s: picture moves most 3\.25–3\.50s; look at its row/);
  assert.ok(fs.existsSync(path.join(wrong.src, ".sfx", "frames", "1.png")));
  const right = at(3.3).res;
  assert.match(right.stdout, /picture moves most 3\.20–3\.30s/);
  assert.doesNotMatch(right.stdout, /Time is wrong/);
});

test("a MotionMind version uses the campaign's plan, its own plan first", { skip }, (t) => {
  const campaign = tempDir(t);
  const run = path.join(campaign, "runs", "v2-short");
  project(campaign, "| 2 | cut | whoosh-soft | | |\n", clip("s1", "sfx/whoosh-soft.ogg", "1.71"), path.join(run, "src"));
  assert.equal(cli(["check", run]).code, 0);
  assert.equal(cli(["check", path.join(run, "src")]).code, 0);
  fs.writeFileSync(path.join(campaign, "plan", "sfx-v2-short.md"), `${PLAN}| 3 | cut | whoosh-soft | | |\n`);
  assert.match(cli(["check", run]).stdout, /1\.00 s early/);
  assert.equal(cli(["check", run, "--plan", path.join(campaign, "plan", "sfx.md")]).code, 0);
});

test("a missing plan, project or library is named", (t) => {
  const root = tempDir(t);
  assert.match(cli(["check", root]).stderr, /No index\.html in/);
  fs.writeFileSync(path.join(root, "index.html"), "");
  assert.match(cli(["check", root]).stderr, /No SFX plan yet: write .*plan\/sfx\.md/);
  assert.match(cli(["check", root, "--plan", "nope.md"]).stderr, /Plan not found/);
  assert.match(cli(["list", "--library", path.join(root, "nope")]).stderr, /SFX library not found/);
  assert.match(cli(["check"]).stderr, /Project folder is missing/);
  assert.match(cli(["check", root, "--frame"]).stderr, /Unknown option/);
});

test("the example passes its own check", { skip }, () => {
  const res = cli(["check", "examples/demo"]);
  assert.equal(res.code, 0, res.stdout + res.stderr);
  assert.doesNotMatch(res.stdout, /^!/m);
});
