# Contributing

Bug reports, ideas and pull requests are welcome, in English or Indonesian. Please be kind: `CODE_OF_CONDUCT.md`. For anything larger than a fix, open an issue first so we can agree on the
direction.

## Setup
Node 22.18+, `ffmpeg` and `ffprobe` on PATH.

```bash
npm install
npm run typecheck && npm test
node src/cli.ts help        # run from source
```

`AGENTS.md` explains which file does what and the rules the code follows; it is written for people and coding agents alike.

## Pull requests
- One subject per pull request, with a test for changed behaviour and a line in `CHANGELOG.md`.
- A changed command or number also changes the skill (`skill/`) and `HELP` in `src/cli.ts`.
- No new runtime dependencies without a reason we discussed.
- Levels and limits come from measuring finished films people approved. Say what you measured.

## Sounds
The bundled library takes **CC0 sounds only**: made by you and released as CC0, or from a page that states CC0 (link it). Sounds
under "free to use" terms of a site, such as Mixkit or Pixabay, cannot be included, because those terms do not allow passing
the files on. Put the file in its category folder, run `node src/cli.ts scan --library library`, and fill `source`,
`license` and `tags` in `library/catalog.json`.

## Licence of contributions
By contributing you agree that your work is released under this project's licences: MIT for code and text, CC0 1.0 for sounds.
