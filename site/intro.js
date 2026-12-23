"use strict";

// The app's launch intro (web/src/design/intro), for the site: a band of particles sweeps into the D, the
// >_ draws on, "devdeck" rises beside it, then the D and the name move to their places in the hero while
// the particles stream into an orb and fade. The timings, the particles and their shaders are the app's;
// the D is the site's own (main.js), so three.js isn't needed.
//
// It plays once per tab, and any key, click or scroll skips it. With reduced motion, without WebGL, or when
// the page opens further down, it doesn't play. This file loads in <head> so the page doesn't flash first.

const intro = (() => {
  const root = document.documentElement;
  const KEY = "devdeck.intro";
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const span = (t, start, length) => clamp01((t - start) / length);
  const outCubic = (x) => 1 - (1 - x) ** 3;
  const inOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

  // seconds, from web/src/design/intro/timeline.ts
  const EXIT = 4.0;
  const ARRIVE = 4.4; // the page fades in
  const LAND = 4.9;
  const END = 5.2;

  function wanted() {
    try {
      if (sessionStorage.getItem(KEY) || location.hash) return false;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
      if (!document.createElement("canvas").getContext("webgl")) return false;
      sessionStorage.setItem(KEY, "1");
      return true;
    } catch {
      return false; // storage blocked: don't replay it on every page load
    }
  }
  if (!wanted()) return null;

  root.classList.add("intro");
  // whatever goes wrong, the page shows
  setTimeout(() => root.classList.remove("intro"), 8000);

  /** One frame, as in timeline.ts. Everything runs from 0 to 1. */
  const at = (t) => ({
    band: span(t, 0, 0.7),
    build: 1 - span(t, 2.2, 0.45),
    fill: outCubic(span(t, 1.9, 0.55)),
    prompt: outCubic(span(t, 2.15, 0.35)),
    gather: outCubic(span(t, 2.0, 1.1)),
    turn: inOut(span(t, 2.35, 0.6)),
    exit: inOut(span(t, EXIT, 0.6)),
    stream: span(t, EXIT, 1.0),
    particles: span(t, 0, 0.3) * (1 - span(t, LAND, 0.3)),
    tagline: span(t, 3.3, 0.4) * (1 - span(t, 3.9, 0.2)),
    pulse: 1 + 0.05 * Math.sin(Math.PI * span(t, 2.2, 0.45)),
  });

  /* --- the particles: scene.ts's two systems and their shaders ----------------------------- */

  const CAMERA_Z = 9;
  const LENS = 1 / Math.tan((17.5 * Math.PI) / 180);
  const MARK = 2.2; // the D's width in world units

  const PROJECT = `
    uniform vec2 uLens;
    vec4 project(vec3 p) { float w = ${CAMERA_Z}.0 - p.z; return vec4(p.xy * uLens, 0.0, w); }`;

  const BAND_VERTEX = `
    attribute vec3 position, aStart, aHalo; attribute float aSeed;
    uniform float uT, uM1, uM2, uSize, uOrbR, uOpacity;
    uniform vec3 uOrbC, cDust, cDust2, cTop, cMid, cLow;
    varying vec3 vCol; varying float vA;
    ${PROJECT}
    vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
    void main() {
      vec3 h = rotY(aHalo, uT * 0.35 * (0.7 + 0.6 * aSeed));
      h = vec3(h.x, h.y + h.z * 0.28, h.z * 0.6);
      vec3 s = position;
      float n = sin(s.x * 3.1 + uT * 1.1 + aSeed * 6.0) * 0.5 + sin(s.y * 4.3 - uT * 1.4) * 0.3 + sin(s.z * 5.7 + uT * 0.9 + s.y * 2.0) * 0.2;
      vec3 sp = rotY(s, uT * 0.25) * (1.0 + 0.03 * sin(uT * 1.6) + n * 0.07);
      float m2 = smoothstep(0.0, 1.0, clamp(uM2 * 1.7 - aSeed * 0.7, 0.0, 1.0));
      vec3 band = aStart + vec3(uT * 0.12 * (0.4 + aSeed) + 0.08 * sin(uT * 0.6 + aSeed * 6.28), 0.05 * sin(uT * 0.8 + aSeed * 10.7), 0.0);
      float arc = sin(m2 * 3.14159);
      vec3 p = mix(mix(band, h, uM1), uOrbC + sp * uOrbR, m2) + vec3(0.0, arc * 0.5 * (aSeed - 0.4), arc * 1.2);
      gl_Position = project(p);
      gl_PointSize = uSize * mix(0.75, 0.5 + aSeed, m2) * (9.0 / gl_Position.w);
      float t = s.y * 0.5 + 0.5;
      vec3 grad = t < 0.5 ? mix(cLow, cMid, t * 2.0) : mix(cMid, cTop, (t - 0.5) * 2.0);
      vCol = mix(mix(cDust, cDust2, fract(aSeed * 7.13)), grad, m2);
      vA = uOpacity * mix(0.35 + 0.5 * aSeed, 0.25 + 0.75 * (sp.z * 0.5 + 0.5), m2);
    }`;
  const BAND_FRAGMENT = `
    precision mediump float; varying vec3 vCol; varying float vA;
    void main() { float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA; gl_FragColor = vec4(vCol * a, a); }`;

  const BUILD_VERTEX = `
    attribute vec3 aBand, aMisc, aTarget, aColor, aFrom;
    uniform float uT, uBand, uAlpha, uPx; uniform vec2 uView, uLogo;
    varying vec3 vCol; varying float vA;
    ${PROJECT}
    float eio(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
    void main() {
      vec2 b = vec2(aBand.x * uView.x + uT * 0.0125 * aMisc.x * uView.x + 0.0078 * uView.x * sin(uT * 0.6 + aBand.z),
                    aBand.y * uView.y + 0.0075 * uView.y * sin(uT * 0.8 + aBand.z * 1.7));
      float e = eio(clamp((uT - 0.3 - aTarget.z) / 1.1, 0.0, 1.0));
      vec2 dl = aTarget.xy - b;
      float sw = sin(3.14159 * e) * 0.1125 * uView.y * (aMisc.z - 0.5);
      vec2 p = mix(b, aTarget.xy, e) + vec2(-dl.y, dl.x) / max(length(dl), 1e-4) * sw;
      gl_Position = project(vec3(p * uLogo.y + vec2(uLogo.x, 0.0), 0.0));
      gl_PointSize = mix(aMisc.y, 2.4, e) * uPx;
      vCol = mix(aFrom, aColor, e);
      vA = mix(0.45 * uBand, 1.0, e) * uAlpha;
    }`;
  const BUILD_FRAGMENT = `
    precision mediump float; varying vec3 vCol; varying float vA;
    void main() { gl_FragColor = vec4(vCol * vA, vA); }`;

  /** A small seeded random, so it looks the same every time. */
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Turns the page's own D into points with their colours. */
  function sampleMark(rand) {
    const S = 220;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = S;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.scale(S / 320, S / 320);
    const path = (selector) => new Path2D(document.querySelector(selector).getAttribute("d"));
    const paint = (id) => {
      const el = document.getElementById(id);
      const g = ctx.createLinearGradient(...["x1", "y1", "x2", "y2"].map((k) => Number(el.getAttribute(k))));
      for (const stop of el.children) g.addColorStop(Number(stop.getAttribute("offset")), getComputedStyle(stop).stopColor);
      return g;
    };
    ctx.fillStyle = paint("stem");
    ctx.fill(path("#mark-stem"));
    ctx.save();
    ctx.clip(path("#clip path"));
    ctx.fillStyle = paint("upper");
    ctx.fillRect(0, 0, 320, 320);
    ctx.fillStyle = paint("lower");
    ctx.fill(path("#mark-ribbon g path"));
    ctx.restore();
    ctx.lineWidth = 17;
    ctx.lineCap = "square";
    ctx.strokeStyle = getComputedStyle(document.querySelector(".chevron")).stroke;
    ctx.stroke(path(".chevron"));
    ctx.fillStyle = getComputedStyle(document.querySelector(".cursor")).fill;
    ctx.fillRect(166, 186, 54, 16);

    const px = ctx.getImageData(0, 0, S, S).data;
    const points = [];
    const step = 5.6;
    for (let y = step / 2; y < S; y += step)
      for (let x = step / 2; x < S; x += step) {
        const jx = x + (rand() - 0.5) * 1.6;
        const jy = y + (rand() - 0.5) * 1.6;
        const k = (Math.trunc(jy) * S + Math.trunc(jx)) * 4;
        if (px[k + 3] >= 120) points.push({ x: jx / S, y: jy / S, rgb: [px[k] / 255, px[k + 1] / 255, px[k + 2] / 255] });
      }
    return points;
  }

  const rgb = (name) => {
    const n = parseInt(getComputedStyle(root).getPropertyValue(name).trim().slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  function particles(canvas) {
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true });
    const rand = seeded(20261122);
    const blue = rgb("--blue");
    const red = rgb("--red");
    const bell = () => rand() + rand() + rand() + rand() - 2;

    function system(vertex, fragment, attributes, count) {
      const program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("intro shader: " + gl.getProgramInfoLog(program));
      const buffers = Object.entries(attributes).map(([name, data]) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        return { buffer, where: gl.getAttribLocation(program, name), size: data.length / count };
      });
      return (uniforms) => {
        gl.useProgram(program);
        for (const { buffer, where, size } of buffers) {
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
          gl.enableVertexAttribArray(where);
          gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0);
        }
        for (const [name, value] of Object.entries(uniforms)) {
          const v = [].concat(value);
          gl[`uniform${v.length}fv`](gl.getUniformLocation(program, name), v);
        }
        gl.drawArrays(gl.POINTS, 0, count);
        for (const { where } of buffers) gl.disableVertexAttribArray(where);
      };
    }

    const points = sampleMark(rand);
    const b = { aBand: [], aMisc: [], aTarget: [], aColor: [], aFrom: [] };
    for (const p of points) {
      const d = rand();
      b.aBand.push(rand() * 1.2 - 0.6, -bell() * (150 / 800), rand() * 6.28);
      b.aMisc.push(0.4 + rand() * 0.9, 0.7 + rand() * 1.1, d);
      b.aTarget.push((p.x - 0.5) * MARK, (0.5 - p.y) * MARK, 0.12 * d + 0.5 * p.x);
      b.aColor.push(...p.rgb);
      b.aFrom.push(...mix(blue, red, rand()));
    }
    const drawBuild = system(BUILD_VERTEX, BUILD_FRAGMENT, b, points.length);

    const N = 2600;
    const a = { position: [], aStart: [], aHalo: [], aSeed: [] };
    for (let i = 0; i < N; i++) {
      const y = 1 - (2 * (i + 0.5)) / N; // evenly over a sphere
      const r = Math.sqrt(1 - y * y);
      const turn = i * Math.PI * (3 - Math.sqrt(5));
      a.position.push(Math.cos(turn) * r, y, Math.sin(turn) * r);
      a.aSeed.push(rand());
      a.aStart.push((rand() * 1.2 - 0.6) * 12, bell() * 0.95, (rand() - 0.5) * 1.5);
      const angle = rand() * Math.PI * 2;
      const far = 2.3 + rand() ** 2 * 1.6;
      a.aHalo.push(Math.cos(angle) * far * 1.25, (rand() - 0.5) * 0.35, Math.sin(angle) * far);
    }
    const drawBand = system(BAND_VERTEX, BAND_FRAGMENT, a, N);
    const dust = (c) => c.map((v) => v ** 2.2); // three.js hands its shaders linear colours

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    return {
      draw(t, f, ppu, logo, orb) {
        const ratio = Math.min(devicePixelRatio || 1, 2);
        const [w, h] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
        if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const uLens = [(2 * ppu * CAMERA_Z) / innerWidth, (2 * ppu * CAMERA_Z) / innerHeight];
        drawBand({
          uLens, uT: t, uM1: f.gather, uM2: f.stream, uOpacity: f.particles, uSize: 4.2 * ratio, uOrbC: [orb.x / ppu, orb.y / ppu, 0], uOrbR: orb.r / ppu,
          cDust: dust(blue), cDust2: dust(red), cTop: dust(blue), cMid: dust(mix(blue, red, 0.5)), cLow: dust(red),
        });
        if (f.build > 0) drawBuild({ uLens, uT: t, uBand: f.band, uAlpha: f.build, uPx: ((MARK * ppu) / 220) * ratio, uView: [innerWidth / ppu, innerHeight / ppu], uLogo: [logo.x, logo.scale] });
      },
      dispose: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    };
  }

  /* --- the film ----------------------------------------------------------------------------- */

  let t = 0;
  let last = 0;
  let scene = null;
  let canvas, word, tagline, title;

  function start() {
    canvas = document.createElement("canvas");
    canvas.className = "intro-canvas";
    word = document.createElement("div");
    word.className = "intro-word";
    for (const ch of "devdeck") word.append(Object.assign(document.createElement("span"), { textContent: ch }));
    tagline = Object.assign(document.createElement("div"), { className: "intro-tagline", textContent: "Your developer cockpit" });
    const skip = Object.assign(document.createElement("p"), { className: "intro-skip", textContent: "Any key to skip" });
    for (const el of [canvas, word, tagline, skip]) {
      el.setAttribute("aria-hidden", "true");
      el.dataset.intro = "";
      document.body.append(el);
    }
    title = document.querySelector(".hero h1");
    scene = particles(canvas);
    // straight to the hand-off
    const jump = (e) => {
      if (e.key === " " && t < ARRIVE) e.preventDefault(); // Space would also scroll past the hero
      t = Math.max(t, ARRIVE);
    };
    const events = ["keydown", "pointerdown", "wheel", "touchmove"];
    for (const e of events) addEventListener(e, jump, { passive: e !== "keydown" });
    api.stop = () => {
      if (api.over) return;
      api.over = true;
      for (const e of events) removeEventListener(e, jump);
      for (const el of document.querySelectorAll("[data-intro]")) el.remove();
      scene?.dispose();
      root.classList.remove("intro");
    };
  }

  const api = {
    over: false,
    stop() { api.over = true; root.classList.remove("intro"); },
    /** Draws the frame for the clock `ms`. Says where the D goes; `home` is its place in the hero. */
    frame(ms, home) {
      if (!scene) start();
      if (last) t += Math.min((ms - last) / 1000, 1);
      last = ms;
      if (t >= END) return api.stop();
      const f = at(t);
      // The app draws for a 900px-high window; a narrow one also has to fit the name beside the D.
      const s = Math.min(innerHeight / 900, innerWidth / 800);
      const ppu = (900 * s * LENS) / (2 * CAMERA_Z);
      const logo = { x: -1.75 * f.turn, scale: f.pulse * (1 - 0.45 * f.turn) };
      scene.draw(t, f, ppu, logo, { x: 0, y: -home.y, r: home.width * 0.75 });

      const to = title.getBoundingClientRect();
      const size = 128 * s;
      const go = (from, dest) => from + (dest - from) * f.exit;
      word.style.fontSize = `${size}px`;
      word.style.opacity = 1 - span(t, ARRIVE + 0.2, 0.3);
      word.style.transform = `translate(${go(innerWidth / 2 - 150 * s, to.left)}px, ${go(innerHeight / 2, to.top + to.height / 2)}px) translateY(-50%) scale(${go(1, parseFloat(getComputedStyle(title).fontSize) / size)})`;
      [...word.children].forEach((el, i) => {
        const e = outCubic(span(t, 2.85 + i * 0.05, 0.42));
        el.style.opacity = e;
        el.style.transform = `translateY(${(1 - e) * 40}px) rotateX(${(1 - e) * 70}deg)`;
        el.style.filter = e < 1 ? `blur(${(1 - e) * 8}px)` : "";
      });
      tagline.style.opacity = f.tagline;
      tagline.style.transform = `translate(${innerWidth / 2 - 150 * s}px, ${innerHeight / 2 + 92 * s}px)`;
      tagline.style.fontSize = `${Math.max(9, Math.min(13, 18 * s))}px`;
      if (t >= ARRIVE) root.classList.remove("intro");

      return { x: logo.x * ppu, width: MARK * ppu * logo.scale, fill: f.fill, prompt: f.prompt, exit: f.exit };
    },
  };
  return api;
})();
