// The listening page. Text from the project is only ever set as textContent.
const $ = (id) => document.getElementById(id);
const video = $("video");
const NAME = "motionmind-sfx.name";
$("name").value = localStorage.getItem(NAME) ?? "";
$("name").addEventListener("input", () => localStorage.setItem(NAME, $("name").value));

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

function message(text) {
  $("message").textContent = text;
  $("message").hidden = !text;
}

async function post(url, data = {}) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const value = await res.json();
  if (!res.ok) throw new Error(value.error);
  return value;
}

let stop = null;
/** Play the seconds around a moment; give up control as soon as the person pauses or moves elsewhere. */
async function play(at, around, button) {
  const again = button.classList.contains("on");
  stop?.();
  video.pause();
  if (again) return;
  const label = button.textContent;
  let timer;
  // The jump to the moment is itself a seek, and a late one while the video still loads: only leaving the moment counts.
  const left = () => (video.currentTime < at - around - 0.2 || video.currentTime > at + around + 0.2) && end();
  const paused = () => video.paused && end();
  const end = () => {
    clearInterval(timer);
    video.removeEventListener("pause", paused);
    video.removeEventListener("seeking", left);
    button.classList.remove("on");
    button.textContent = label;
    stop = null;
  };
  stop = end;
  button.classList.add("on");
  button.textContent = label.replace("▶", "■");
  video.currentTime = Math.max(0, at - around);
  try {
    await video.play();
  } catch {
    if (stop === end) end();
    return;
  }
  if (stop !== end) return;
  video.addEventListener("pause", paused);
  video.addEventListener("seeking", left);
  timer = setInterval(() => video.currentTime >= at + around && video.pause(), 30);
}

function progress(moments) {
  const rated = moments.filter((m) => m.verdict).length;
  $("progress").textContent = rated === moments.length ? "✓ all rated" : `${rated} of ${moments.length} rated`;
}

function row(m, moments, verdicts, around) {
  const what = `${m.sounds.join(" + ")} at ${m.at_s.toFixed(2)} s`;
  const button = el("button", { type: "button", className: "play", textContent: `▶ ${m.at_s.toFixed(2)}s`, ariaLabel: `Play ${what}` });
  button.addEventListener("click", () => play(m.at_s, around, button));
  const note = el("input", { value: m.verdict?.note ?? "", placeholder: "Note (optional), e.g. too playful for this brand", maxLength: 500, ariaLabel: `Note about ${what}` });
  const save = el("button", { type: "submit", textContent: "Save note", hidden: true });
  const chips = Object.entries(verdicts).map(([value, text]) => {
    const chip = el("button", { type: "button", className: "chip", textContent: text });
    chip.addEventListener("click", () => rate(value));
    return [value, chip];
  });
  const show = () => {
    for (const [value, chip] of chips) chip.setAttribute("aria-pressed", String(m.verdict?.value === value));
    save.hidden = !m.verdict || note.value.trim() === (m.verdict.note ?? "");
    progress(moments);
  };
  const rate = async (verdict) => {
    for (const [, chip] of chips) chip.disabled = true;
    try {
      m.verdict = (await post("/api/rate", { id: m.id, verdict, note: note.value, by: $("name").value })).moment.verdict;
      message("");
    } catch (err) {
      message(err.message);
    }
    for (const [, chip] of chips) chip.disabled = false;
    show();
  };
  note.addEventListener("input", show);
  const form = el("form", { className: "note" }, note, save);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (m.verdict) rate(m.verdict.value);
  });
  const group = el("div", { className: "chips", role: "group", ariaLabel: `Rating for ${what}` }, ...chips.map(([, chip]) => chip));
  const title = el("div", {}, el("b", { textContent: m.sounds.join(" + ") }), m.event ? ` · ${m.event}` : "");
  const item = el("li", {}, button, el("div", { className: "body" }, title, el("div", { className: "question", textContent: m.question }), group, form));
  show();
  return item;
}

try {
  const { name, list, warnings, verdicts, around } = await post("/api/list");
  document.title = `${name} · Listen to the effects`;
  video.src = `/video?v=${encodeURIComponent(list.video)}`;
  message(warnings.join("\n"));
  $("moments").replaceChildren(...list.moments.map((m) => row(m, list.moments, verdicts, around)));
} catch (err) {
  $("progress").textContent = "";
  message(err.message);
}
