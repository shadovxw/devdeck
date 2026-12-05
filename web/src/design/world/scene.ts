/**
 * The world's WebGL part: sparse particles in depth behind every page, near ones bigger and
 * sharper, far ones small and soft, in the theme's accent. The particle shader and the seeded
 * random are copied from the launch intro (design/intro/scene.ts), which stays untouched.
 * It draws only when asked (WorldStage.tsx runs the clock) and, like the other scenes, needs a
 * real GPU, so it is left out of the coverage number.
 *
 * Only WorldStage loads this file, lazily, so three.js stays out of the main bundle.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, PerspectiveCamera, Points, Scene, ShaderMaterial, WebGLRenderer } from "three";

import { PARTICLES, type Camera } from "./maths";

/** The accent, and whether the page is dark. */
export type WorldColors = { accent: string; dark: boolean };

export type WorldView = {
  /** Seconds of drift so far; it runs faster while devdeck works. */
  time: number;
  camera: Camera;
  /** 0 at rest, 1 while devdeck works. */
  boost: number;
};

export type World = {
  draw: (view: WorldView) => void;
  setColors: (colors: WorldColors) => void;
  /** How many of the particles to draw. */
  setCount: (count: number) => void;
  resize: () => void;
  dispose: () => void;
};

const FOV = 35;
const CAMERA_Z = 9;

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
  attribute float aSeed;
  uniform float uT, uSize, uBoost;
  varying float vA; varying float vNear;
  void main() {
    vec3 p = position;
    p.x += sin(uT * 0.11 + aSeed * 40.0) * 0.35;
    p.y += cos(uT * 0.09 + aSeed * 23.0) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.5 + aSeed) * (9.0 / -mv.z);
    vNear = smoothstep(-18.0, -6.0, mv.z);
    vA = mix(0.28, 0.75, vNear) * (0.45 + 0.55 * aSeed) * (1.0 + 0.4 * uBoost);
  }`;

// A near point keeps a solid middle; a far one is soft all the way through.
const fragmentShader = `
  uniform vec3 uColor; varying float vA; varying float vNear;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(uColor, (1.0 - smoothstep(mix(0.0, 0.34, vNear), 0.5, d)) * vA);
  }`;

/** Builds the world on canvas. */
export function createWorld(canvas: HTMLCanvasElement, colors: WorldColors): World {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1.6, 0.1, 100);

  const rand = seeded(20261129);
  const positions = new Float32Array(PARTICLES.most * 3);
  const seeds = new Float32Array(PARTICLES.most);
  for (let i = 0; i < PARTICLES.most; i++) {
    // A little wider than the camera sees, so its drift never finds an edge.
    positions.set([(rand() - 0.5) * 15, (rand() - 0.5) * 9, rand() * 10 - 7], i * 3);
    seeds[i] = rand();
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new BufferAttribute(seeds, 1));

  const uniforms = { uT: { value: 0 }, uBoost: { value: 0 }, uSize: { value: 3 * renderer.getPixelRatio() }, uColor: { value: new Color() } };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false });
  const points = new Points(geo, material);
  points.frustumCulled = false;
  scene.add(points);

  const setColors = ({ accent, dark }: WorldColors) => {
    uniforms.uColor.value.set(accent);
    // Light added to a white page can't be seen, so there the points are painted instead.
    material.blending = dark ? AdditiveBlending : NormalBlending;
    material.needsUpdate = true;
  };
  setColors(colors);

  const resize = () => {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();

  return {
    draw: ({ time, camera: at, boost }) => {
      uniforms.uT.value = time;
      uniforms.uBoost.value = boost;
      camera.position.set(at.x * 0.6, at.y * 0.4, CAMERA_Z - at.depth * 0.9);
      camera.rotation.y = at.turn * -0.04;
      renderer.render(scene, camera);
    },
    setColors,
    setCount: (count) => geo.setDrawRange(0, count),
    resize,
    dispose: () => {
      geo.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
