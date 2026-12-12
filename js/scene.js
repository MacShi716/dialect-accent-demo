// 3D 场景：抽象的低多边形意象，不对应任何真实地图位置。
// 四座小岛：浙江「水乡」（水面、小桥、白墙黑瓦）、湖南「山岳」（低多边形山峰）、
// 四川「盆地」（梯田、竹林、火锅碗、辣椒串）、广东「港口」（骑楼、高塔、木棉、帆船）。
// 漂浮的拼音小牌子文字取自当前模式 syllable_map 里的真实映射行；
// 输入拼音时：变体环绕在当前模式的小岛上，触发规则时小岛发光、弹起并放出彩色波纹。
import * as THREE from "three";
import { RULE_COLORS } from "./accent.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const IS_MOBILE = matchMedia("(max-width: 720px)").matches;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function labelTexture(text, { bg = "#ffffffe6", fg = "#10222b", w = 256, h = 96 } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = bg;
  const r = 28;
  g.beginPath();
  g.moveTo(r, 4); g.arcTo(w - 4, 4, w - 4, h - 4, r); g.arcTo(w - 4, h - 4, 4, h - 4, r);
  g.arcTo(4, h - 4, 4, 4, r); g.arcTo(4, 4, w - 4, 4, r); g.closePath(); g.fill();
  g.fillStyle = fg;
  g.textAlign = "center"; g.textBaseline = "middle";
  let size = 44;
  g.font = `600 ${size}px "SF Mono",Menlo,Consolas,monospace`;
  while (g.measureText(text).width > w - 36 && size > 20) { size -= 2; g.font = `600 ${size}px "SF Mono",Menlo,Consolas,monospace`; }
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FONT_CJK = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif';

function textTexture(text, { bg = "#ffffffe6", fg = "#10222b", w = 256, h = 96, size = 44, font = FONT_CJK, weight = 700 } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (bg) {
    g.fillStyle = bg;
    const r = Math.min(28, h / 2 - 2);
    g.beginPath();
    g.moveTo(r, 4); g.arcTo(w - 4, 4, w - 4, h - 4, r); g.arcTo(w - 4, h - 4, 4, h - 4, r);
    g.arcTo(4, h - 4, 4, 4, r); g.arcTo(4, 4, w - 4, 4, r); g.closePath(); g.fill();
  }
  g.fillStyle = fg;
  g.textAlign = "center"; g.textBaseline = "middle";
  let s = size;
  g.font = weight + " " + s + "px " + font;
  while (g.measureText(text).width > w - 28 && s > 16) { s -= 2; g.font = weight + " " + s + "px " + font; }
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildBasin() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.0, 0.5, 8), flat(0x7a4b3a));
  base.position.y = -0.3; g.add(base);
  // 梯田：三层圆台
  [[3.9, 0.0, 0x6f9e45], [3.0, 0.16, 0x86b552], [2.1, 0.32, 0xa0c964]].forEach(([r, y, c]) => {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.12, 0.17, 8), flat(c));
    t.position.y = y; g.add(t);
  });
  // 竹林
  const rr = rng(21);
  const bamboo = flat(0x4f9a3b), leaf = flat(0x6dbb4a);
  for (let i = 0; i < 16; i++) {
    const a = rr() * Math.PI * 2, d = 2.2 + rr() * 1.2, h = 1.3 + rr() * 1.1;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, h, 5), bamboo);
    const x = -1.8 + Math.cos(a) * d * 0.45, z = -1.2 + Math.sin(a) * d * 0.45;
    stalk.position.set(x, 0.4 + h / 2, z); stalk.rotation.z = (rr() - 0.5) * 0.12;
    g.add(stalk);
    const tuft = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), leaf);
    tuft.scale.set(1.3, 0.7, 1.3); tuft.position.set(x, 0.4 + h, z);
    g.add(tuft);
  }
  // 火锅碗
  const pot = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.38, 14), flat(0x2d2a2a));
  const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.05, 14), flat(0xc4261d, { emissive: 0x4a0b08 }));
  soup.position.y = 0.2;
  pot.add(bowl, soup);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const chili = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), flat(0xf4d35e));
    chili.position.set(Math.cos(a) * 0.38, 0.26, Math.sin(a) * 0.38);
    pot.add(chili);
  }
  pot.position.set(1.0, 0.45, 0.9);
  g.add(pot);
  g.userData.steam = [];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    s.position.set(1.0, 1.0, 0.9); s.userData.ph = i / 3;
    g.add(s); g.userData.steam.push(s);
  }
  // 辣椒串
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.06), flat(0x6b4a2b));
  bar.position.set(1.6, 1.9, -1.2); g.add(bar);
  for (let i = 0; i < 7; i++) {
    const ch = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.46, 5), flat(0xd8342a));
    ch.position.set(0.9 + i * 0.23, 1.62, -1.2); ch.rotation.x = Math.PI;
    g.add(ch);
  }
  for (const x of [0.8, 2.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 5), flat(0x6b4a2b));
    post.position.set(x, 0.95, -1.2); g.add(post);
  }
  return g;
}

