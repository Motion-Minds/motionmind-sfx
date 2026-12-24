# Developing motionmind-sfx

Node 22.18+ for development (tests run the TypeScript source directly), `ffmpeg` and `ffprobe` on PATH.

```bash
npm install                                          # also builds dist/
npm run typecheck && npm test
npm run build                                        # dist/, needed by bin/motionmind-sfx.mjs
node src/cli.ts check <project>                      # run from source
node --test --test-name-pattern="peak" test/check.test.ts
```

- `src/project.ts` knows where files are (plain HyperFrames project, MotionMind version). Nothing else builds project paths.
- `src/check.ts` compares plan and clips; `src/loudness.ts` measures (K-weighted, loudest 100 ms, mono counted on both sides);
  `src/frames.ts` and `src/hyperframes.ts` make the pictures; `src/library.ts` is the sound catalogue.
- `src/listen.ts` picks moments and stores ratings; `src/server.ts` and `web/` are the page. The server has no login: keep it
  on 127.0.0.1, keep `refusal()` on every request, and serve nothing but the page and the video.
- Expected failures throw `UserError`; the message is shown as it is. Anything else is a bug.
- The skill in `skill/` documents commands and numbers: change both together, and `HELP` in `src/cli.ts`.
- Tests never call the real HyperFrames; they put a fake `npx` first on PATH.
- No runtime dependencies.
- Not published on npm: people install from a clone, so `prepare` builds and `"private": true` guards against a mistake.
- `examples/demo` must pass `check` (a test holds it to that). After changing it, render again to `renders/demo.mp4` and
  redo the pictures in `docs/`.
- The levels in `sound-map.md` come from measuring approved films, not from theory. Change them on evidence.

`README.md` says what the tool cannot do; keep that list honest. Code and skill are MIT, bundled
sounds CC0 only (`CONTRIBUTING.md`). `skill/motionmind-sfx/LICENSE` is a copy of `LICENSE`, because the skill is installed on its own.
