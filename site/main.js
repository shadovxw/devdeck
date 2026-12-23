"use strict";

document.documentElement.classList.add("js");

/* --- Download: link straight to the newest installer ------------------------------------ */

// The file name has the version in it, so ask GitHub for it. If that fails, the buttons keep
// their plain link to the release page.
const REPO = "shadovxw/devdeck";
async function findInstaller() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) return;
  const release = await res.json();
  const file = release.assets.find((a) => /^devdeck-setup-[\d.]+\.exe$/.test(a.name));
  if (!file || !file.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`)) return;
  for (const a of document.querySelectorAll("[data-download]")) a.href = file.browser_download_url;
  const mb = (file.size / 1e6).toFixed(1);
  document.getElementById("version").textContent = `Version ${release.tag_name.replace(/^v/, "")} · ${mb} MB · Windows`;
}
findInstaller().catch(() => {});

/* --- The D ------------------------------------------------------------------------------- */

const mover = document.getElementById("mover");
const stage = mover.parentElement;
const sections = [...document.querySelectorAll("section")];
const rider = document.getElementById("rider");
const fill = document.getElementById("fill");
const still = matchMedia("(prefers-reduced-motion: reduce)");

// build it in 3D: stacked slices give the D its depth, the prompt floats in front
const NS = "http://www.w3.org/2000/svg";
function layer(part, z, dim) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "-8 -8 336 336");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", part);
  svg.append(use);
  if (dim) svg.style.filter = `brightness(${dim})`;
  mover.append(svg);
  return { el: svg, z };
}
mover.querySelector("[data-flat]").remove();
const stem = [];
const ribbon = [];
for (let i = 9; i >= 0; i--) {
  const dim = i ? 0.55 - i * 0.025 : 0;
  stem.push(layer("#mark-stem", -i * 4, dim));
  ribbon.push(layer("#mark-ribbon", -i * 4, dim));
}
const prompt = layer("#mark-prompt", 26);

// one pose per section, in page order: x and y in % of the window, scale, turn, tilt, how far the parts come apart
const wide = [
  { x: 0, y: -17, s: 0.95, ry: -14, rx: 6, open: 0 }, // hero
  { x: 23, y: 0, s: 0.9, ry: -34, rx: 8, open: 1 }, // stacks
  { x: -23, y: 0, s: 0.9, ry: 34, rx: -6, open: 0.15 }, // logs
  { x: 23, y: 0, s: 0.9, ry: -42, rx: 4, open: 0.7 }, // git
  { x: -23, y: 0, s: 0.9, ry: 24, rx: 12, open: 0.4 }, // docker and hosts
  { x: 23, y: 0, s: 0.9, ry: 360, rx: 0, open: 0 }, // claude code
  { x: -23, y: 0, s: 0.9, ry: 388, rx: 6, open: 0 }, // privacy
  { x: 23, y: 0, s: 0.9, ry: 326, rx: 8, open: 0.5 }, // install
  { x: 0, y: -17, s: 0.8, ry: 360, rx: 0, open: 0 }, // download
];
// on a phone the D sits above the text, and its parts barely separate or the prompt drifts off it
const last = wide.length - 1;
const narrow = wide.map((k, i) => {
  if (i === 0) return { ...k, y: -16, s: 0.9 };
  if (i === last) return { ...k, y: -16, s: 0.8 };
  return { ...k, x: 0, y: -26, s: 0.65, open: k.open * 0.2 };
});

function target() {
  const poses = innerWidth > 820 ? wide : narrow;
  // reduced motion: the D steps from place to place with the section, and never turns or glides
  if (still.matches) {
    const middle = scrollY + innerHeight / 2;
    const at = Math.max(0, sections.findLastIndex((s) => s.offsetTop <= middle));
    return { ...poses[at], ry: 0, rx: 0, open: 0, o: 1 };
  }
  let i = 0;
  while (i < last - 1 && scrollY >= sections[i + 1].offsetTop) i++;
  const from = sections[i].offsetTop;
  const to = sections[i + 1].offsetTop;
  let f = Math.min(1, Math.max(0, (scrollY - from) / (to - from)));
  // on a phone the text scrolls over the D, so it fades until the next section has arrived
  const o = poses === narrow ? 1 - 0.85 * Math.sin(Math.PI * f) : 1;
  f = f * f * (3 - 2 * f); // ease in and out
  const out = { o };
  for (const key in poses[i]) out[key] = poses[i][key] + (poses[i + 1][key] - poses[i][key]) * f;
  return out;
}

const now = target();
function frame(t) {
  const goal = target();
  const k = still.matches ? 1 : 0.1;
  for (const key in goal) now[key] += (goal[key] - now[key]) * k;
  stage.style.opacity = now.o; // on the stage: on the mover it would flatten the 3D
  const idle = still.matches ? 0 : Math.sin(t / 1400);
  mover.style.transform = `translate3d(${now.x}vw, ${now.y + idle * 0.7}vh, 0) scale(${now.s}) rotateX(${now.rx}deg) rotateY(${now.ry + idle * 5}deg)`;
  for (const l of stem) l.el.style.transform = `translate3d(${-now.open * 11}%, 0, ${l.z - now.open * 30}px)`;
  for (const l of ribbon) l.el.style.transform = `translate3d(${now.open * 5}%, 0, ${l.z}px)`;
  prompt.el.style.transform = `translateZ(${prompt.z + now.open * 90}px)`;

  const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
  fill.style.transform = `scaleY(${p})`;
  rider.style.top = `calc(${p * 100}% - ${p * 20}px)`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* --- Sections rise in as they arrive ----------------------------------------------------- */

const seen = new IntersectionObserver(
  (entries) => {
    for (const e of entries) e.target.classList.toggle("in", e.isIntersecting);
  },
  { threshold: 0.2 },
);
for (const el of document.querySelectorAll(".reveal")) seen.observe(el);
