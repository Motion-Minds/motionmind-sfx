<div align="center">

# motionmind-sfx

**Sound effects for videos your coding agent makes: planned first, placed on the frame, checked, then judged by your ears.**

[![ci](https://github.com/Motion-Minds/motionmind-sfx/actions/workflows/ci.yml/badge.svg)](https://github.com/Motion-Minds/motionmind-sfx/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-1f4b43)](LICENSE)
[![Sounds: CC0](https://img.shields.io/badge/sounds-CC0-1f4b43)](library/LICENSE.md)

<img src="docs/listen.jpg" width="100%" alt="The listening page: the video on the left, the sound effects on the right, each with a play button and ratings such as Fits, Too loud and Wrong sound">

</div>

An agent can write a whole motion graphic, but it cannot hear. So it puts a whoosh on every cut, starts it when the cut happens
(which is too late: a whoosh is loudest a moment after it starts), and guesses the volume. motionmind-sfx is a command-line
tool and an agent skill for [HyperFrames](https://github.com/heygen-com/hyperframes) projects that measures what can be
measured, and asks you about the rest.

## How it works

1. **Plan.** The agent writes `plan/sfx.md`: which moments get a sound, which stay silent on purpose, and why. You approve it.
2. **Place.** Each sound is placed so that its *loudest point* lands on the frame of the cut, tap or landing.
3. **Check.** `check` compares the plan with the project before you render: timing, level against the music, missing or
   unplanned sounds, licences, too many effects. What is off comes with the value to set.
4. **Listen.** After rendering, `ui` plays at most five moments. Your ratings are saved in `TASTE.md`, and the agent reads
   them before planning the next video.

A plan is a Markdown table (this one is in [`examples/demo`](examples/demo)):

| Time | Event | Sound | Level | Why |
|---|---|---|---|---|
| 0.30 | title fades in | — | | the music opens the film |
| 2.00 | green panel slides in | whoosh-soft | -2 | the only change of place |
| 4.50 | tap on "Pay" | click | -6 | the action the film is about |
| 5.40 | "Paid" lands | success | -5 | the result |

`Level` is in dB against the music around that moment. And this is what `check` said about the first attempt at that film:

```text
✗ sfx-panel: whoosh-soft is 4 dB louder than planned → set data-volume="0.19"
✗ sfx-pay: click is 7 dB quieter than planned → set data-volume="0.69"
✗ sfx-done: success is 8 dB louder than planned → set data-volume="0.12"
✗ sfx-done: success lands 0.09 s early → set data-start="5.39"
```

With `--frames` it also shows the picture around every planned time, the planned moment outlined in red, because a plan can
name the wrong moment:

<img src="docs/frames.png" width="100%" alt="Three rows of seven frames: the panel sliding in, the tap on Pay, and Paid landing. The frame at the planned time is outlined in red in each row">

## Install

You need [Node.js](https://nodejs.org) 22 or newer and [FFmpeg](https://ffmpeg.org) (`ffmpeg` and `ffprobe`). The tool is
installed from this repository; it is not on npm.

```bash
git clone https://github.com/Motion-Minds/motionmind-sfx.git
cd motionmind-sfx
npm install
npm install -g .
```

The last line makes the `motionmind-sfx` command available everywhere. It points at this folder, so keep it. To update, run
`git pull && npm install` in it; to remove the command, `npm uninstall -g motionmind-sfx`.

Try it on the example, which is already rendered:

```bash
motionmind-sfx check examples/demo
motionmind-sfx ui examples/demo        # open the address it prints
```

## Use it with your agent

Install the skill in the folder where you make videos. It works with any agent that reads `SKILL.md` files, such as Claude Code
or Codex:

```bash
motionmind-sfx skill install ~/my-videos
```

Then ask, in your own words:

> Use the motionmind-sfx skill. Plan the sound effects for this video and show me the plan first.

> The sound effects feel late and too busy. Check them and suggest which ones to drop.

> I rated the sounds. Read my answers and make the next version.

After updating motionmind-sfx, run `skill install` again.

## Commands

| Command | What it does |
|---|---|
| `check <project> [--frames]` | compares plan and project; exit code 1 when something is wrong |
| `listen <project>` | picks the moments to listen to, and prints the answers once given |
| `ui <project> [--port 4320]` | the page to play and rate them, on your computer only |
| `rate <project> <n> --verdict <v> [--note "…"] [--by <name>]` | records what someone said elsewhere |
| `list [--query <word>] [--category <name>] [--unlicensed]` | the sounds you have, with length, peak, loudness and licence |
| `scan` | measures your own library and updates its `catalog.json` |
| `skill install [<folder>] [--force]` | installs or updates the agent skill |

`<project>` is a folder with a HyperFrames `index.html`. Sounds belong in `assets/sfx/` as `<audio>` clips of `index.html`. The
plan is read from `plan/sfx.md` (or `--plan <file>`), the video is the newest file in `renders/` (or `--video <file>`).

[MotionMind](https://github.com/Motion-Minds/motionmind-video) is not needed, but its versions work too: give the folder
`runs/v<N>-<slug>`, and the plan and `TASTE.md` of the campaign are used.

## Sounds

22 CC0 sounds are included: clicks, pops, whooshes, risers, impacts, chimes, alerts and glitches. To use your own, make one
folder per category, point `MOTIONMIND_SFX` at the parent folder (or use `~/.motionmind/sfx`), and run `motionmind-sfx scan`.
Then fill in `source` and `license` in its `catalog.json`: `check` reports every sound without a recorded licence.

## What it cannot do

- It does not know whether a sound *fits*. That is what the listening page is for.
- It checks HyperFrames projects, not a finished MP4 from elsewhere, and it does not mix or master.
- Music and voice are measured together, and two sounds that hide each other only in some frequencies are not noticed.
- "The picture moves most …" is a hint; a bigger movement close by causes the same note.
- Developed on macOS and tested on Linux. Windows is untested; reports are welcome.

## Privacy

There is no account and no telemetry. Your project and ratings stay on your computer, and the listening page answers only on
`127.0.0.1`. `check --frames` downloads and runs HyperFrames through `npx`, with its telemetry switched off, and your project
loads whatever it links to.

## Contributing

Bug reports, ideas and CC0 sounds are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[code of conduct](CODE_OF_CONDUCT.md). Please report security problems [privately](SECURITY.md). Changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## Licence

Code and skill are [MIT](LICENSE). The bundled sounds are [CC0 1.0](library/LICENSE.md): use them in personal and commercial
videos without credit. Sounds you add keep their own licence. Origins and thanks are in [NOTICE.md](NOTICE.md).
