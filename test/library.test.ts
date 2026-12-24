import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { measureHit } from "../src/loudness.ts";
import { installSkill } from "../src/skill.ts";
import { cli, ffmpeg, skip, tempDir } from "./helpers.ts";

test("the loudest moment is found and loudness matches a known tone", { skip }, async (t) => {
  const dir = tempDir(t);
  const file = path.join(dir, "late.wav");
  ffmpeg("-f", "lavfi", "-i", "sine=1000:d=0.2", "-af", "adelay=700:all=1", file);
  const hit = await measureHit(file);
  assert.ok(hit && Math.abs(hit.peak_s - 0.71) < 0.02, `peak at ${hit?.peak_s}`);
  // ffmpeg's sine peaks at -18 dBFS: -21 LUFS on a mono meter, -18 played on both sides, the same as a stereo copy.
  assert.ok(Math.abs(hit.level_lufs + 18) < 0.5, `level ${hit.level_lufs}`);
  const stereo = path.join(dir, "stereo.wav");
  ffmpeg("-i", file, "-af", "pan=stereo|c0=c0|c1=c0", stereo);
  assert.equal((await measureHit(stereo))?.level_lufs, hit.level_lufs);
  const silent = path.join(dir, "silent.wav");
  ffmpeg("-f", "lavfi", "-i", "anullsrc=d=0.3", "-t", "0.3", silent);
  assert.equal(await measureHit(silent), null);
});

test("scan measures the user's library and list shows it", { skip }, (t) => {
  const lib = tempDir(t);
  fs.mkdirSync(path.join(lib, "Pops"));
  ffmpeg("-f", "lavfi", "-i", "sine=1000:d=0.2", "-af", "adelay=300:all=1", path.join(lib, "Pops", "late.wav"));
  const env = { MOTIONMIND_SFX: lib };
  assert.equal(cli(["scan"], env).code, 0);
  assert.match(cli(["list"], env).stdout, /pops\/late\s+0\.50s\s+peak 0\.3\ds\s+-1\d\.\d LUFS/);
  const catalog = path.join(lib, "catalog.json");
  fs.writeFileSync(catalog, fs.readFileSync(catalog, "utf8").replace(/\s*"(peak_s|level_lufs)": [^,]+,/g, ""));
  assert.match(cli(["list"], env).stdout, /peak \?[\s\S]*run `motionmind-sfx scan`/);
});

test("the skill is installed and updated, but a foreign one is left alone", (t) => {
  const root = tempDir(t);
  installSkill(root);
  installSkill(root);
  const skill = path.join(root, ".claude", "skills", "motionmind-sfx");
  assert.ok(fs.existsSync(path.join(skill, "SKILL.md")));
  assert.equal(fs.readFileSync(path.join(skill, "LICENSE"), "utf8"), fs.readFileSync(path.join(import.meta.dirname, "..", "LICENSE"), "utf8"));
  const other = tempDir(t);
  fs.mkdirSync(path.join(other, ".agents", "skills", "motionmind-sfx"), { recursive: true });
  assert.throws(() => installSkill(other), /already exists/);
});

test("every sound the skill names is in the bundled pack, and every bundled sound has a licence", () => {
  const map = fs.readFileSync(path.join(import.meta.dirname, "..", "skill", "motionmind-sfx", "references", "sound-map.md"), "utf8");
  const table = map.split("\n").filter((l) => l.startsWith("|")).slice(2, 20).map((l) => l.split("|")[2]).join(" ");
  const bundled = cli(["list"]).stdout;
  for (const [, name] of table.matchAll(/`([a-z-]+)`/g)) assert.match(bundled, new RegExp(`/${name}\\.ogg`), name);
  assert.match(cli(["list", "--unlicensed"]).stdout, /^0 sounds/);
});
