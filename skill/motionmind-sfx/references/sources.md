# Where sounds come from

## 1. The catalogue
```bash
motionmind-sfx list --query whoosh     # id · length · peak · loudness · licence · file
motionmind-sfx list --unlicensed       # must not ship in commercial work
```
The user's library is `--library`, `$MOTIONMIND_SFX` or `~/.motionmind/sfx` (one folder per category); without one, the bundled CC0 pack. `peak ?` means the library was scanned by an older version: run
`motionmind-sfx scan`. After adding sounds, scan and fill `source`, `license` and `tags` in its `catalog.json`.

File names can mislead. Compare length, peak and loudness with what the moment needs: a "swipe" of 0.03 s is a click.

## 2. earshot (optional)
[earshot](https://github.com/Leonxlnx/earshot) (MIT) renders effects from a text request on the CPU. Check with
`earshot --help`. If it is missing, **ask before installing**: it needs Python 3.10+ and about 350 MB, and comes from GitHub
(the `earshot` package on PyPI is another project).

```bash
earshot make "a camera shutter" -o camera-shutter.wav
```
- Name the thing first, then the character: "a wooden drawer closing, soft". English.
- Read the answer. Use the file only if it says `clean`. `earshot makes no X; … is only the nearest sound` means a stand-in:
  do not use it as X.
- Save it into the project's `assets/sfx/` under a plain name and record it. Its project states that everything it renders
  may be used commercially without credit.
- Its peak is not in the catalogue. `motionmind-sfx check` measures it and tells you the `data-start`.

## 3. The user, or a sound site
Suggest a page and let the user download, or ask before downloading. Read the licence on the sound's own page:

| Licence | In a commercial video |
|---|---|
| CC0, public domain | yes |
| CC BY | yes, with a credit (title, author, link, licence) in the video description; tell the user |
| A site's own free licence (Mixkit, Pixabay, …) | read its current terms; usually yes, but never share the raw file |
| CC BY-NC, CC BY-ND, CC BY-SA, "personal use", unclear | no |

## Recording it
One entry per file in `manifest.json`; `motionmind-sfx check` looks for `file` and `license`:

```json
{ "sfx": [
  { "file": "camera-shutter.wav", "source": "earshot, design success/shutter", "license": "free to use (earshot)", "added": "2026-01-31" }
] }
```
