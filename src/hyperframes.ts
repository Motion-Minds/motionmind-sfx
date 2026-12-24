// The only place that runs HyperFrames: stills of the composition, straight from the source.
import fs from "node:fs";
import path from "node:path";
import { isDir, isFile, run, UserError } from "./files.ts";

const DEFAULT_VERSION = "0.8.214";

/** The version the project pins in its package.json, else a tested one. */
export function versionOf(src: string): string {
  const file = path.join(src, "package.json");
  return (isFile(file) && /hyperframes(?:@|"\s*:\s*"[\^~]?)(\d+\.\d+\.\d+)/.exec(fs.readFileSync(file, "utf8"))?.[1]) || DEFAULT_VERSION;
}

/** Length of the composition in seconds; Infinity when it does not say. */
export function durationOf(html: string): number {
  const root = /<[^>]*data-composition-id="[^"]+"[^>]*>/.exec(html)?.[0] ?? "";
  return Number(/data-duration="([^"]*)"/.exec(root)?.[1]) || Infinity;
}

/** npm's own npx script on Windows, where `npx` is a .cmd file that execFile cannot start. */
function npx(args: string[]): [string, string[]] {
  if (process.platform !== "win32") return ["npx", args];
  const dirs = [path.dirname(process.execPath), ...(process.env.PATH ?? "").split(path.delimiter).filter(Boolean)];
  const cli = dirs.map((d) => path.join(d, "node_modules", "npm", "bin", "npx-cli.js")).find(isFile);
  if (!cli) throw new UserError("npx not found: install Node.js with npm (https://nodejs.org).");
  return [process.execPath, [cli, ...args]];
}

/** One PNG per time (ascending, without doubles), in that order. */
export async function snapshot(src: string, times: number[], out: string): Promise<string[]> {
  const [cmd, args] = npx(["-y", `hyperframes@${versionOf(src)}`, "snapshot", "--at", times.join(","), "--no-end", "-o", out]);
  const env = { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", DO_NOT_TRACK: "1", HYPERFRAMES_SKIP_SKILLS: "1" };
  let output = "";
  try {
    const res = await run(cmd, args, { cwd: src, env, timeout: 900_000, maxBuffer: 64 * 1024 * 1024 });
    output = `${res.stdout}${res.stderr}`;
  } catch (err) {
    const e = err as { stdout?: string; stderr?: string; message: string };
    throw new UserError(`HyperFrames could not capture the frames:\n${(`${e.stdout ?? ""}${e.stderr ?? ""}` || e.message).slice(-1500)}`);
  }
  const files = (isDir(out) ? fs.readdirSync(out) : [])
    .flatMap((f) => { const n = /^frame-(\d+)-.*\.png$/.exec(f)?.[1]; return n ? [{ n: Number(n), f: path.join(out, f) }] : []; })
    .sort((a, b) => a.n - b.n);
  if (files.length !== times.length) throw new UserError(`HyperFrames gave ${files.length} of ${times.length} frames:\n${output.slice(-1500)}`);
  return files.map((x) => x.f);
}
