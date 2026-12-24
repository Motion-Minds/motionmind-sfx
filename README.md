<div align="center">

# motionmind-sfx

**Sound effects for videos your coding agent makes: planned first, placed on the frame, checked, then judged by your ears.**

[![ci](https://github.com/Motion-Minds/motionmind-sfx/actions/workflows/ci.yml/badge.svg)](https://github.com/Motion-Minds/motionmind-sfx/actions/workflows/ci.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-1f4b43)](LICENSE)
[![Sounds: CC0](https://img.shields.io/badge/sounds-CC0-1f4b43)](library/LICENSE.md)

[Why](#why) · [What it is good for](#what-it-is-good-for) · [How it works](#how-it-works) · [Install](#install) · [Commands](#commands) · [Sounds](#sounds) · [Limits](#what-it-cannot-do)

<img src="docs/demo.gif" width="100%" alt="An eight-second film plays above its sound timeline. The planned moments are listed beside it: a whoosh as the green panel slides in, a click on Pay and a success sound when Paid lands light up as they happen; two other moments are silent on purpose">

<sub>The example film and its plan. A GIF has no sound: <a href="examples/demo/renders/demo.mp4">play the video</a> to hear it.</sub>

</div>

motionmind-sfx is a command-line tool and an agent skill for [HyperFrames](https://github.com/heygen-com/hyperframes)
projects, where a coding agent such as Claude Code or Codex writes a video as HTML. It measures what can be measured about the
sound effects, tells the agent which values to set, and asks you about the rest.

## Why

An agent can write a whole motion graphic, but **it cannot hear**. So it guesses, and the same things go wrong each time.

### Sounds land late

A whoosh swells before it is loud. Start it when the cut happens, as an agent will, and you hear it after the cut.
motionmind-sfx finds the loudest point of every file and puts *that* on the frame.

<img src="docs/peak.svg" width="100%" alt="The same whoosh twice. Started on the cut, its loudest point comes 0.29 seconds late, about 9 frames. Started earlier, its loudest point is exactly on the cut">

### The volume is a guess

`data-volume="0.3"` says nothing about how loud a sound is, because the files themselves differ. Below, five of the bundled
sounds at the same setting. motionmind-sfx measures each one against the music playing at that moment, and prints the volume that
gives the level you planned.

<img src="docs/loudness.svg" width="100%" alt="Five sounds at the same volume setting, from sparkle at minus 3.9 LUFS to click at minus 22.9 LUFS: 19 dB apart">

### Everything gets a sound

A whoosh on every cut and a pop on every card soon sound cheap. So the plan comes first, every sound needs a reason, and
silence is a decision that is written down too. In the film above, two of the five moments stay silent on purpose.

### Nobody asks you

Numbers can say that a sound is late, never that it is *wrong for this brand*. The tool picks a few moments worth hearing, you
rate them with a click, and your agent reads the answers before it plans the next video.

## What it is good for

| You have | Ask your agent | You get |
|---|---|---|
| **A new promo or product demo** | "Plan the sound effects for this video and show me the plan first." | a short table to approve before anything is placed |
| **A video whose sound feels off** | "The effects feel late and too busy. Check them and suggest which to drop." | the exact `data-start` and `data-volume` for each sound that is off |
| **A film without music** | "This one has effects only. Plan them." | levels compared with the loudest effect, and a budget for a denser film |
| **A second cut with other timing** | "Make the sound for the short version as well." | a plan of its own for that cut, checked separately |
| **Commercial work** | "Check the licences of the sounds." | every sound without a recorded licence, before you publish |
| **Feedback from a client** | "Ana says the click is too loud. Record it." | the comment saved with the moment and the name, for the next version |
| **A render script** | run `motionmind-sfx check <project>` in it | exit code 1 when a sound is late, missing or at the wrong level |

## How it works

<img src="docs/flow.svg" width="100%" alt="Four steps: Plan, written by your agent and approved by you; Place, by each sound's loudest point; Check, where the tool measures and prints the fixes; Listen, where you rate at most five moments. Your answers go into TASTE.md and steer the next plan">

### 1. Plan

The agent writes `plan/sfx.md`: which moments get a sound, which stay silent, and why. You approve it. This one is in
[`examples/demo`](examples/demo/plan/sfx.md):

| Time | Event | Sound | Level | Why |
|---|---|---|---|---|
| 0.30 | title fades in | — | | the music opens the film |
| 2.00 | green panel slides in | whoosh-soft | -2 | the only change of place |
| 2.80 | order rows appear | — | | the music carries it |
| 4.50 | tap on "Pay" | click | -6 | the action the film is about |
| 5.40 | "Paid" lands | success | -5 | the result |

`Time` is where the loudest point lands. `Level` is in dB against the music around that moment.

### 2. Place

Each sound becomes an `<audio>` clip that starts early enough: a whoosh that is loudest after 0.29 s starts at 1.71 to land
on 2.00.

### 3. Check

Before you render, `check` compares the plan with the project: timing, levels, missing or unplanned sounds, licences, too many
effects. What is off comes with the value to set. This is the example film with every effect at volume 0.3:

```text
✗ sfx-panel: whoosh-soft is 4 dB louder than planned → set data-volume="0.19"
✗ sfx-pay: click is 7 dB quieter than planned → set data-volume="0.69"
✗ sfx-done: success is 8 dB louder than planned → set data-volume="0.12"
✗ sfx-done: success lands 0.09 s early → set data-start="5.39"
```

And this is what setting those values does:

<img src="docs/check.svg" width="100%" alt="In the first attempt whoosh-soft is 4 dB too loud, click 7 dB too quiet and success 8 dB too loud. After setting the printed values all three are at their planned level">

A plan can also name the wrong moment. With `--frames` you see the picture around every planned time, the planned moment
outlined in red:

<img src="docs/frames.png" width="100%" alt="Three rows of seven frames: the panel sliding in, the tap on Pay, and Paid landing. The frame at the planned time is outlined in red in each row">

### 4. Listen

After rendering, `ui` opens a page with at most five moments: the ones that may be hard to hear, the loudest, the first, the
last, and sounds used for the first time. Your ratings are saved in `TASTE.md`, and the agent reads them before planning the
next video.

<img src="docs/listen.jpg" width="100%" alt="The listening page: the video on the left, the sound effects on the right, each with a play button and ratings such as Fits, Too loud and Wrong sound">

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

Then ask in your own words, as in [the table above](#what-it-is-good-for). To start, and once you have listened:

> Use the motionmind-sfx skill. Plan the sound effects for this video and show me the plan first.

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

22 CC0 sounds are included, free for commercial videos without credit: clicks, pops, whooshes, risers, impacts, chimes, alerts
and glitches.

<img src="docs/sounds.svg" width="100%" alt="The loudness of each of the 22 bundled sounds over time, with its loudest point marked: at the start of a click, in the middle of a whoosh, at the very end of a riser">

To use your own, make one folder per category, point `MOTIONMIND_SFX` at the parent folder (or use `~/.motionmind/sfx`), and run
`motionmind-sfx scan`. Then fill in `source` and `license` in its `catalog.json`: `check` reports every sound without a recorded
licence.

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
