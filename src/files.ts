// Small file and process helpers shared by everything else.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/** An expected failure: its message is shown as it is. Anything else is a bug. */
export class UserError extends Error {}

export const run = promisify(execFile);
export const isFile = (abs: string) => fs.statSync(abs, { throwIfNoEntry: false })?.isFile() ?? false;
export const isDir = (abs: string) => fs.statSync(abs, { throwIfNoEntry: false })?.isDirectory() ?? false;
export const expandHome = (p: string) => (p === "~" || p.startsWith("~/") ? path.join(os.homedir(), p.slice(1)) : p);
/** The package folder: this file is in src/ during development and in dist/ once built. */
export const PACKAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** A path as a person would type it: relative when it is below the current folder. */
export function show(file: string): string {
  const rel = path.relative(process.cwd(), file);
  return rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? rel.split(path.sep).join("/") : file;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** Local "YYYY-MM-DD HH:mm". */
export const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function writeAtomic(file: string, text: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}
