/**
 * The launch intro's WebGL part (dev-plans/2026-11-21-portfolio-look §8b, P9b, and
 * dev-plans/2026-12-10-splash-intro for the build of the D). A band of particles drifts in and
 * sweeps together into the D mark (the owner's approved preview, variant B), the D fills in as
 * the logo's shapes extruded in 3D, the `>_` pops on and a light sweeps across; then one particle system carries the rest of the film: the band → a ring
 * around the lockup → Home's orb, on the same Fibonacci sphere as the real orb (orb/model.ts) so
 * the hand-off is seamless. What happens when is in timeline.ts (tested); this file draws a frame
 * of it and, like the orb's scene, needs a real GPU, so it is left out of the coverage number.
 *
 * Only Intro.tsx loads this file, lazily, so three.js stays out of the main bundle.
 */
import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  PerspectiveCamera,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

import { MARK_CHEVRON, MARK_CREASE, MARK_CURSOR, MARK_FOLD, MARK_GRADIENTS, MARK_RIBBON, MARK_STEM, type Shade } from "../mark";
import { orbPalette, spherePoints, type OrbColors } from "../orb/model";
import { CORE_RADIUS, coreFragment, coreVertex } from "../orb/scene";
import { D, type IntroFrame } from "./timeline";

/** The mark's colours (the orb's shades, --mark-prompt, --mark-under) and the orb's. */
export type IntroColors = { shades: Record<Shade, string>; prompt: string; cursor: string; orb: OrbColors };

/** Where things land, in CSS pixels from the canvas's top left. */
export type IntroTargets = {
  /** Home's orb: its centre and the radius of its sphere on screen. */
  orb: { x: number; y: number; r: number };
  /** The page's logo (Home's or the sidebar's): its centre and size. */
  mark: { x: number; y: number; size: number };
};

export type IntroScene = {
  draw: (f: IntroFrame, t: number, targets: IntroTargets) => void;
  dispose: () => void;
};

const FOV = 35;
const CAMERA_Z = 9;
const N = 2600;
/** The mark's width in world units at scale 1 (the logo's 320 units). */
const MARK = 2.2;
/** The logo's SVG box is 336 units wide, the mark 320 of them. */
const INSET = 320 / 336;

/** A small seeded random, so every start looks the same and no Math.random is needed. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const vertexShader = `
  attribute vec3 aStart; attribute vec3 aHalo; attribute float aSeed;
  uniform float uT, uM1, uM2, uSize, uHaloRot, uOrbRot, uOrbR, uOpacity;
  uniform vec3 uOrbC, cDust, cDust2, cTop, cMid, cLow;
  varying vec3 vCol; varying float vA;
  vec3 rotY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
  void main() {
    vec3 h = rotY(aHalo, uHaloRot * (0.7 + 0.6 * aSeed));
    h = vec3(h.x, h.y + h.z * 0.28, h.z * 0.6);
    vec3 s = position;
    float n = sin(s.x * 3.1 + uT * 1.1 + aSeed * 6.0) * 0.5 + sin(s.y * 4.3 - uT * 1.4) * 0.3 + sin(s.z * 5.7 + uT * 0.9 + s.y * 2.0) * 0.2;
    vec3 sp = rotY(s, uOrbRot) * (1.0 + 0.03 * sin(uT * 1.6) + n * 0.07);
    vec3 orb = uOrbC + sp * uOrbR;
    float m2 = smoothstep(0.0, 1.0, clamp(uM2 * 1.7 - aSeed * 0.7, 0.0, 1.0));
    vec3 band = aStart + vec3(uT * 0.12 * (0.4 + aSeed) + 0.08 * sin(uT * 0.6 + aSeed * 6.28), 0.05 * sin(uT * 0.8 + aSeed * 10.7), 0.0);
    vec3 a = mix(band, h, uM1);
    float arc = sin(m2 * 3.14159);
    vec3 p = mix(a, orb, m2) + vec3(0.0, arc * 0.5 * (aSeed - 0.4), arc * 1.2);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * mix(0.75, 0.5 + aSeed, m2) * (9.0 / -mv.z);
    float t = s.y * 0.5 + 0.5;
    vec3 grad = t < 0.5 ? mix(cLow, cMid, t * 2.0) : mix(cMid, cTop, (t - 0.5) * 2.0);
    vCol = mix(mix(cDust, cDust2, fract(aSeed * 7.13)), grad, m2);
    vA = uOpacity * mix(0.35 + 0.5 * aSeed, 0.25 + 0.75 * (sp.z * 0.5 + 0.5), m2);
  }`;

const fragmentShader = `
  varying vec3 vCol; varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(vCol, smoothstep(0.5, 0.0, d) * vA);
  }`;

/**
 * The build: each particle starts in the band (its x a share of the view's width, its y of the
 * height), swings along an arc and lands on its sample of the D, as in the preview's render(t).
 */
