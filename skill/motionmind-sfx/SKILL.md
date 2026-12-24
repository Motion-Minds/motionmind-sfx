---
name: motionmind-sfx
license: MIT
description: "Plan, choose, place and check the sound effects of a HyperFrames video (HTML rendered to video), with or without MotionMind. Use when the user asks for SFX, sound effects, sound design, whoosh/click/pop/riser/impact sounds or an SFX plan, or says the sound is late, too loud, too busy, cheap or missing. Also use it at the storyboard and build steps of any HyperFrames video that has sound effects."
---

# MotionMind SFX: plan first, then place, then check

You cannot hear. So decide on paper why each sound exists, place it by its measured loudest moment, check the numbers, and
hand a person a short list of moments to listen to. Never say that something sounds good.

This skill covers sound effects, not the music, the voice-over or the master loudness. Talk to the user in their language.

`<project>` below is the folder with the film's `index.html`. For a MotionMind version give `…/runs/v<N>-<slug>`; its plan,
`manifest.json` and `TASTE.md` are then the campaign's.

## 1. Plan (together with the storyboard)

Go through the storyboard beat by beat and ask: **would a viewer miss this sound?** If not, the moment stays silent.
Write `<project>/plan/sfx.md`:

```markdown
# SFX plan: <film>
Led by: music | voice | effects only
Palette: <one material family, e.g. soft plastic + air> · Avoid: <e.g. no chime on the logo>

| Time | Event | Sound | Level | Why |
|---|---|---|---|---|
| 2.00 | cut to the dashboard | whoosh-soft | -2 | biggest change of place |
| 4.10 | cards appear | — | | the music carries it |
| 6.50 | tap on "Pay" | click | -7 | the action the film is about |
```

- **Time**: the film second where the *loudest point* of the sound lands: the frame of the cut, contact or landing. One number.
- **Sound**: file name without extension, or `—` for a moment that is silent on purpose. Layers get one row each.
- **Level**: dB against the music around that moment (starting values in `references/sound-map.md`). The check holds you to it,
  ±3 dB. With effects only, give the loudest one 0 and the others how far below it they are.
- Another cut with its own times needs its own plan: `--plan <file>` (MotionMind: `plan/sfx-<version>.md` is found by itself).

How many:
| The film is led by | Budget |
|---|---|
| music or voice | 2–5 accents in a short promo. Clicks in a product demo come on top, one voice for all of them |
| effects only | dense, roughly 7–15 moments per 10 s, no hole longer than about 3 s |

Most cuts get nothing. An effects-only film rarely reaches −14 LUFS, the usual level online, without squashing it: say so
**now**, and offer a quiet music bed.

Show the table in chat and wait for approval. Without a storyboard (SFX for a finished version), take the times from
the code (GSAP positions, `data-start`), never from where existing sounds happen to sit, and confirm them on the frames (step 4).

## 2. Find the sounds

In this order, stopping at the first that fits (`references/sources.md`):
1. `motionmind-sfx list --query <word>`: the user's library, or the bundled CC0 pack.
2. earshot, only if it is already installed or the user agrees to install it.
3. Nothing fits: leave the moment silent and tell the user which sound is missing. Never pass off a stand-in as the thing.

Copy each file into the project's `assets/sfx/`. A sound that is not in the catalogue needs an entry with `file`,
`source` and `license` in `manifest.json`.

## 3. Place by the peak

`motionmind-sfx list` prints `peak` (seconds from the start of the file to its loudest moment) and `LUFS` (how loud that is):

```
data-start = Time − peak          whoosh-soft, peak 0.29, on a cut at 2.00  →  data-start="1.71"
```

Starting a whoosh "just before the cut" is the usual mistake: its peak then comes late. A riser starts nearly its whole
length early. If the result is negative, skip that much of the file with `data-media-start` and use `data-start="0"`.

Equal `data-volume` is not equal loudness; files differ by more than 15 dB. Start with 0.3, run the check and set the
`data-volume` it prints.

SFX clips go in the root `index.html`, never in a scene file, so their times are film times:

```html
<audio id="sfx-cut-dashboard" class="clip" src="assets/sfx/whoosh-soft.ogg" data-start="1.71" data-duration="0.8"
       data-volume="0.2" data-track-index="20"></audio>
```

Clips that overlap need different `data-track-index` values; start at 20. If `.editing.json` exists (MotionMind), the user is
editing: do not touch the project.

## 4. Check

```bash
motionmind-sfx check <project> --frames
```

Run it after every change to the picture, the timing or the sounds, and before rendering (without `--frames` it is
faster, for changes to volumes only).
- **Frames: open every sheet it lists.** One row per planned time, the planned moment outlined in red. Ask of each row: is this
  the frame of the cut, contact or landing? The check compares clips with the plan; only you can see that the plan names
  the wrong moment. `picture moves most 3.25–3.50s` beside a sound at 3.00 is the typical sign, but
  a bigger movement close by gives the same note: the frames decide.
- `✗` problems: fix all of them. A sound at the wrong time or level comes with the `data-start` or `data-volume` to set. If
  the picture moved, change the plan's Time first, then the clip. Never change a Time or Level only to make the check pass: an
  approved Level changes when the user agrees.
- `!` notes: decide. A riser over a still picture is fine, a click without a visible tap is not. "May not be heard"
  compares overall loudness only; a bright click can still cut through dark music.

After the render, read the LUFS and true peak. Peaks over the limit: lower the loudest effect, not the whole mix.

## 5. Hand over

You cannot hear whether a sound fits; the user can. After the final render:

```bash
motionmind-sfx listen <project>      # picks the moments, prints the answers
motionmind-sfx ui <project>          # the page to play and rate them; keep it running, give the user its address
```

It picks at most five moments (barely audible, loudest, first, last, first use of a sound). Tell the user what was measured,
which moments are silent on purpose, which sounds are missing, and ask them to rate the moments on that page,
once with headphones and once on a phone speaker. If they answer in chat instead, pass on
what they said, never your own guess:

```bash
motionmind-sfx rate <project> <n> --verdict too-loud --note "their words" --by "their name"
```

Verdicts: `fits`, `too-loud`, `too-quiet`, `wrong-sound`, `off-time`, `not-needed`. Run `listen` again to read the answers;
a new render starts a new list. Every answer is also a line in `TASTE.md` under Feedback rules: read those lines before
planning sounds for another cut or film of this project, keep what fits and do not bring back what was rejected. When the same
answer comes twice, write the preference itself ("no whoosh on cuts") at the top of that section.

## Load only what you need
| Task | Read |
|---|---|
| Which sound for which event, levels, layering, the usual mistakes | `references/sound-map.md` |
| Libraries, earshot, licences | `references/sources.md` |
