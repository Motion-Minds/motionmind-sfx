// Where things are in a video project. Two layouts are known:
//   a HyperFrames project        <project>/index.html, plan/sfx.md, manifest.json, TASTE.md, renders/*.mp4
//   a MotionMind version         <campaign>/runs/v<N>-<slug>/src/index.html; plan, manifest and taste are the campaign's
// Everything else in this package asks a Project and never builds paths itself.
import fs from "node:fs";
import path from "node:path";
import { expandHome, isDir, isFile, show, UserError } from "./files.ts";

export interface Project {
  /** Folder with index.html. */
  src: string;
  index: string;
  /** Plans in order of preference; the last one is the one to write when there is none. */
  plans: string[];
  manifest: string;
  taste: string;
  /** The rendered video, or null when there is none yet. */
  video: string | null;
  /** Name of this cut in TASTE.md. */
  label: string;
  /** Folder for what this tool generates: frame sheets and ratings. */
  state: string;
}

function newestVideo(dir: string): string | null {
  const files = (isDir(dir) ? fs.readdirSync(dir) : []).filter((f) => /\.(mp4|webm|mov)$/i.test(f)).map((f) => path.join(dir, f)).filter(isFile);
  return files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? null;
}

const given = (file: string | undefined, what: string) => {
  if (file === undefined) return null;
  const abs = path.resolve(expandHome(file));
  if (!isFile(abs)) throw new UserError(`${what} not found: ${show(abs)}`);
  return abs;
};

export function openProject(folder: string, opts: { plan?: string; video?: string } = {}): Project {
  const dir = path.resolve(expandHome(folder));
  const src = [dir, path.join(dir, "src")].find((d) => isFile(path.join(d, "index.html")));
  if (!src) throw new UserError(`No index.html in ${show(dir)}; give the folder of a HyperFrames project.`);
  const run = path.dirname(src);
  const version = path.basename(src) === "src" && path.basename(path.dirname(run)) === "runs" ? path.basename(run) : null;
  const root = version ? path.dirname(path.dirname(run)) : src;
  const plan = given(opts.plan, "Plan");
  const rendered = version ? path.join(run, "video.mp4") : null;
  const video = given(opts.video, "Video") ?? (rendered ? (isFile(rendered) ? rendered : null) : newestVideo(path.join(src, "renders")));
  return {
    src,
    index: path.join(src, "index.html"),
    plans: plan ? [plan] : [...(version ? [path.join(root, "plan", `sfx-${version}.md`)] : []), path.join(root, "plan", "sfx.md")],
    manifest: path.join(root, "manifest.json"),
    taste: path.join(root, "TASTE.md"),
    video,
    label: version ?? (video ? path.parse(video).name : path.basename(src)),
    state: path.join(version ? run : src, ".sfx"),
  };
}