function buildHarbor() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.0, 0.5, 10), flat(0x8a9aa3));
  base.position.y = -0.3; g.add(base);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.1, 10), flat(0x2a6f9e, { transparent: true, opacity: 0.95 }));
  water.position.y = -0.02; g.add(water);
  // 码头平台
  const quay = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.9), flat(0xb8b0a2));
  quay.position.set(0, 0.1, -1.7); g.add(quay);
  // 骑楼：一排彩色小楼，底层有深色拱门
  const cols = [0xe9c46a, 0xe8998d, 0xa8dadc, 0xf4a261, 0xcfe1b9];
  cols.forEach((c, i) => {
    const h = 0.9 + (i % 3) * 0.25;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.98, h, 1.1), flat(c));
    b.position.set(-2.0 + i * 1.0, 0.2 + h / 2, -1.7);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.06), flat(0x35302c));
    door.position.set(-2.0 + i * 1.0, 0.45, -1.14);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, 1.16), flat(0x4a4f55));
    roof.position.set(-2.0 + i * 1.0, 0.2 + h + 0.03, -1.7);
    g.add(b, door, roof);
  });
  // 高塔
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.62, 3.5, 0.62), flat(0xcfd8dc));
  tower.position.set(2.7, 1.95, 0.3); g.add(tower);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.9, 0.66), flat(0x4fa3d9, { emissive: 0x0b2a40 }));
  glass.position.set(2.7, 3.45, 0.3); g.add(glass);
  const tower2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.3, 0.5), flat(0xb0bec5));
  tower2.position.set(1.9, 1.3, 0.9); g.add(tower2);
  // 木棉：红花树
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.5, 6), flat(0x6b4a2b));
  trunk.position.y = 0.75; tree.add(trunk);
  for (const [x, y, z] of [[0, 1.7, 0], [0.4, 1.5, 0.1], [-0.38, 1.45, -0.1], [0.1, 1.95, -0.2], [-0.1, 1.5, 0.4]]) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), flat(0xe03e2d, { emissive: 0x3a0804 }));
    f.position.set(x, y, z); tree.add(f);
  }
  tree.position.set(-2.4, 0.1, 1.5); g.add(tree);
  // 帆船
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.38), flat(0x5b3a24));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 5), flat(0x3a2a1c));
  mast.position.y = 0.7;
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.03), flat(0xc0392b));
  sail.position.set(0.0, 0.78, 0.04);
  boat.add(hull, mast, sail);
  boat.position.set(-0.3, 0.06, 1.7);
  g.add(boat);
  g.userData.boat = boat;
  return g;
}