const buildVertex = `
  attribute vec3 aBand; attribute vec3 aMisc; attribute vec3 aTarget; attribute vec3 aColor; attribute vec3 aFrom;
  uniform float uT, uBand, uAlpha, uPx, uStart, uFly, uFront;
  uniform vec2 uView;
  varying vec3 vCol; varying float vA;
  float eio(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
  void main() {
    float sp = aMisc.x, sz = aMisc.y, d = aMisc.z, del = aTarget.z;
    vec2 b = vec2(aBand.x * uView.x + uT * 0.0125 * sp * uView.x + 0.0078 * uView.x * sin(uT * 0.6 + aBand.z),
                  aBand.y * uView.y + 0.0075 * uView.y * sin(uT * 0.8 + aBand.z * 1.7));
    float e = eio(clamp((uT - uStart - del) / uFly, 0.0, 1.0));
    vec2 tg = aTarget.xy;
    vec2 dl = tg - b;
    float len = max(length(dl), 1e-4);
    float sw = sin(3.14159 * e) * 0.1125 * uView.y * (d - 0.5);
    vec2 p = mix(b, tg, e) + vec2(-dl.y, dl.x) / len * sw;
    vec4 mv = modelViewMatrix * vec4(p, uFront * e, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = mix(sz, 2.4, e) * uPx;
    vCol = mix(aFrom, aColor, e);
    vA = mix(0.45 * uBand, 1.0, e) * uAlpha;
  }`;

const buildFragment = `
  varying vec3 vCol; varying float vA;
  void main() { gl_FragColor = vec4(vCol, vA); }`;

/** A canvas of size `px` to draw on in the logo's 320 units. */
function logoCanvas(px: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = px;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx?.scale(px / 320, px / 320);
  return { canvas, ctx };
}

function gradient(ctx: CanvasRenderingContext2D, name: keyof typeof MARK_GRADIENTS, shades: IntroColors["shades"]) {
  const { line, stops } = MARK_GRADIENTS[name];
  const g = ctx.createLinearGradient(...line);
  for (const [at, shade] of stops) g.addColorStop(at, shades[shade]);
  return g;
}

/** The ribbon's colours: the upper gradient, the lower one below the fold, and the crease. */
function paintRibbon(ctx: CanvasRenderingContext2D, shades: IntroColors["shades"]) {
  ctx.fillStyle = gradient(ctx, "upper", shades);
  ctx.fillRect(0, 0, 320, 320);
  ctx.fillStyle = gradient(ctx, "lower", shades);
  ctx.fill(new Path2D(MARK_FOLD));
  ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
  ctx.lineWidth = 2;
  ctx.stroke(new Path2D(MARK_CREASE));
}

/** Samples the whole logo (as design/Logo.tsx draws it) into points with their colours. */
function sampleMark(colors: IntroColors, rand: () => number): { x: number; y: number; rgb: [number, number, number] }[] {
  const S = 220;
  const step = 5.6;
  const { ctx } = logoCanvas(S);
  if (!ctx) return [];
  ctx.fillStyle = gradient(ctx, "stem", colors.shades);
  ctx.fill(new Path2D(MARK_STEM));
  ctx.save();
  ctx.clip(new Path2D(MARK_RIBBON));
  paintRibbon(ctx, colors.shades);
  ctx.restore();
  ctx.strokeStyle = colors.prompt;
  ctx.lineWidth = 17;
  ctx.lineCap = "square";
  ctx.stroke(new Path2D(MARK_CHEVRON));
  ctx.fillStyle = colors.cursor;
  ctx.fillRect(MARK_CURSOR.x, MARK_CURSOR.y, MARK_CURSOR.width, MARK_CURSOR.height);
  const im = ctx.getImageData(0, 0, S, S).data;
  const pts: { x: number; y: number; rgb: [number, number, number] }[] = [];
  for (let yy = step / 2; yy < S; yy += step)
    for (let xx = step / 2; xx < S; xx += step) {
      const jx = xx + (rand() - 0.5) * 1.6;
      const jy = yy + (rand() - 0.5) * 1.6;
      const k = (Math.trunc(jy) * S + Math.trunc(jx)) * 4;
      if (im[k + 3] < 120) continue;
      // The shaders write colours out as they are, so these stay in the canvas's own space.
      pts.push({ x: (jx / S) * 320, y: (jy / S) * 320, rgb: [im[k] / 255, im[k + 1] / 255, im[k + 2] / 255] });
    }
  for (let i = pts.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pts[i], pts[j]] = [pts[j], pts[i]];
  }
  return pts;
}

