// Install the agent skill in a workspace: a copy in .agents/skills/, linked from .claude/skills/.
import fs from "node:fs";
import path from "node:path";
import { isDir, isFile, PACKAGE, show, UserError } from "./files.ts";

const NAME = "motionmind-sfx";
const STAMP = ".motionmind-skill.json";
export const VERSION = (JSON.parse(fs.readFileSync(path.join(PACKAGE, "package.json"), "utf8")) as { version: string }).version;

export function installSkill(root: string, force = false): string[] {
  const dest = path.join(root, ".agents", "skills", NAME);
  const claude = path.join(root, ".claude", "skills", NAME);
  const link = fs.lstatSync(claude, { throwIfNoEntry: false });
  const foreign = [
    ...(isDir(dest) && !isFile(path.join(dest, STAMP)) ? [dest] : []),
    ...(link && !link.isSymbolicLink() && !isFile(path.join(claude, STAMP)) ? [claude] : []),
  ];
  if (foreign.length && !force) throw new UserError(`${show(foreign[0])} already exists and was not installed by this tool; pass --force to replace it.`);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(path.join(PACKAGE, "skill", NAME), dest, { recursive: true });
  fs.writeFileSync(path.join(dest, STAMP), JSON.stringify({ version: VERSION, installed_at: new Date().toISOString() }, null, 2) + "\n");
  fs.mkdirSync(path.dirname(claude), { recursive: true });
  fs.rmSync(claude, { recursive: true, force: true });
  // Windows: a directory symlink needs admin rights, a junction does not.
  const windows = process.platform === "win32";
  fs.symlinkSync(windows ? dest : path.relative(path.dirname(claude), dest), claude, windows ? "junction" : "dir");
  return [`skill ${NAME} ${VERSION} → ${show(dest)}`, `linked from ${show(claude)}`];
}
