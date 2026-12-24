/** Draws population towers in 3D with sunlight and shadows, straight onto a page canvas. */
import * as THREE from 'three';
import type { Size } from './frame';
import type { Cells } from './people';
import { ArtError } from './terrain';

export interface Scene { cells: Cells; h: Float32Array; rise: number; gap: number; turn: number; tilt: number; sun: number; sunHeight: number; shadow: number; colours: string[]; land: boolean; centre: number }
let gl: THREE.WebGLRenderer | null = null;
function renderer() {
  if (gl && !gl.getContext().isContextLost()) return gl; gl?.dispose();
  try { gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { gl = null; throw new ArtError('3D graphics are not available in this browser. Close some tabs, or try another browser.'); }
  gl.setPixelRatio(1); gl.setClearColor(0, 0); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; return gl;
}
export const closeTowers = () => { built?.mesh.geometry.dispose(); (built?.mesh.material as THREE.Material | undefined)?.dispose(); built?.mesh.dispose(); built = null; gl?.dispose(); gl?.forceContextLoss(); gl = null; };

const BASE = 2.5;
const ramp = (c: string[]) => { const d = new Uint8Array(256 * 4), col = c.map(x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16))); for (let i = 0; i < 256; i++) { const q = (i / 255) * (col.length - 1), a = Math.min(col.length - 2, Math.floor(q)); for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(col[a][k] + (col[a + 1][k] - col[a][k]) * (q - a)); d[i * 4 + 3] = 255; } const t = new THREE.DataTexture(d, 256, 1); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
/** Towers whose heights do not change can be reused while the camera or colours move. */
let built: { key: unknown[]; mesh: THREE.InstancedMesh; reach: number; tint: { uRamp: { value: THREE.Texture }; uTop: { value: number } } } | null = null;
function towers(s: Scene) {
  const key = [s.cells, s.h, s.rise, s.gap, s.land]; if (built && built.key.every((k, i) => k === key[i])) return built;
  if (built) { built.mesh.geometry.dispose(); (built.mesh.material as THREE.Material).dispose(); built.mesh.dispose(); built.tint.uRamp.value.dispose(); }
  const { cells: c } = s, wide = c.step * (1 - s.gap); let shape: THREE.BufferGeometry;
  if (c.hex) { const g = new THREE.CylinderGeometry(wide / Math.sqrt(3), wide / Math.sqrt(3), 1, 6); shape = g.toNonIndexed(); g.dispose(); shape.computeVertexNormals(); } else shape = new THREE.BoxGeometry(wide, 1, wide); shape.translate(0, 0.5, 0);
  const show: number[] = []; for (let i = 0; i < c.x.length; i++) if (s.h[i] > 0 || (s.land && c.land[i])) show.push(i);
  const tint = { uRamp: { value: ramp(s.colours) as THREE.Texture }, uTop: { value: s.rise } }; const paint = new THREE.MeshLambertMaterial();
  // Each tower climbs through the colours, so the tallest ones reach the last colour.
  paint.onBeforeCompile = p => { Object.assign(p.uniforms, tint); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvUp = (instanceMatrix * vec4(position, 1.0)).y - ${BASE.toFixed(1)};`); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform sampler2D uRamp; uniform float uTop;').replace('#include <color_fragment>', 'diffuseColor.rgb = texture2D(uRamp, vec2(clamp(vUp / uTop, 0.0, 1.0) * 0.996 + 0.002, 0.5)).rgb;'); };
  const mesh = new THREE.InstancedMesh(shape, paint, Math.max(1, show.length)), m = new THREE.Matrix4(); let reach = 1; mesh.count = show.length; show.forEach((i, k) => { m.makeScale(1, BASE + s.h[i] * s.rise, 1); m.setPosition(c.x[i], 0, c.y[i]); mesh.setMatrixAt(k, m); reach = Math.max(reach, Math.hypot(c.x[i], c.y[i])); });
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; return (built = { key, mesh, reach: reach + c.step, tint });
}

/** Draws the scene over a canvas of `W` by `H` pixels that shows the whole page. */
export function drawTowers(g: CanvasRenderingContext2D, W: number, H: number, page: Size, s: Scene) {
  const r = renderer(), b = towers(s); b.tint.uRamp.value.dispose(); b.tint.uRamp.value = ramp(s.colours); b.tint.uTop.value = s.rise; const rad = Math.PI / 180, scene = new THREE.Scene(); scene.add(b.mesh);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(b.reach * 6, b.reach * 6), new THREE.ShadowMaterial({ opacity: 0.34 * s.shadow })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const reach = b.reach + s.rise, sun = new THREE.DirectionalLight(0xffffff, 2.5), a = (s.turn + s.sun) * rad, up = s.sunHeight * rad; sun.position.set(Math.sin(a) * Math.cos(up), Math.sin(up), -Math.cos(a) * Math.cos(up)).multiplyScalar(reach * 3); sun.castShadow = s.shadow > 0; sun.shadow.mapSize.setScalar(Math.min(4096, r.capabilities.maxTextureSize)); sun.shadow.radius = 2.5; sun.shadow.intensity = s.shadow; sun.shadow.normalBias = b.reach / 1200; sun.shadow.bias = -0.0004;
  const q = sun.shadow.camera; q.left = q.bottom = -reach; q.right = q.top = reach; q.near = reach; q.far = reach * 5; scene.add(sun, sun.target, new THREE.HemisphereLight(0xffffff, 0xb8bcc8, 1.75));
  // Looking level across the page: `turn` is at the top and the ground is squeezed by the tilt.
  const t = s.turn * rad, e = s.tilt * rad, far = reach * 8, camera = new THREE.OrthographicCamera(-page.w / 2, page.w / 2, page.h * s.centre, -page.h * (1 - s.centre), 1, far * 2); camera.position.set(-Math.sin(t) * Math.cos(e) * far, Math.sin(e) * far, Math.cos(t) * Math.cos(e) * far); camera.up.set(Math.sin(t), 0, -Math.cos(t)); camera.lookAt(0, 0, 0);
  try {
    const most = Math.min(2048, r.capabilities.maxTextureSize), cols = Math.ceil(W / most), rows = Math.ceil(H / most), w = Math.ceil(W / cols), h = Math.ceil(H / rows); r.setSize(w, h, false);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { camera.setViewOffset(W, H, i * w, j * h, w, h); r.shadowMap.autoUpdate = !(i || j); r.render(scene, camera); if (r.getContext().isContextLost()) throw new ArtError('Your browser ran out of graphics memory. Close some tabs, or try a smaller size.'); g.drawImage(r.domElement, i * w, j * h); }
  } finally { scene.remove(b.mesh); floor.geometry.dispose(); floor.material.dispose(); sun.dispose(); }
}
