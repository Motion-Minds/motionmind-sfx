// `motionmind-sfx ui`: one local page to play the moments of one video and rate them. It has no login, so it listens on
// this computer only, refuses other host names (DNS rebinding) and takes writes only from its own page. It serves the
// page, the video and nothing else.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { PACKAGE, UserError } from "./files.ts";
import { isSfxVerdict, LISTEN_AROUND, listen, rate, SFX_VERDICTS } from "./listen.ts";
import type { Project } from "./project.ts";

const PAGE: Record<string, [string, string]> = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
};
const VIDEO: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime" };
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const MAX_BODY = 10_000;

/** Null when the request may proceed, else why it is refused. */
export function refusal(req: { method?: string; headers: http.IncomingHttpHeaders }): string | null {
  const host = req.headers.host ?? "";
  if (!LOCAL.test(host)) return "host not allowed";
  if (req.method === "GET" || req.method === "HEAD") return null;
  if (req.method !== "POST") return "method not allowed";
  return req.headers.origin === `http://${host}` ? null : "origin not allowed";
}

async function body(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  let text = "";
  for await (const part of req) if ((text += part).length > MAX_BODY) throw new UserError("Request too large.");
  let value: unknown;
  try {
    value = JSON.parse(text || "{}");
  } catch {
    throw new UserError("Invalid request.");
  }
  if (!value || typeof value !== "object") throw new UserError("Invalid request.");
  return value as Record<string, unknown>;
}

/** The video, whole or the byte range the browser asks for (needed to seek). */
function sendVideo(req: http.IncomingMessage, res: http.ServerResponse, file: string) {
  const { size } = fs.statSync(file);
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  const range = m && (m[1] || m[2]) ? m : null;
  const from = !range ? 0 : range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const to = range?.[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (from > to) return void res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
  res.writeHead(range ? 206 : 200, {
    "Content-Type": VIDEO[path.extname(file).toLowerCase()] ?? "application/octet-stream",
    "Content-Length": to - from + 1,
    "Accept-Ranges": "bytes",
    ...(range ? { "Content-Range": `bytes ${from}-${to}/${size}` } : {}),
  });
  if (req.method === "HEAD") return void res.end();
  const stream = fs.createReadStream(file, { start: from, end: to });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

/** `open` looks the project up again for each request, so a new render is picked up while the page is open. */
export function createServer(open: () => Project, opts: { library?: string } = {}): http.Server {
  const json = (res: http.ServerResponse, status: number, value: unknown) =>
    void res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }).end(JSON.stringify(value));
  return http.createServer(async (req, res) => {
    res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      const refused = refusal(req);
      if (refused) return json(res, 403, { error: refused });
      const { pathname } = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "POST") {
        const data = await body(req);
        const project = open();
        if (pathname === "/api/list") {
          const { list, warnings } = await listen(project, opts);
          return json(res, 200, { name: project.label, list, warnings, verdicts: SFX_VERDICTS, around: LISTEN_AROUND });
        }
        if (pathname === "/api/rate") {
          if (!isSfxVerdict(data.verdict)) throw new UserError("Unknown rating.");
          const text = (v: unknown) => (typeof v === "string" ? v : "");
          return json(res, 200, { moment: rate(project, { id: Number(data.id), verdict: data.verdict, note: text(data.note), by: text(data.by) }) });
        }
        return json(res, 404, { error: "not found" });
      }
      if (pathname === "/video") {
        const { video } = open();
        return video ? sendVideo(req, res, video) : json(res, 404, { error: "no video" });
      }
      const page = Object.hasOwn(PAGE, pathname) ? PAGE[pathname] : null;
      if (!page) return json(res, 404, { error: "not found" });
      res.writeHead(200, { "Content-Type": page[1], "Cache-Control": "no-store" }).end(fs.readFileSync(path.join(PACKAGE, "web", page[0])));
    } catch (err) {
      if (!(err instanceof UserError)) console.error(err);
      if (res.headersSent) return void res.destroy();
      json(res, err instanceof UserError ? 400 : 500, { error: err instanceof UserError ? err.message : "Something went wrong; see the terminal." });
    }
  });
}