type Cmd = ["M" | "L", number, number] | ["Q", number, number, number, number] | ["C", number, number, number, number, number, number];

/** mark.ts's STEM and RIBBON paths, as the commands a three.js Shape takes. */
const STEM_CMDS: Cmd[] = [["M", 0, 8], ["L", 80, 84], ["L", 80, 236], ["L", 0, 312], ["L", 0, 8]];
const RIBBON_CMDS: Cmd[] = [
  ["M", 12, 0], ["L", 195, 0], ["Q", 215, 0, 229, 15], ["L", 298, 90], ["Q", 320, 115, 320, 165],
  ["C", 320, 250, 260, 320, 185, 320], ["L", 12, 320], ["L", 92, 244], ["L", 185, 244],
  ["C", 250, 244, 280, 190, 270, 173], ["L", 175, 76], ["L", 92, 76], ["L", 12, 0],
];

/** Builds the intro on canvas. It draws only when asked (Intro.tsx runs the clock). */
export function createIntroScene(canvas: HTMLCanvasElement, colors: IntroColors): IntroScene {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1.6, 0.1, 100);
  camera.position.set(0, 0, CAMERA_Z);
  const rand = seeded(20261122);
  scene.add(new AmbientLight(0xffffff, 0.45));
  const key = new DirectionalLight(0xffffff, 1.8);
  key.position.set(3, 4, 6);
  scene.add(key);
  const rim = new PointLight(colors.shades.from, 30, 20);
  rim.position.set(-4, 2.5, -2);
  scene.add(rim);
  const sweep = new PointLight(colors.shades.from, 0, 12);
  scene.add(sweep);

  // ---- the D mark: the logo's shapes (design/mark.ts) extruded, its gradients projected on ----
  const S = MARK / 320;
  const P = (x: number, y: number): [number, number] => [(x - 160) * S, -(y - 160) * S];
  const shape = (cmds: Cmd[]) => {
    const sh = new Shape();
    for (const c of cmds) {
      if (c[0] === "M") sh.moveTo(...P(c[1], c[2]));
      else if (c[0] === "L") sh.lineTo(...P(c[1], c[2]));
      else if (c[0] === "Q") sh.quadraticCurveTo(...P(c[1], c[2]), ...P(c[3], c[4]));
      else if (c[0] === "C") sh.bezierCurveTo(...P(c[1], c[2]), ...P(c[3], c[4]), ...P(c[5], c[6]));
    }
    return sh;
  };
  // Front-on texture coordinates for every face, so the sides take the colour of the edge above.
  const uv = (v: number[], ...at: number[]) => at.map((i) => new Vector2(v[i * 3], v[i * 3 + 1]));
  const UVGenerator = {
    generateTopUV: (_: unknown, v: number[], a: number, b: number, c: number) => uv(v, a, b, c),
    generateSideWallUV: (_: unknown, v: number[], a: number, b: number, c: number, d: number) => uv(v, a, b, c, d),
  };
  const ext = { depth: 40 * S, bevelEnabled: true, bevelThickness: 4 * S, bevelSize: 3 * S, bevelSegments: 3, curveSegments: 32, UVGenerator };
  /** Where the prompt sits, just proud of the mark's front face; the build lands here. */
  const front = 46 * S;

  const textures: CanvasTexture[] = [];
  const painted = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const { canvas, ctx } = logoCanvas(640);
    if (ctx) paint(ctx);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.repeat.set(1 / MARK, 1 / MARK);
    texture.offset.set(0.5, 0.5);
    textures.push(texture);
    return texture;
  };
  const material = (o: { map?: CanvasTexture; color?: string }, emissive: number) =>
    new MeshStandardMaterial({
      map: o.map ?? null,
      emissiveMap: o.map ?? null,
      color: o.color ?? "#ffffff",
      emissive: o.color ?? "#ffffff",
      emissiveIntensity: emissive,
      metalness: 0.35,
      roughness: 0.32,
      transparent: true,
      opacity: 0,
    });

  const logo = new Group();
  scene.add(logo);
  const stemTexture = painted((ctx) => {
    ctx.fillStyle = gradient(ctx, "stem", colors.shades);
    ctx.fillRect(0, 0, 320, 320);
  });
  const stemMat = material({ map: stemTexture }, 0.55);
  const stem = new Mesh(new ExtrudeGeometry(shape(STEM_CMDS), ext), stemMat);
  const ribbonMat = material({ map: painted((ctx) => paintRibbon(ctx, colors.shades)) }, 0.55);
  const ribbon = new Mesh(new ExtrudeGeometry(shape(RIBBON_CMDS), ext), ribbonMat);
  logo.add(stem, ribbon);

  const promptMat = material({ color: colors.prompt }, 0.8);
  const segment = (x1: number, y1: number, x2: number, y2: number) => {
    const a = P(x1, y1);
    const b = P(x2, y2);
    const m = new Mesh(new BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]) + 17 * S, 17 * S, 10 * S), promptMat);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, front);
    m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    return m;
  };
  const chevron = new Group();
  chevron.add(segment(118, 128, 152, 160), segment(152, 160, 118, 192));
  const cc = P(135, 160);
  for (const m of chevron.children) {
    m.position.x -= cc[0];
    m.position.y -= cc[1];
  }
  chevron.position.set(cc[0], cc[1], 0);
  const cursorMat = material({ color: colors.cursor }, 0.7);
  const under = new Mesh(new BoxGeometry(MARK_CURSOR.width * S, MARK_CURSOR.height * S, 10 * S), cursorMat);
  under.position.set(...P(MARK_CURSOR.x + MARK_CURSOR.width / 2, MARK_CURSOR.y + MARK_CURSOR.height / 2), front);
  logo.add(chevron, under);

  // ---- the build: the band's particles that become the D ----
  const pts = sampleMark(colors, rand);
  const M = pts.length;
  const aBand = new Float32Array(M * 3);
  const aMisc = new Float32Array(M * 3);
  const aTarget = new Float32Array(M * 3);
  const aColor = new Float32Array(M * 3);
  const aFrom = new Float32Array(M * 3);
  const from = new Color().setStyle(colors.shades.from, NoColorSpace);
  const to = new Color().setStyle(colors.shades.to, NoColorSpace);
  for (let i = 0; i < M; i++) {
    let g = 0;
    for (let j = 0; j < 4; j++) g += rand();
    const d = rand();
    aBand.set([rand() * 1.2 - 0.6, -(g - 2) * (150 / 800), rand() * 6.28], i * 3);
    aMisc.set([0.4 + rand() * 0.9, 0.7 + rand() * 1.1, d], i * 3);
    const [tx, ty] = P(pts[i].x, pts[i].y);
    aTarget.set([tx, ty, 0.12 * d + 0.5 * (pts[i].x / 320)], i * 3);
    aColor.set(pts[i].rgb, i * 3);
    const c = from.clone().lerp(to, rand());
    aFrom.set([c.r, c.g, c.b], i * 3);
  }
  const buildGeo = new BufferGeometry();
  buildGeo.setAttribute("position", new BufferAttribute(new Float32Array(M * 3), 3));
  buildGeo.setAttribute("aBand", new BufferAttribute(aBand, 3));
  buildGeo.setAttribute("aMisc", new BufferAttribute(aMisc, 3));
  buildGeo.setAttribute("aTarget", new BufferAttribute(aTarget, 3));
  buildGeo.setAttribute("aColor", new BufferAttribute(aColor, 3));
  buildGeo.setAttribute("aFrom", new BufferAttribute(aFrom, 3));
  const BU = {
    uT: { value: 0 },
    uBand: { value: 0 },
    uAlpha: { value: 0 },
    uPx: { value: 1 },
    uStart: { value: D.build },
    uFly: { value: D.fly },
    uFront: { value: front },
    uView: { value: [1, 1] as [number, number] },
  };
  const build = new Points(buildGeo, new ShaderMaterial({ uniforms: BU, vertexShader: buildVertex, fragmentShader: buildFragment, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  build.frustumCulled = false;
  logo.add(build);

  // ---- one particle system: the band → ring around the lockup → Home's orb ----
  const aStart = new Float32Array(N * 3);
  const aHalo = new Float32Array(N * 3);
  const { positions, seeds } = spherePoints(N);
  for (let i = 0; i < N; i++) {
    let g = 0;
    for (let j = 0; j < 4; j++) g += rand();
    aStart.set([(rand() * 1.2 - 0.6) * 12, (g - 2) * 0.95, (rand() - 0.5) * 1.5], i * 3);
    const ha = rand() * Math.PI * 2;
    const hr = 2.3 + rand() ** 2 * 1.6;
    aHalo.set([Math.cos(ha) * hr * 1.25, (rand() - 0.5) * 0.35, Math.sin(ha) * hr], i * 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("aStart", new BufferAttribute(aStart, 3));
  geo.setAttribute("aHalo", new BufferAttribute(aHalo, 3));
  geo.setAttribute("aSeed", new BufferAttribute(seeds, 1));
  const palette = orbPalette(colors.orb, "idle");
  const U = {
    uT: { value: 0 },
    uM1: { value: 0 },
    uM2: { value: 0 },
    uOpacity: { value: 0 },
    uSize: { value: 4.2 * renderer.getPixelRatio() },
    uHaloRot: { value: 0 },
    uOrbRot: { value: 0 },
    uOrbC: { value: new Vector3() },
    uOrbR: { value: 1 },
    cDust: { value: new Color(colors.shades.from) },
    cDust2: { value: new Color(colors.shades.to) },
    cTop: { value: new Color(palette.top) },
    cMid: { value: new Color(palette.mid) },
    cLow: { value: new Color(palette.low) },
  };
  const points = new Points(geo, new ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  points.frustumCulled = false;
  scene.add(points);

  // The orb's core, which forms as the particles arrive in it and goes where the orb goes.
  const coreU = { uColor: { value: new Color(palette.top) }, uPulse: { value: 0 }, uFade: { value: 0 } };
  const core = new Mesh(
    new SphereGeometry(CORE_RADIUS, 48, 48),
    new ShaderMaterial({ uniforms: coreU, vertexShader: coreVertex, fragmentShader: coreFragment, transparent: true, depthWrite: false, blending: AdditiveBlending }),
  );
  scene.add(core);

  let width = 0;
  let height = 0;
  const resize = () => {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  /** Pixels per world unit on the z = 0 plane. */
  const ppu = () => height / (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * CAMERA_Z);
  const toWorld = (x: number, y: number) => [(x - width / 2) / ppu(), (height / 2 - y) / ppu()] as const;

  return {
    draw: (f, t, targets) => {
      const k = ppu();
      U.uT.value = t;
      U.uM1.value = f.gather;
      U.uM2.value = f.stream;
      U.uOpacity.value = f.particles;
      U.uHaloRot.value = t * 0.35;
      U.uOrbRot.value = t * 0.25;
      const [ox, oy] = toWorld(targets.orb.x, targets.orb.y);
      U.uOrbC.value.set(ox, oy, 0);
      U.uOrbR.value = targets.orb.r / k;
      core.position.set(ox, oy, 0);
      core.scale.setScalar(U.uOrbR.value);
      coreU.uFade.value = Math.max(0, (f.stream - 0.6) / 0.4);
      coreU.uPulse.value = 0.5 + 0.5 * Math.sin(t * 2.4);
      core.visible = coreU.uFade.value > 0;

      // The build, sized as in the preview: its 220px canvas is this mark's width on screen.
      BU.uT.value = t;
      BU.uBand.value = f.band;
      BU.uAlpha.value = f.build * f.mark;
      BU.uView.value = [width / k, height / k];
      BU.uPx.value = ((MARK * k) / 220) * renderer.getPixelRatio();
      build.visible = f.build * f.mark > 0.005;

      stemMat.opacity = ribbonMat.opacity = f.fill * f.mark;
      stem.visible = ribbon.visible = stemMat.opacity > 0.005;
      chevron.scale.setScalar(Math.max(0.001, f.prompt));
      promptMat.opacity = Math.min(1, f.prompt * 3) * f.mark;
      chevron.visible = promptMat.opacity > 0.005;
      cursorMat.opacity = f.mark;
      under.visible = f.cursor && f.mark > 0.01;

      // The lockup: the D grows a touch as it completes, moves left, then flies to the page's logo.
      const pulse = 1 + 0.05 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 2.2) / 0.45)));
      const lockScale = pulse * (1 - 0.45 * f.turn);
      const lockX = -1.75 * f.turn;
      const [mx, my] = toWorld(targets.mark.x, targets.mark.y);
      logo.position.x = lockX + (mx - lockX) * f.exit;
      logo.position.y = my * f.exit;
      logo.scale.setScalar(lockScale + ((targets.mark.size * INSET) / (MARK * k) - lockScale) * f.exit);

      sweep.intensity = 18 * f.sweep;
      sweep.position.set(-3 + 6 * Math.min(1, Math.max(0, (t - 3.2) / 0.6)), 0.5, 2);
      renderer.render(scene, camera);
    },
    dispose: () => {
      observer.disconnect();
      textures.forEach((x) => x.dispose());
      scene.traverse((o) => {
        const m = o as Mesh;
        m.geometry?.dispose();
        const mat = m.material;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      renderer.dispose();
    },
  };
}