const MODE_TITLE = { zhejiang: "浙江人模式", hunan: "湖南人模式", sichuan: "四川人模式", guangdong: "广东人模式" };
const MODE_TAG_BG = { zhejiang: "#d8f3f8", hunan: "#ffe4d0", sichuan: "#ffd9dc", guangdong: "#e6f4cf", none: "#ffffff" };
const IDS = ["zhejiang", "hunan", "sichuan", "guangdong"];

function flat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0, ...extra });
}

function buildWaterTown() {
  const g = new THREE.Group();
  const water = new THREE.Mesh(new THREE.CircleGeometry(4.2, 28, 0, Math.PI * 2).rotateX(-Math.PI / 2), flat(0x2b9bb5, { transparent: true, opacity: 0.92 }));
  // 用带细分的平面做水波
  const geo = new THREE.CircleGeometry(4.2, 36, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const wave = new THREE.Mesh(geo, flat(0x2aa3bf, { transparent: true, opacity: 0.94 }));
  wave.userData.base = geo.attributes.position.array.slice();
  g.add(wave);
  g.userData.wave = wave;
  // 岸边的底座
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.0, 0.5, 28), flat(0xb9c7c3));
  base.position.y = -0.3; g.add(base);
  // 小房子：白墙黑瓦
  const wall = flat(0xf3f1ea), roof = flat(0x2c3438);
  const spots = [[-2.3, -1.2, 0.2], [-1.2, -2.2, -0.3], [2.2, -1.6, 0.4], [2.6, 0.4, -0.1], [-2.7, 1.1, 0.5], [1.4, 2.2, 0.15]];
  spots.forEach(([x, z, ry], i) => {
    const h = new THREE.Group();
    const s = 0.8 + (i % 3) * 0.18;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9 * s, 0.7 * s, 0.7 * s), wall);
    body.position.y = 0.35 * s;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.82 * s, 0.5 * s, 4), roof);
    top.rotation.y = Math.PI / 4; top.scale.set(1.1, 1, 0.85);
    top.position.y = 0.7 * s + 0.25 * s;
    h.add(body, top);
    h.position.set(x, 0.05, z); h.rotation.y = ry;
    g.add(h);
  });
  // 拱桥
  const bridge = new THREE.Group();
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.17, 6, 12, Math.PI), flat(0xcfc6b4));
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.55), flat(0xe0d8c6));
  deck.position.y = 0.92;
  bridge.add(arch, deck);
  bridge.position.set(0, 0.0, 0.2);
  g.add(bridge);
  // 乌篷船
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.34), flat(0x4a3a2c));
  const cover = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.55, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), flat(0x23282b));
  cover.position.y = 0.1;
  boat.add(hull, cover);
  boat.position.set(-0.4, 0.1, -1.0);
  g.add(boat);
  g.userData.boat = boat;
  return g;
}

function buildMountains() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.35, 4.0, 0.5, 9), flat(0x6b5a45));
  base.position.y = -0.3; g.add(base);
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.1, 9), flat(0x5e8f4a));
  ground.position.y = -0.02; g.add(ground);
  const r = rng(7);
  const greens = [0x4e7f3f, 0x3f6e47, 0x5a8d4c, 0x6b9a54];
  const peaks = [[0, -0.3, 1.5, 2.9], [-1.7, 0.6, 1.2, 2.0], [1.7, 0.5, 1.3, 2.3], [-0.6, 1.8, 0.9, 1.3], [1.0, -1.9, 1.1, 1.7], [-2.5, -1.2, 0.9, 1.4], [2.7, -1.0, 0.8, 1.2], [0.2, 2.9, 0.6, 0.8]];
  peaks.forEach(([x, z, rad, h], i) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 5 + (i % 3)), flat(greens[i % greens.length]));
    m.position.set(x, h / 2, z);
    m.rotation.y = r() * 3;
    g.add(m);
    if (h > 2) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.38, h * 0.26, 5 + (i % 3)), flat(0xe9ede6));
      cap.position.set(x, h - h * 0.13, z); cap.rotation.y = m.rotation.y;
      g.add(cap);
    }
  });
  // 一小串红灯笼点缀（抽象，不指代具体景点）
  for (let i = 0; i < 4; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 5), flat(0xd8402a, { emissive: 0x5a1208 }));
    l.position.set(-1.0 + i * 0.7, 0.35 + (i % 2) * 0.12, 3.0 - i * 0.12);
    g.add(l);
  }
  return g;
}


