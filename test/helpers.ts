import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";
import { BUNDLED } from "../src/library.ts";

export const ROOT = path.resolve(import.meta.dirname, "..");
const works = (cmd: string) => spawnSync(cmd, ["-version"]).status === 0;
export const skip = !(works("ffmpeg") && works("ffprobe")) && "ffmpeg not on PATH";
export const ffmpeg = (...args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);

export function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "motionmind-sfx-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function cli(args: string[], env: Record<string, string> = {}) {
  const res = spawnSync(process.execPath, [path.join(ROOT, "src", "cli.ts"), ...args], { cwd: ROOT, encoding: "utf8", env: { ...process.env, MOTIONMIND_SFX: BUNDLED, ...env } });
  return { code: res.status, stdout: res.stdout, stderr: res.stderr };
}

export const clip = (id: string, file: string, start: string, more = "") => `<audio id="${id}" class="clip" src="assets/${file}" data-start="${start}" ${more}></audio>`;
export const PLAN = "| Time | Event | Sound | Level | Why |\n|---|---|---|---|---|\n";

/** A project whose index.html holds `audio`, with the bundled whoosh (peak 0.29 s) and click copied in. */
export function project(root: string, plan: string, audio: string, src = root) {
  for (const dir of [path.join(src, "assets", "sfx"), path.join(src, "assets", "audio"), path.join(root, "plan")]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(BUNDLED, "Whooshes", "whoosh-soft.ogg"), path.join(src, "assets", "sfx", "whoosh-soft.ogg"));
  fs.copyFileSync(path.join(BUNDLED, "Clicks", "click.ogg"), path.join(src, "assets", "sfx", "click.ogg"));
  fs.writeFileSync(path.join(root, "plan", "sfx.md"), `# Plan\n\n${PLAN}${plan}`);
  const write = (html: string) => fs.writeFileSync(path.join(src, "index.html"), `<div id="root">${html}</div>`);
  write(audio);
  return { root, src, write, music: path.join(src, "assets", "audio", "music.wav"), check: (...more: string[]) => cli(["check", src, ...more]) };
}

/** A finished project with one planned whoosh at 2 s; the "video" is only bytes, nothing here plays it. */
export function rendered(root: string) {
  const p = project(root, "| 2 | cut | whoosh-soft | 0 | |\n", clip("s1", "sfx/whoosh-soft.ogg", "1.71"));
  const video = path.join(root, "renders", "film.mp4");
  fs.mkdirSync(path.dirname(video));
  fs.writeFileSync(video, "0123456789");
  return { ...p, video };
}
