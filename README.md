# motionmind-sfx

Sound effects for videos made with [HyperFrames](https://www.npmjs.com/package/hyperframes), planned before they are placed
and checked before they are rendered. For people who make videos with a coding agent: the agent cannot hear, so this tool
measures what can be measured and asks you to listen to the rest.

1. **Plan.** The agent writes `plan/sfx.md`: which moments get a sound, which stay silent, and why. You approve it.
2. **Place.** Every sound lands with its loudest point on the frame it belongs to.
3. **Check.** `check` compares the plan with the project: timing, level against the music, licences, density. It prints the
   value to set for everything that is off. `--frames` shows the picture around each planned moment.
4. **Listen.** `ui` plays at most five moments of the render. Your ratings go into `TASTE.md`, which the agent reads next time.

## Start
Needs Node.js 22+, `ffmpeg` and `ffprobe`. Not on npm yet; from a checkout:

```bash
git clone https://github.com/Motion-Minds/motionmind-sfx.git && cd motionmind-sfx
npm install && npm run build && npm link
motionmind-sfx skill install ~/my-videos      # the agent skill, for Claude Code, Codex, …
```

Then ask your agent, in that folder: *"Use the motionmind-sfx skill. Plan the sound effects for this video."*

```bash
motionmind-sfx check my-video --frames
motionmind-sfx ui my-video                    # after rendering
```

`<project>` is a folder with a HyperFrames `index.html`, or a MotionMind version (`runs/v<N>-<slug>`). `motionmind-sfx help`
lists all commands.

## What it cannot do
- It does not know whether a sound fits; that is what the listening page is for.
- It checks the project, not a finished MP4 from elsewhere.
- Music and voice are measured together.
- Two sounds that hide each other only in some frequencies are not noticed.
- "The picture moves most …" is a hint: a bigger movement close by causes the same note.

## Contributing
See `CONTRIBUTING.md`; security problems go through `SECURITY.md`.

## Licence
Code and skill: [MIT](LICENSE). Bundled sounds: CC0 1.0, free in personal and commercial videos without credit
([details](library/LICENSE.md)). Sounds you add yourself keep their own licence; `check` reports the ones without a recorded
licence. Origins and thanks: `NOTICE.md`.
