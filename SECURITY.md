# Security policy

Fixes go into the latest version and the `main` branch.

Please do not open a public issue for a security problem. Report it privately on GitHub: **Security → Report a vulnerability**
on https://github.com/Motion-Minds/motionmind-sfx, with the version, the steps and the impact you see.

## Scope
- `motionmind-sfx ui` has no login. It listens on `127.0.0.1` only, refuses other host names, accepts writes only from its own
  page, and serves that page and the one video. A way around any of these is a vulnerability.
- The tool runs `ffmpeg`, `ffprobe` and `npx hyperframes` on your project; `--frames` opens the project in a browser. Treat a
  project from someone else like any code you run.
