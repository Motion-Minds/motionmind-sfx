import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { listen, pickMoments, rate, readList } from "../src/listen.ts";
import { openProject } from "../src/project.ts";
import { createServer } from "../src/server.ts";
import { cli, rendered, skip, tempDir } from "./helpers.ts";

test("the moments to listen to: at most five, the doubtful ones first, in film order", () => {
  const at = (lands: number, sound: string, level = -20, covered = false) => ({ lands, sound, level, covered, event: "" });
  const picked = pickMoments([at(1, "riser"), at(2, "whoosh"), at(3, "click"), at(4, "click"), at(5, "click", -20, true), at(6, "boom", -5), at(6.1, "shimmer"), at(7, "click"), at(9, "chime")]);
  assert.deepEqual(picked.map((m) => [m.id, m.at_s, m.sounds.join("+"), m.question]), [
    [1, 1, "riser", "Is it the right way to start?"],
    [2, 2, "whoosh", "Does this sound fit what you see?"],
    [3, 5, "click", "Can you hear it at all?"],
    [4, 6, "boom+shimmer", "Is it too loud for this moment?"],
    [5, 9, "chime", "Does it round off the film?"],
  ]);
  assert.deepEqual(pickMoments([]), []);
});

test("ratings are kept beside the project and in TASTE.md, and a new render asks for a new list", { skip }, async (t) => {
  const v = rendered(tempDir(t));
  const p = openProject(v.root);
  const taste = path.join(v.root, "TASTE.md");
  assert.throws(() => rate(p, { id: 1, verdict: "fits" }), /No listening list yet/);
  fs.writeFileSync(taste, "# TASTE\n\n## 6. Feedback rules (append-only)\n- \n\n## Notes\nkeep me\n");
  await listen(p);
  rate(p, { id: 1, verdict: "too-loud", by: "Kim" });
  rate(p, { id: 1, verdict: "wrong-sound", note: "too playful\n## for us", by: "Kim" });
  assert.match(fs.readFileSync(taste, "utf8"), /^# TASTE\n\n## 6\. Feedback rules \(append-only\)\n- SFX film · 2\.00 s · whoosh-soft · cut: \*\*wrong sound\*\* "too playful ## for us" \(Kim, [\d-]+\)\n\n## Notes\nkeep me\n$/);
  assert.equal((await listen(p)).list.moments[0].verdict?.value, "wrong-sound", "asking again keeps the answers");
  assert.throws(() => rate(p, { id: 2, verdict: "fits" }), /No moment #2/);
  assert.throws(() => rate(p, { id: 1, verdict: "toString" as "fits" }), /Unknown verdict/);

  fs.writeFileSync(v.video, "second render");
  assert.deepEqual(readList(p), { list: null, outdated: true });
  assert.throws(() => rate(p, { id: 1, verdict: "fits" }), /rendered again/);
  assert.equal((await listen(p)).list.moments[0].verdict, null);
  fs.writeFileSync(path.join(v.root, ".sfx", "listen.json"), "{ not json");
  assert.deepEqual(readList(p), { list: null, outdated: false });
});

test("listening and rating from the command line, without a TASTE.md", { skip }, (t) => {
  const v = rendered(tempDir(t));
  assert.match(cli(["listen", v.root]).stdout, /#1 {2}2\.00 s · whoosh-soft · cut/);
  assert.match(cli(["rate", v.root, "one", "--verdict", "fits"]).stderr, /Moment must be a number/);
  assert.equal(cli(["rate", v.root, "1", "--verdict", "fits"]).code, 0);
  assert.match(fs.readFileSync(path.join(v.root, "TASTE.md"), "utf8"), /## Feedback rules \(append-only\)\n- SFX film · 2\.00 s · whoosh-soft · cut: \*\*fits\*\* \(listener/);
  fs.rmSync(v.video);
  assert.match(cli(["listen", v.root]).stderr, /No rendered video found/);
});

/** Requests with headers a browser would not let a page choose. */
async function serve(t: TestContext, root: string) {
  const server = createServer(() => openProject(root));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;
  const send = (method: string, url: string, headers: Record<string, string> = {}, body = "") =>
    new Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string }>((done, fail) => {
      const req = http.request({ host: "127.0.0.1", port, method, path: url, headers }, (res) => {
        let text = "";
        res.on("data", (d) => (text += d)).on("end", () => done({ status: res.statusCode!, headers: res.headers, text }));
      });
      req.on("error", fail).end(body);
    });
  return { origin, send };
}

test("the page lists, plays and rates", { skip }, async (t) => {
  const v = rendered(tempDir(t));
  const { origin, send } = await serve(t, v.root);
  for (const url of ["/", "/app.js", "/style.css"]) assert.equal((await send("GET", url)).status, 200, url);
  const list = JSON.parse((await send("POST", "/api/list", { origin })).text);
  assert.deepEqual([list.name, list.list.moments.length, list.around], ["film", 1, 1.5]);
  const saved = await send("POST", "/api/rate", { origin }, JSON.stringify({ id: 1, verdict: "too-quiet", note: "on a phone", by: "Kim" }));
  assert.equal(JSON.parse(saved.text).moment.verdict.value, "too-quiet");
  assert.match(fs.readFileSync(path.join(v.root, "TASTE.md"), "utf8"), /too quiet\*\* "on a phone" \(Kim/);
  assert.equal((await send("POST", "/api/rate", { origin }, '{"id":1,"verdict":"great"}')).status, 400);
  assert.equal((await send("POST", "/api/rate", { origin }, "nonsense")).status, 400);
  const part = async (range: string) => { const r = await send("GET", "/video", { range }); return [r.status, r.text, r.headers["content-range"]]; };
  assert.deepEqual(await part("bytes=2-4"), [206, "234", "bytes 2-4/10"]);
  assert.deepEqual(await part("bytes=7-"), [206, "789", "bytes 7-9/10"]);
  assert.deepEqual(await part("bytes=-2"), [206, "89", "bytes 8-9/10"]);
  assert.equal((await part("bytes=10-"))[0], 416);
  assert.equal((await send("GET", "/video")).text, "0123456789");
});

test("other sites cannot use the page, and it serves no other file", { skip }, async (t) => {
  const v = rendered(tempDir(t));
  const { origin, send } = await serve(t, v.root);
  const rating = '{"id":1,"verdict":"fits"}';
  assert.equal((await send("GET", "/", { host: "evil.example" })).status, 403);
  assert.equal((await send("POST", "/api/rate", {}, rating)).status, 403);
  assert.equal((await send("POST", "/api/rate", { origin: "http://evil.example" }, rating)).status, 403);
  assert.equal((await send("PUT", "/api/rate", { origin }, rating)).status, 403);
  for (const url of ["/../package.json", "/index.html", "/plan/sfx.md", "/%2e%2e/package.json", "/constructor"]) assert.equal((await send("GET", url)).status, 404, url);
  assert.equal((await send("POST", "/api/rate", { origin }, "x".repeat(20_000))).status, 400);
  assert.ok(!fs.existsSync(path.join(v.root, "TASTE.md")));
});
