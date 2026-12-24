// Command line: parse arguments, call the module that does the work, print what it returns.
import type { AddressInfo } from "node:net";
import path from "node:path";
import { parseArgs, type ParseArgsConfig } from "node:util";
import { check } from "./check.ts";
import { expandHome, UserError } from "./files.ts";
import { libraryDir, list, scan } from "./library.ts";
import { formatList, listen, rate, SFX_VERDICTS, type SfxVerdict } from "./listen.ts";
import { openProject } from "./project.ts";
import { createServer } from "./server.ts";
import { installSkill, VERSION } from "./skill.ts";

const HELP = `motionmind-sfx ${VERSION}: plan, place, check and listen to the sound effects of a HyperFrames video

  motionmind-sfx check <project> [--frames]          compare the plan with the audio clips: timing, level, licences, density
                                                     --frames also shows the picture around each sound
  motionmind-sfx listen <project>                    pick up to 5 moments of the rendered video to listen to; prints the answers
  motionmind-sfx ui <project> [--port 4320]          play and rate those moments in the browser
  motionmind-sfx rate <project> <n> --verdict ${Object.keys(SFX_VERDICTS).join("|")}
                 [--note "..."] [--by <name>]        record what a listener said
  motionmind-sfx list [--query <word>] [--category <name>] [--unlicensed]    sounds in the library
  motionmind-sfx scan                                measure the library and update its catalog.json
  motionmind-sfx skill install [<folder>] [--force]  install the agent skill in a workspace (default: this folder)

  <project>   folder of a HyperFrames project (index.html), or a MotionMind version (runs/v<N>-<slug>)
  --plan <file>      default: plan/sfx.md in the project (MotionMind: in the campaign)
  --video <file>     default: the newest file in renders/ (MotionMind: the version's video.mp4)
  --library <folder> default: $MOTIONMIND_SFX, else ~/.motionmind/sfx, else the bundled CC0 pack
`;

const LIBRARY = { library: { type: "string" } } as const;
const PROJECT = { plan: { type: "string" }, video: { type: "string" }, ...LIBRARY } as const;

function args<T extends NonNullable<ParseArgsConfig["options"]>>(argv: string[], options: T) {
  try {
    return parseArgs({ args: argv, options, allowPositionals: true });
  } catch (err) {
    throw new UserError((err as Error).message);
  }
}

function need(value: string | undefined, what: string): string {
  if (!value) throw new UserError(`${what} is missing; see \`motionmind-sfx help\`.`);
  return value;
}

const print = (lines: string[]) => console.log(lines.join("\n"));

async function main([command, ...argv]: string[]): Promise<void> {
  switch (command) {
    case undefined: case "help": case "--help": case "-h":
      return print([HELP]);
    case "--version": case "-v":
      return print([VERSION]);
    case "check": {
      const { values, positionals } = args(argv, { ...PROJECT, frames: { type: "boolean" } });
      const res = await check(openProject(need(positionals[0], "Project folder"), values), values);
      print(res.lines);
      if (!res.ok) process.exitCode = 1;
      return;
    }
    case "listen": {
      const { values, positionals } = args(argv, PROJECT);
      const project = openProject(need(positionals[0], "Project folder"), values);
      const res = await listen(project, values);
      return print([...res.warnings, ...formatList(project, res.list)]);
    }
    case "ui": {
      const { values, positionals } = args(argv, { ...PROJECT, port: { type: "string" } });
      const folder = need(positionals[0], "Project folder");
      const port = Number(values.port ?? 4320);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UserError(`Not a port number: '${values.port}'.`);
      const open = () => openProject(folder, values);
      if (!open().video) throw new UserError("No rendered video found; render the project first, or name the file with --video.");
      const server = createServer(open, values);
      server.on("error", (err: NodeJS.ErrnoException) => fail(err.code === "EADDRINUSE" ? new UserError(`Port ${port} is in use; choose another with --port.`) : err));
      server.listen(port, "127.0.0.1", () => print([`Listen at http://127.0.0.1:${(server.address() as AddressInfo).port} · Ctrl+C to stop`]));
      return;
    }
    case "rate": {
      const { values, positionals } = args(argv, { ...PROJECT, verdict: { type: "string" }, note: { type: "string" }, by: { type: "string" } });
      const project = openProject(need(positionals[0], "Project folder"), values);
      const id = need(positionals[1], "Moment number");
      if (!/^\d+$/.test(id)) throw new UserError(`Moment must be a number from \`motionmind-sfx listen\`, got '${id}'.`);
      const m = rate(project, { id: Number(id), verdict: need(values.verdict, "--verdict") as SfxVerdict, note: values.note, by: values.by });
      return print([`#${m.id} ${m.at_s.toFixed(2)} s ${m.sounds.join(" + ")}: ${SFX_VERDICTS[m.verdict!.value]} · saved, also in TASTE.md`]);
    }
    case "list": {
      const { values } = args(argv, { ...LIBRARY, query: { type: "string" }, category: { type: "string" }, unlicensed: { type: "boolean" } });
      return print(list(libraryDir(values.library), values).lines);
    }
    case "scan":
      return print((await scan(libraryDir(args(argv, LIBRARY).values.library))).lines);
    case "skill": {
      const { values, positionals } = args(argv, { force: { type: "boolean" } });
      if (positionals[0] !== "install") throw new UserError("Usage: motionmind-sfx skill install [<folder>] [--force]");
      return print(installSkill(path.resolve(expandHome(positionals[1] ?? ".")), values.force));
    }
    default:
      throw new UserError(`Unknown command: ${command}; see \`motionmind-sfx help\`.`);
  }
}

function fail(err: unknown) {
  if (err instanceof UserError) console.error(err.message);
  else console.error(err);
  process.exitCode = 1;
}

main(process.argv.slice(2)).catch(fail);