export async function initScene(canvas, data, { onPickMode }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_MOBILE, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  camera.position.set(0, 12, 20);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x55503f, 1.35));
  const sun = new THREE.DirectionalLight(0xfff3dc, 2.1);
  sun.position.set(6, 10, 6);
  scene.add(sun);

  // 四座小岛排成 2×2；基准位置，实际位置 = 基准 × 布局缩放 k（竖屏时缩小）
  const islands = {
    zhejiang: { g: buildWaterTown(), base: new THREE.Vector3(-5.2, 0, -4.7) },
    hunan: { g: buildMountains(), base: new THREE.Vector3(5.2, 0, -4.7) },
    sichuan: { g: buildBasin(), base: new THREE.Vector3(-5.2, 0, 4.7) },
    guangdong: { g: buildHarbor(), base: new THREE.Vector3(5.2, 0, 4.7) },
  };
  const picks = [];
  for (const id of IDS) {
    const isl = islands[id];
    isl.g.userData.mode = id;
    isl.focus = 1; isl.target = 1; isl.glow = 0; isl.hop = 0; isl.glowColor = new THREE.Color(0xffffff);
    isl.mats = [];
    isl.g.traverse(o => { if (o.isMesh && o.material && o.material.emissive) isl.mats.push({ m: o.material, base: o.material.emissive.clone() }); });
    // 岛名牌
    const name = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(MODE_TITLE[id], { bg: MODE_TAG_BG[id] + "f0", w: 320, h: 96, size: 44 }), transparent: true, depthWrite: false }));
    name.scale.set(3.0, 0.9, 1); name.position.set(0, 0.25, 4.9); name.renderOrder = 5;
    isl.g.add(name);
    scene.add(isl.g); picks.push(isl.g);
  }

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.enablePan = false; controls.enableZoom = false;
  controls.minPolarAngle = 0.85; controls.maxPolarAngle = 1.4;
  controls.autoRotate = !REDUCED; controls.autoRotateSpeed = 0.45;
  controls.target.set(0, 0.6, 0);
  canvas.style.touchAction = "pan-y"; // 手机上竖向滑动仍然翻页

  // 漂浮的拼音牌子
  const COUNT = IS_MOBILE ? 16 : 24;
  const sprites = [];
  const tex = new Map();
  const pool = {};
  for (const id of IDS) {
    const seen = new Set(); pool[id] = [];
    for (const [a, b] of data.modes[id].edges) {
      const k = [a, b].sort().join("⇄");
      if (!seen.has(k)) { seen.add(k); pool[id].push(a + " ⇄ " + b); }
    }
  }
  const r = rng(11);
  function textFor(i, mode) {
    const id = mode === "none" ? IDS[i % 4] : mode;
    const list = pool[id];
    return list[Math.floor((i * 7 + 3) % list.length)];
  }
  function getTex(text, mode, id) {
    const key = text + "|" + mode + "|" + id;
    if (!tex.has(key)) tex.set(key, labelTexture(text, { bg: MODE_TAG_BG[mode === "none" ? IDS[id % 4] : mode] + "e8" }));
    return tex.get(key);
  }
  for (let i = 0; i < COUNT; i++) {
    const mat = new THREE.SpriteMaterial({ map: getTex(textFor(i, "none"), "none", i), transparent: true, depthWrite: false });
    const s = new THREE.Sprite(mat);
    const ang = r() * Math.PI * 2, rad = 6 + r() * 7;
    s.userData = { ang, rad, y: 2.2 + r() * 5.0, sp: 0.03 + r() * 0.06, ph: r() * 6.28, scale: 0.7 + r() * 0.4, appear: 1, pending: null };
    s.scale.set(0.001, 0.001, 1);
    sprites.push(s); scene.add(s);
  }

  // 输入变体环 + 纠错词牌 + 规则波纹
  const ring = [];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
    s.visible = false; s.renderOrder = 10;
    ring.push(s); scene.add(s);
  }
  const wordSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }));
  wordSprite.visible = false; wordSprite.renderOrder = 12; scene.add(wordSprite);
  const waves = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.visible = false; m.userData = { t: 1, delay: 0, id: null };
    waves.push(m); scene.add(m);
  }
  let ringData = [], wordInfo = null;
  let mode = "none";
  let k = 1;                       // 布局缩放
  let shift = 0.45;                // 选中某个模式时，相机朝那座岛平移多少
  const camTarget = new THREE.Vector3(0, 0.6, 0);
  const ringCenter = new THREE.Vector3(0, 0, 0);
  const stats = { pulses: 0, lastRules: [], lastMode: "none" };

  function islandPos(id) { return islands[id].base.clone().multiplyScalar(k); }
  function setMode(m) {
    mode = m;
    for (const id of IDS) islands[id].target = m === "none" ? 1 : id === m ? 1.14 : 0.86;
    const tp = m === "none" ? new THREE.Vector3() : islandPos(m).multiplyScalar(shift);
    camTarget.set(tp.x, 0.6, tp.z);
    sprites.forEach((s, i) => {
      s.userData.pending = { text: textFor(i, m), mode: m, id: i };
      s.userData.appear = -1; // 先缩小，再换图，再放大
    });
    refreshRing();
  }

  function ringColor(v) {
    if (v.penalty === 0) return "#ffffff";
    return RULE_COLORS[v.rules && v.rules[0]] || "#ffd2b0";
  }
  function refreshRing() {
    ring.forEach((s, i) => {
      const v = ringData[i];
      if (!v) { s.visible = false; return; }
      s.material.map = labelTexture(v.pinyin, { bg: ringColor(v) + "f2", fg: "#10222b", w: 192, h: 80 });
      s.material.needsUpdate = true;
      s.visible = true;
      s.userData.born = performance.now();
    });
    if (wordInfo && wordInfo.word) {
      const col = wordInfo.corrected ? (RULE_COLORS[wordInfo.rules[0]] || "#ffd2b0") : "#ffffff";
      wordSprite.material.map = textTexture(wordInfo.word, { bg: col + "f2", fg: "#10222b", w: 320, h: 140, size: 84 });
      wordSprite.material.needsUpdate = true;
      wordSprite.visible = true; wordSprite.userData.born = performance.now();
    } else wordSprite.visible = false;
  }

  function pulse(id, rules) {
    if (!id || id === "none" || !rules.length) return;
    const isl = islands[id];
    isl.glow = 1; isl.hop = 1;
    isl.glowColor.set(RULE_COLORS[rules[0]] || "#ffffff");
    stats.pulses++; stats.lastRules = [...rules]; stats.lastMode = id;
    rules.slice(0, 3).forEach((rid, i) => {
      const w = waves.find(x => x.userData.t >= 1);
      if (!w) return;
      w.material.color.set(RULE_COLORS[rid] || "#ffffff");
      w.userData = { t: -i * 0.25, id };
      w.visible = true;
    });
    // 没有第二、三条规则时，再补两圈同色波纹，让反馈更明显
    for (let i = rules.length; i < 3; i++) {
      const w = waves.find(x => x.userData.t >= 1);
      if (!w) break;
      w.material.color.set(RULE_COLORS[rules[0]] || "#ffffff");
      w.userData = { t: -i * 0.25, id };
      w.visible = true;
    }
  }

  // payload: { variants, word, corrected, rules } 或 null
  function setResult(p, fromInput) {
    if (!p) { ringData = []; wordInfo = null; refreshRing(); return; }
    ringData = p.variants.slice(0, 8);
    wordInfo = p.word ? { word: p.word, corrected: p.corrected, rules: p.rules } : null;
    refreshRing();
    if (fromInput && p.corrected) pulse(mode, p.rules);
  }

  // 点击岛屿切换模式（拖动不算点击）
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  canvas.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointerup", e => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) { down = null; return; }
    down = null;
    const rc = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - rc.left) / rc.width) * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(picks, true)[0];
    if (hit) {
      let o = hit.object;
      while (o && !o.userData.mode) o = o.parent;
      if (o) onPickMode(o.userData.mode);
    }
  });

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // 竖屏：岛缩小、相机拉近，并把画面整体下移，给标题和按钮留位置
    const portrait = camera.aspect < 0.8, mid = camera.aspect < 1.3;
    k = portrait ? 0.5 : mid ? 0.75 : 1;
    shift = portrait ? 0.12 : mid ? 0.3 : 0.45;
    const dist = portrait ? 31 : mid ? 33 : 30;
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    camera.setViewOffset(w, h, 0, -h * (portrait ? 0.16 : 0.11), w, h);
    camera.updateProjectionMatrix();
    const tp = mode === "none" ? new THREE.Vector3() : islandPos(mode).multiplyScalar(shift);
    camTarget.set(tp.x, 0.6, tp.z);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(canvas);

  const clock = new THREE.Clock();
  let t = 0;
  const tmp = new THREE.Vector3();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { clock.getDelta(); return; }
    const dt = Math.min(clock.getDelta(), 0.05);
    t += dt;
    IDS.forEach((id, n) => {
      const isl = islands[id], g = isl.g;
      isl.focus += (isl.target - isl.focus) * Math.min(1, dt * 4);
      isl.glow = Math.max(0, isl.glow - dt * 0.9);
      isl.hop = Math.max(0, isl.hop - dt * 1.6);
      g.scale.setScalar(isl.focus * k);
      g.position.copy(isl.base).multiplyScalar(k);
      g.position.y = (Math.sin(t * 0.8 + n * 1.3) * 0.12 + (isl.focus - 1) * 1.2) * k + Math.sin(isl.hop * Math.PI) * 0.7 * k;
      g.rotation.y = Math.sin(t * 0.2 + n) * 0.08;
      for (const { m, base } of isl.mats) {
        const gk = isl.glow * 0.42;
        m.emissive.setRGB(base.r + isl.glowColor.r * gk, base.g + isl.glowColor.g * gk, base.b + isl.glowColor.b * gk);
      }
    });
    // 水波
    const zj = islands.zhejiang.g;
    const wv = zj.userData.wave, pos = wv.geometry.attributes.position, base = wv.userData.base;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      pos.setY(i, Math.sin(x * 1.3 + t * 1.6) * 0.06 + Math.cos(z * 1.1 + t * 1.2) * 0.05);
    }
    pos.needsUpdate = true; wv.geometry.computeVertexNormals();
    zj.userData.boat.position.x = -0.4 + Math.sin(t * 0.5) * 0.9;
    zj.userData.boat.rotation.y = Math.cos(t * 0.5) * 0.15;
    const gb = islands.guangdong.g.userData.boat;
    gb.position.x = -0.3 + Math.sin(t * 0.45 + 1) * 1.0; gb.rotation.z = Math.sin(t * 1.1) * 0.05;
    for (const s of islands.sichuan.g.userData.steam) {
      const ph = (t * 0.35 + s.userData.ph) % 1;
      s.position.y = 1.0 + ph * 1.1; s.material.opacity = 0.5 * (1 - ph); s.scale.setScalar(0.6 + ph);
    }

    // 相机目标缓动：把相机整体平移，保持用户拖出来的视角
    const d = camTarget.clone().sub(controls.target).multiplyScalar(Math.min(1, dt * 3));
    controls.target.add(d); camera.position.add(d);

    // 牌子
    sprites.forEach(s => {
      const u = s.userData;
      u.ang += u.sp * dt * (REDUCED ? 0.2 : 1);
      s.position.set(Math.cos(u.ang) * u.rad * (k < 1 ? 0.7 : 1), u.y * (k < 1 ? 0.75 : 1) + Math.sin(t * 0.9 + u.ph) * 0.25, Math.sin(u.ang) * u.rad * 0.6 * (k < 1 ? 0.7 : 1));
      if (u.appear < 1 && u.pending) {
        u.appear += dt * 4;
        if (u.appear >= 0 && u.pending) {
          s.material.map = getTex(u.pending.text, u.pending.mode, u.pending.id);
          s.material.needsUpdate = true;
          u.pending = null; u.appear = 0;
        }
      } else if (u.appear < 1) u.appear = Math.min(1, u.appear + dt * 2.2);
      const sc = u.scale * (u.appear < 0 ? 1 + u.appear : u.appear) * (k < 1 ? 0.8 : 1);
      s.scale.set(Math.max(0.001, sc * 2.0), Math.max(0.001, sc * 0.75), 1);
    });

    // 变体环：绕在当前模式的小岛上方（没选模式时在场景中央）
    const centerTarget = mode === "none" ? tmp.set(0, 0, 0) : tmp.copy(islandPos(mode));
    ringCenter.lerp(centerTarget, Math.min(1, dt * 5));
    const rk = k < 1 ? Math.max(k, 0.62) : 1;
    const n = ringData.length;
    ring.forEach((s, i) => {
      if (!s.visible) return;
      const a = t * 0.5 + (i / Math.max(n, 1)) * Math.PI * 2;
      s.position.set(ringCenter.x + Math.cos(a) * 2.5 * rk, 3.9 * rk + Math.sin(t * 1.4 + i) * 0.12, ringCenter.z + Math.sin(a) * 1.5 * rk);
      const age = Math.min(1, (performance.now() - s.userData.born) / 350);
      const sc = rk * age;
      s.scale.set(1.5 * sc + 0.001, 0.63 * sc + 0.001, 1);
    });
    if (wordSprite.visible) {
      wordSprite.position.set(ringCenter.x, 5.4 * rk + Math.sin(t * 1.2) * 0.1, ringCenter.z);
      const age = Math.min(1, (performance.now() - wordSprite.userData.born) / 400);
      const e = 1 + 0.12 * Math.sin(Math.min(1, age) * Math.PI);
      wordSprite.scale.set(2.6 * rk * age * e + 0.001, 1.14 * rk * age * e + 0.001, 1);
    }
    // 规则波纹
    for (const w of waves) {
      if (w.userData.t >= 1) { w.visible = false; continue; }
      w.userData.t += dt * 0.9;
      if (w.userData.t < 0) { w.material.opacity = 0; continue; }
      const p = Math.min(1, w.userData.t);
      const c = islandPos(w.userData.id);
      w.position.set(c.x, 0.3 * k, c.z);
      w.scale.setScalar((1.5 + p * 4.2) * k);
      w.material.opacity = (1 - p) * 0.95;
    }
    controls.update();
    renderer.render(scene, camera);
  }
  frame();
  // 供自测：小岛的屏幕坐标、暂停自转
  function screenPos(id) {
    const p = islandPos(id); p.y += 1.0 * k;
    p.project(camera);
    const rc = canvas.getBoundingClientRect();
    return { x: rc.left + (p.x + 1) / 2 * rc.width, y: rc.top + (1 - p.y) / 2 * rc.height };
  }
  function setAutoRotate(b) { controls.autoRotate = !!b; }
  const api = { setMode, setResult, renderer, stats, screenPos, setAutoRotate };
  window.__dialectScene = api; // 供自测读取状态（只读统计）
  return api;
}
