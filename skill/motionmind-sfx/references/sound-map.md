# Which sound, how loud, and when none

Starting values for the plan, not laws. The user's taste in `TASTE.md` wins over this page.

## Event → sound
Names in `code` are in the bundled pack. Level = dB against the music at that moment, as printed by `motionmind-sfx check`
(loudest 0.1 s of the effect against the average of the music in the 3 s around it).

| On screen | Sound | Peak lands on | Level |
|---|---|---|---|
| Hard cut, fade | none; the music carries it | | |
| Big change of place, whip, zoom | whoosh as long as the move: `whoosh-fast`, `whoosh-soft`, `whoosh-low` | the cut, or the fastest frame | −6…0 |
| Card, badge or message appears | short pop or soft thump: `pop`, `open` | when it has nearly arrived | −8…−3 |
| Several items in a row | one sound for the first or the last, not each | that item | −8…−3 |
| Tap or click | one click voice for the whole film: `click`, `tap-soft` | the press frame | −11…−5 |
| Toggle, item locks in | `toggle` | the contact frame | −11…−5 |
| Counter runs up | none while running; `tick` on the final value | the value stops | −12…−6 |
| Typing | keys of one keyboard, at most ~12 per second; or none | each sounded key | −12…−6 |
| Success | `success`, `confirm` | the check mark is complete | 0…+4 |
| Error, problem | `error`, `glitch` | it appears | 0…+4 |
| Build-up to the reveal | `riser-short`, `riser-long`; at most one per film | 0.05–0.25 s before the hit | 0…+6 |
| The reveal | the music's own drop, plus at most one `impact-soft` or `impact-boom` | the reveal frame | +4…+10 |
| Logo, call to action | the music's ending; or one soft sound | the logo is readable | −2…+4 |
| Cursor moves, scrolling, progress, background drift | none | | |

**An approved film beats this table.** If the brand has one with effects, list its sounds in a plan without Levels, run the
check and use the dB it prints as the Levels for the next film.

With effects only, the loudest effect is the reference: Level 0 for the main hit, about −4 for whooshes, −8 to −12 for small
sounds.

**Chime or bell on the logo** is a matter of taste: some find it a warm signature, others a cliché. Ask once per brand and
write the answer in `TASTE.md`.

## Rules that prevent a cheap sound
- **One cause, one sound.** Every effect belongs to something visible. Once a kind of action has a sound, it has the same one,
  at the same level, every time.
- **Stay in one family of materials**, say soft plastic and air. A film where wood, glass and metal take turns sounds
  assembled from leftovers.
- **Small thing, small sound.** Short and bright for small, longer and lower for big. Length follows the movement.
- **Big moments are layers, not volume.** At most three (attack, body, a little air), all peaking on the same frame, one table
  row each. One such moment per film.
- **Silence makes the hit.** Dip the music 0.15–0.5 s before the reveal instead of a louder impact.
- **Repeats wear out.** The same file four times in a row is noticed; drop some, or alternate two close sounds. Clicks may repeat.
- **Under a voice**, put effects in the pauses and 6–10 dB lower.
- **Phones have no bass.** A hit that is only low end disappears; choose one with an audible attack.
- **Cut the tail** with `data-duration` and a short `data-fade-out` before the next sound that matters.

## What the user says → what to try
| Comment | First try |
|---|---|
| "Late" / "out of sync" | `motionmind-sfx check --frames`; then look at the frame: is the plan's Time really the contact? |
| "Too busy" | remove the sounds with the weakest Why; do not just turn everything down |
| "I can't hear it" | raise it toward its Level; then a brighter sound; then dip the music |
| "Too loud" / "sharp" | −3 to −6 dB; then a softer sound |
| "Cheap" / "random" | one family of materials, fewer sounds, lengths that match the movement |
| "Empty" | the longest hole at a visible movement; one sound there, not many |
