"use strict";

document.documentElement.classList.add("js");

/* --- Download ------------------------------------------------------------------------------ */

const REPO = "shadovxw/devdeck";
const buttons = document.querySelectorAll("[data-download]");

// On Windows the buttons start the download. The file name has the version in it, so ask GitHub for the
// newest one; if that fails, they keep their plain link to the release page.
async function findInstaller() {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
  if (!res.ok) return;
  const release = await res.json();
  const file = release.assets.find((a) => /^devdeck-setup-[\d.]+\.exe$/.test(a.name));
  if (!file || !file.browser_download_url.startsWith(`https://github.com/${REPO}/releases/download/`)) return;
  for (const a of buttons) a.href = file.browser_download_url;
  for (const el of document.querySelectorAll("[data-release]")) el.textContent = `${release.tag_name} · ${(file.size / 1e6).toFixed(1)} MB · `;
}

// Anywhere else there is nothing to install, so offer the project instead.
function offerGitHub() {
  for (const a of buttons) {
    a.href = `https://github.com/${REPO}`;
    a.textContent = "View on GitHub";
  }
  for (const el of document.querySelectorAll(".facts:not([data-warning])")) el.textContent = "devdeck runs on Windows. Open this page on your PC to download it.";
  document.querySelector("[data-warning]").hidden = true;
}

if (/Windows/.test(navigator.userAgent)) findInstaller().catch(() => {});
else offerGitHub();

/* --- Copy the terminal commands ----------------------------------------------------------- */

const copy = document.querySelector("[data-copy]");
if (navigator.clipboard) {
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(document.querySelector(".code code").textContent + "\n");
      copy.textContent = "Copied";
    } catch {
      copy.textContent = "Couldn’t copy";
    }
    setTimeout(() => (copy.textContent = "Copy"), 2000);
  });
}

/* --- The clip plays while it is on screen -------------------------------------------------- */

const still = matchMedia("(prefers-reduced-motion: reduce)");
const clip = document.querySelector("video");
new IntersectionObserver(([e]) => {
  if (e.isIntersecting && !still.matches) clip.play().catch(() => {});
  else clip.pause();
}, { threshold: 0.4 }).observe(clip);

/* --- The D ------------------------------------------------------------------------------- */

const mover = document.getElementById("mover");
const stage = mover.parentElement;
const end = document.getElementById("download");
const rider = document.getElementById("rider");
const fill = document.getElementById("fill");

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

// The D belongs to the first and the last screen. Leaving the hero it turns, comes apart and fades; at the
// end it comes back together. y is in % of the window, s the scale, ry and rx the turn and tilt, open how
// far the parts are apart, o how visible it is.
const HERO = { y: -19, s: 0.86, ry: -14, rx: 6, open: 0, o: 1 };
const GONE = { y: -34, s: 0.8, ry: -60, rx: 14, open: 1, o: 0 };
const BACK = { y: -4, s: 0.7, ry: 300, rx: 10, open: 0.8, o: 0 };
const END = { y: -17, s: 0.8, ry: 360, rx: 0, open: 0, o: 1 };

function target() {
  const toEnd = end.offsetTop - scrollY; // px until the last section fills the window
  const last = toEnd < innerHeight;
  const [from, to] = last ? [BACK, END] : [HERO, GONE];
  let f = last ? 1 - toEnd / (innerHeight * 0.6) : scrollY / (innerHeight * 0.55);
  // the page can end before the last section reaches the top
  if (last && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) f = 1;
  f = Math.min(1, Math.max(0, f));
  // reduced motion: it is there or it isn't, and never turns or glides
  if (still.matches) return { ...(last ? END : HERO), ry: 0, rx: 0, o: f > 0.5 === last ? 1 : 0 };
  f = f * f * (3 - 2 * f); // ease in and out
  const out = {};
  for (const key in from) out[key] = from[key] + (to[key] - from[key]) * f;
  return out;
}

const now = target();
function frame(t) {
  const goal = target();
  const k = still.matches ? 1 : 0.1;
  for (const key in goal) now[key] += (goal[key] - now[key]) * k;
  const idle = still.matches ? 0 : Math.sin(t / 1400);
  let x = 0; // px
  let y = ((now.y + idle * 0.7) * innerHeight) / 100; // px
  let { s, rx, o } = now;
  let ry = now.ry + idle * 5;
  if (typeof intro !== "undefined" && intro && !intro.over) {
    // the intro (intro.js) forms the D in the middle, face on, then hands it over to its place here
    const face = (mover.offsetWidth * 320) / 336; // the D's own width in its box
    let f;
    try {
      f = intro.frame(t, { y, width: face * s });
    } catch {
      intro.stop(); // no intro, then
    }
    if (f) {
      x = f.x * (1 - f.exit);
      y *= f.exit;
      s = f.width / face + (s - f.width / face) * f.exit;
      rx *= f.exit;
      ry *= f.exit;
      o *= f.fill;
      prompt.el.style.opacity = f.prompt;
    } else prompt.el.style.opacity = "";
  }
  stage.style.opacity = o; // on the stage: on the mover it would flatten the 3D
  mover.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s}) rotateX(${rx}deg) rotateY(${ry}deg)`;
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
