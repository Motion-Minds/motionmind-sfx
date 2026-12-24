# Developing motionmind-sfx

Node 22.18+ for development (tests run the TypeScript source directly), `ffmpeg` and `ffprobe` on PATH.

```bash
npm install                                          # also builds dist/
npm run typecheck && npm test
npm run build                                        # dist/, needed by bin/motionmind-sfx.mjs
node src/cli.ts check <project>                      # run from source
node --test --test-name-pattern="peak" test/check.test.ts
```

`node src/cli.ts check examples/demo` is a quick real run. Tests that need FFmpeg are skipped, not failed, when it is missing,
so look at the skipped count. `typecheck` covers `src/` only, not `test/`.

## How it fits together

`cli.ts` parses arguments, opens a `Project` and prints the lines a module returns (only `server.ts` logs, for unexpected errors).

- The central idea: a sound is placed by its *loudest point*, not its start. `measureHit` finds that point, so a clip lands at
  `data-start + peak`, and that is compared with the plan's Time. Levels are dB against the music and voice around that moment.
- `check()` reads the plan table and the `<audio>` tags of the root `index.html` (with regular expressions, no HTML parser), pairs
  them by file name and nearest time, and sorts findings into **problems** (`✗`, wrong on paper, exit code 1) and **notes** (`!`,
  for a person to judge, never a failure). Clips under `assets/sfx/` are effects; every other clip is music or voice.
- A sound's licence is found by the file's SHA-1 in the bundled or the user's catalogue, else by name in the project's
  `manifest.json`.
- `listen()` runs `check()` and picks moments from its `placed` result into `.sfx/listen.json`, tied to the video's size and
  modification time: a new render makes a new list. `rate()` writes the answer there and as a line in `TASTE.md`, which agents
  read before the next plan. The page in `web/` does the same through `server.ts`, which reopens the project on every request.
- `check --frames` takes stills from the composition source, not from the rendered video, through `npx hyperframes@<version>`: the
  version the project pins, else `DEFAULT_VERSION` in `src/hyperframes.ts`.

## Files and rules

- `src/project.ts` knows where files are (plain HyperFrames project, MotionMind version). Nothing else builds project paths.
- `src/check.ts` compares plan and clips; `src/loudness.ts` measures (K-weighted, loudest 100 ms, mono counted on both sides);
  `src/frames.ts` and `src/hyperframes.ts` make the pictures; `src/library.ts` is the sound catalogue.
- `src/listen.ts` picks moments and stores ratings; `src/server.ts` and `web/` are the page. The server has no login: keep it
  on 127.0.0.1, keep `refusal()` on every request, and serve nothing but the page and the video.
- Expected failures throw `UserError`; the message is shown as it is. Anything else is a bug.
- The skill in `skill/` documents commands and numbers: change both together, and `HELP` in `src/cli.ts` and the README's
  command table. Changed behaviour also gets a test and a line in `CHANGELOG.md`.
- Node runs `src/` by stripping types: import with the `.ts` extension, and no enums, namespaces or parameter properties.
- Keep `src/` flat: `PACKAGE` in `src/files.ts` finds `library/`, `skill/` and `web/` one folder above both `src/` and `dist/`.
- Tests never call the real HyperFrames; they put a fake `npx` first on PATH.
- No runtime dependencies.
- Not published on npm: people install from a clone, so `prepare` builds and `"private": true` guards against a mistake.
- `examples/demo` must pass `check` (a test holds it to that). After changing it, render again to `renders/demo.mp4` and
  redo the pictures in `docs/`: `node docs/illustrate.ts` draws all but `frames.png` (`check --frames`) and `listen.jpg` (`ui`). Run it
  after changing a bundled sound too; it needs `rsvg-convert`.
- A new bundled sound: put it in its category folder, run `node src/cli.ts scan --library library`, then fill in `source`,
  `license` and `tags` in `library/catalog.json`.
- The levels in `sound-map.md` come from measuring approved films, not from theory. Change them on evidence.

`README.md` says what the tool cannot do; keep that list honest. Code and skill are MIT, bundled
sounds CC0 only (`CONTRIBUTING.md`). `skill/motionmind-sfx/LICENSE` is a copy of `LICENSE`, because the skill is installed on its own.
