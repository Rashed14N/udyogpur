import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { OFFICE_CATEGORIES, OFFICE_PRESETS, PRESET_MAP } from './officePresets.js';

// =============================================================================
// Shared DOM & Math Helpers (declared first to avoid TDZ errors)
// =============================================================================
const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const snap = (v, step = 0.25) => Math.round(v / step) * step;

const ROOM_W = 12;      // X: -6 to +6
const ROOM_D = 9;       // Z: -4.5 to +4.5
const ROOM_H = 3.2;     // Y: 0 to 3.2
const HALF_W = ROOM_W / 2;
const HALF_D = ROOM_D / 2;
const WALL_T = 0.14;
const GRID_STEP = 0.25;
const STORAGE_KEY = 'udyogpurOfficeStudio.v1';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shadeHex(hex, factor) {
  const c = new THREE.Color(hex);
  c.r = clamp(c.r * factor, 0, 1);
  c.g = clamp(c.g * factor, 0, 1);
  c.b = clamp(c.b * factor, 0, 1);
  return '#' + c.getHexString();
}

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.65,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.06,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
    emissive: opts.emissive !== undefined ? opts.emissive : 0x000000,
    emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 0,
    side: opts.side !== undefined ? opts.side : THREE.FrontSide,
    map: opts.map || null,
  });
}

function setMeshShadows(obj, cast = true, receive = true) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

// =============================================================================
// Toast Notification Helper
// =============================================================================
const toastWrap = $('toast-wrap');
function showToast(message, duration = 3000) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  toastWrap.appendChild(el);
  setTimeout(() => {
    el.classList.add('fade-out');
    setTimeout(() => el.remove(), 280);
  }, duration);
}

// =============================================================================
// Procedural Canvas Textures (100% Offline)
// =============================================================================
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function makeWoodFloorTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(101);
  ctx.fillStyle = '#b9936c';
  ctx.fillRect(0, 0, 512, 512);
  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const offset = (row % 2) * 128;
    for (let col = -1; col < 3; col++) {
      const x = col * 256 + offset;
      const tone = 0.88 + rng() * 0.22;
      ctx.fillStyle = `rgb(${Math.round(182 * tone)},${Math.round(140 * tone)},${Math.round(98 * tone)})`;
      ctx.fillRect(x, y, 256, plankH);
      for (let gLine = 0; gLine < 18; gLine++) {
        ctx.strokeStyle = `rgba(92, 60, 32, ${0.05 + rng() * 0.08})`;
        ctx.lineWidth = 1 + rng() * 1.4;
        ctx.beginPath();
        const gy = y + rng() * plankH;
        ctx.moveTo(x, gy);
        ctx.bezierCurveTo(x + 85, gy + (rng() - 0.5) * 6, x + 170, gy + (rng() - 0.5) * 6, x + 256, gy + (rng() - 0.5) * 3);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(70, 46, 24, 0.26)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, 254, plankH - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

function makeConcreteTileTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  const rng = mulberry32(202);
  ctx.fillStyle = '#dde2e8';
  ctx.fillRect(0, 0, 512, 512);
  const tiles = 4;
  const size = 512 / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const base = 216 + Math.round((rng() - 0.5) * 14);
      ctx.fillStyle = `rgb(${base},${base + 2},${base + 5})`;
      ctx.fillRect(tx * size + 2, ty * size + 2, size - 4, size - 4);
      for (let i = 0; i < 65; i++) {
        const s = 1 + rng() * 3;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(120,130,145,0.12)';
        ctx.fillRect(tx * size + rng() * size, ty * size + rng() * size, s, s);
      }
    }
  }
  ctx.strokeStyle = '#c5ccd5';
  ctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const p = i * size;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  return tex;
}

function makeWindowBackdropTexture(night) {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (night) {
    grad.addColorStop(0, '#0b1426');
    grad.addColorStop(0.6, '#172554');
    grad.addColorStop(1, '#1e293b');
  } else {
    grad.addColorStop(0, '#7cc0f8');
    grad.addColorStop(0.65, '#cbe7fc');
    grad.addColorStop(1, '#eef5fa');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (night) {
    const rng = mulberry32(42);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 45; i++) {
      ctx.beginPath(); ctx.arc(rng() * 512, rng() * 140, 0.8 + rng() * 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(380, 62, 22, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    [[110, 74, 34], [140, 66, 28], [170, 76, 24], [340, 92, 32], [374, 86, 26]].forEach(([x, y, r]) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
  }

  const rng2 = mulberry32(99);
  ctx.fillStyle = night ? '#0f172a' : '#b7cee0';
  let bx = 0;
  while (bx < 512) {
    const bw = 28 + rng2() * 44;
    const bh = 38 + rng2() * 78;
    ctx.fillRect(bx, 256 - bh, bw - 3, bh);
    if (night) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      for (let wy = 256 - bh + 8; wy < 246; wy += 12) {
        for (let wx = bx + 5; wx < bx + bw - 10; wx += 9) {
          if (rng2() > 0.55) ctx.fillRect(wx, wy, 4, 6);
        }
      }
      ctx.fillStyle = '#0f172a';
    }
    bx += bw;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMonitorScreenTexture() {
  const c = makeCanvas(320, 192);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 320, 192);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(14, 14, 292, 164);
  ctx.fillStyle = '#334155';
  ctx.fillRect(14, 14, 292, 22);
  ['#ef4444', '#f59e0b', '#22c55e'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(28 + i * 14, 25, 4, 0, Math.PI * 2); ctx.fill();
  });
  [42, 74, 58, 96, 82, 112, 68].forEach((h, i) => {
    ctx.fillStyle = i % 2 === 0 ? '#14b8a6' : '#38bdf8';
    ctx.fillRect(36 + i * 36, 156 - h, 24, h);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWallArtTexture(accent = '#0f766e') {
  const c = makeCanvas(256, 320);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(128, 128, 68, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath(); ctx.arc(166, 198, 42, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(46, 254); ctx.lineTo(210, 254); ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWhiteboardTexture() {
  const c = makeCanvas(384, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 384, 256);
  ctx.fillStyle = '#0f766e';
  ctx.font = '700 20px sans-serif';
  ctx.fillText('Udyogpur Roadmap', 24, 42);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 64, 156, 62);
  ctx.strokeRect(204, 64, 156, 62);
  ctx.beginPath(); ctx.moveTo(180, 95); ctx.lineTo(204, 95); ctx.stroke();
  ctx.fillStyle = '#64748b';
  ctx.font = '14px sans-serif';
  ctx.fillText('Place Photo', 48, 100);
  ctx.fillText('Office Launch', 222, 100);
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(32, 210); ctx.lineTo(110, 178); ctx.lineTo(190, 190); ctx.lineTo(280, 152); ctx.lineTo(350, 146);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawCaptionText(ctx, text, x, y, maxW, maxFs, color) {
  const label = (text || 'Place Photo').trim();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = maxFs;
  ctx.font = `700 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  while (ctx.measureText(label).width > maxW && fs > 11) {
    fs -= 2;
    ctx.font = `700 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  }
  ctx.fillText(label, x, y);
}

// Formats an uploaded place photo into one of 5 stand display styles
function drawFormattedPhotoCanvas(ctx, w, h, img, format = 'fit', caption = 'Place Photo', accent = '#0f766e') {
  const fmt = format || 'fit';

  // Background per format
  if (fmt === 'wide') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }

  // Determine image slot rectangle
  let ix = 0, iy = 0, iw = w, ih = h;
  let capY = h - 30;
  let capColor = '#0f172a';

  if (fmt === 'poster') {
    const pad = Math.round(Math.min(w, h) * 0.08);
    ix = pad; iy = pad; iw = w - pad * 2; ih = h - pad * 2 - 48;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.strokeRect(ix - 2, iy - 2, iw + 4, ih + 4);
    capY = h - 28;
  } else if (fmt === 'polaroid') {
    const pad = Math.round(Math.min(w, h) * 0.06);
    ix = pad; iy = pad; iw = w - pad * 2; ih = h - pad - Math.round(h * 0.22);
    capY = h - Math.round(h * 0.11);
  } else if (fmt === 'wide') {
    const targetH = Math.min(h - 66, Math.round(w * (9 / 16)));
    ix = 16; iw = w - 32; ih = Math.max(80, targetH);
    iy = Math.round((h - 44 - ih) / 2);
    capY = h - 26;
    capColor = '#f8fafc';
  } else if (fmt === 'cover') {
    ix = 0; iy = 0; iw = w; ih = h;
    capY = h - 28;
    capColor = '#ffffff';
  } else {
    // 'fit'
    const pad = Math.round(Math.min(w, h) * 0.05);
    ix = pad; iy = pad; iw = w - pad * 2; ih = h - pad * 2 - 44;
    capY = h - 26;
  }

  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();

    if (fmt === 'cover' || fmt === 'wide') {
      // Aspect-fill crop
      const scale = Math.max(iw / img.width, ih / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
    } else {
      // Aspect-fit preserve ratio
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(ix, iy, iw, ih);
      const scale = Math.min(iw / img.width, ih / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
    }
    ctx.restore();
  } else {
    // Crisp placeholder inviting user to upload a place photo
    const grad = ctx.createLinearGradient(ix, iy, ix + iw, iy + ih);
    grad.addColorStop(0, shadeHex(accent, 0.92));
    grad.addColorStop(1, '#1e293b');
    ctx.fillStyle = grad;
    ctx.fillRect(ix, iy, iw, ih);

    // Subtle photo frame icon
    const cx = ix + iw / 2;
    const cy = iy + ih / 2 - 18;
    const iconW = Math.min(iw, ih) * 0.28;
    const iconH = iconW * 0.72;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    roundRect(ctx, cx - iconW / 2, cy - iconH / 2, iconW, iconH, 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - iconW * 0.18, cy - iconH * 0.12, iconW * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - iconW * 0.36, cy + iconH * 0.32);
    ctx.lineTo(cx - iconW * 0.08, cy + iconH * 0.02);
    ctx.lineTo(cx + iconW * 0.12, cy + iconH * 0.2);
    ctx.lineTo(cx + iconW * 0.28, cy + iconH * 0.08);
    ctx.lineTo(cx + iconW * 0.38, cy + iconH * 0.32);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const subFs = Math.max(14, Math.round(Math.min(w, h) * 0.048));
    ctx.font = `800 ${subFs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText('UPLOAD PLACE PHOTO', cx, cy + iconH * 0.85);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `600 ${Math.max(11, Math.round(subFs * 0.72))}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(`Format: ${fmt.toUpperCase()}`, cx, cy + iconH * 0.85 + subFs + 8);
  }

  // Caption bar
  if (fmt === 'cover') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, h - 54, w, 54);
  }
  drawCaptionText(ctx, caption, w / 2, capY, w - 36, Math.max(15, Math.round(Math.min(w, h) * 0.052)), capColor);
}

function drawLogoCanvas(ctx, w, h, text, img) {
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  if (img) {
    const pad = 22;
    const ratio = Math.min((w - pad * 2) / img.width, (h - pad * 2) / img.height);
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return;
  }
  drawCaptionText(ctx, (text || 'UDYOGPUR OFFICE').toUpperCase(), w / 2, h / 2 + 2, w - 64, 62, '#f3d36b');
}

function drawNeonCanvas(ctx, w, h, text, color) {
  ctx.clearRect(0, 0, w, h);
  const label = (text || 'OPEN').toUpperCase();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let fs = 96;
  ctx.font = `800 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  while (ctx.measureText(label).width > w - 48 && fs > 26) {
    fs -= 4;
    ctx.font = `800 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  }
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 24;
  ctx.fillStyle = color;
  ctx.fillText(label, w / 2, h / 2);
  ctx.shadowBlur = 10;
  ctx.fillText(label, w / 2, h / 2);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, w / 2, h / 2);
  ctx.restore();
}

function downscaleImageToDataUrl(file, maxSize = 640) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const c = makeCanvas(Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale)));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

// =============================================================================
// Scene Setup
// =============================================================================
const canvas = $('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#dfe7ef');

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.08, 120);
camera.position.set(8.2, 6.2, 10.6);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.target.set(0, 1.15, -0.2);
controls.minDistance = 1.4;
controls.maxDistance = 26;
controls.maxPolarAngle = Math.PI * 0.495;
controls.update();

// Lighting
const hemiLight = new THREE.HemisphereLight(0xf6faff, 0xb8aa98, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
sunLight.position.set(11, 9.5, 5.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 36;
sunLight.shadow.camera.left = -9;
sunLight.shadow.camera.right = 9;
sunLight.shadow.camera.top = 9;
sunLight.shadow.camera.bottom = -9;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.025;
scene.add(sunLight);

// 4 ceiling panel point lights
const ceilingGroup = new THREE.Group();
const ceilingLights = [];
const panelPositions = [[-3, ROOM_H - 0.06, -2], [3, ROOM_H - 0.06, -2], [-3, ROOM_H - 0.06, 2], [3, ROOM_H - 0.06, 2]];
const panelFrameMat = makeMat('#cbd5e1', { roughness: 0.4, metalness: 0.4 });
const panelGlowMat = makeMat('#fffdf5', { roughness: 0.2, emissive: 0xfff8e7, emissiveIntensity: 1.25 });

panelPositions.forEach(([px, py, pz]) => {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.72), panelFrameMat);
  frame.position.set(px, py + 0.02, pz);
  ceilingGroup.add(frame);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.58), panelGlowMat);
  glow.rotation.x = Math.PI / 2;
  glow.position.set(px, py - 0.015, pz);
  ceilingGroup.add(glow);
  const pt = new THREE.PointLight(0xfff7ea, 1.35, 11, 1.6);
  pt.position.set(px, ROOM_H - 0.35, pz);
  scene.add(pt);
  ceilingLights.push(pt);
});
scene.add(ceilingGroup);

// Room Textures
const woodFloorTex = makeWoodFloorTexture();
const concreteFloorTex = makeConcreteTileTexture();
const daySkyTex = makeWindowBackdropTexture(false);
const nightSkyTex = makeWindowBackdropTexture(true);

const floorMat = makeMat('#ffffff', { map: woodFloorTex, roughness: 0.65, metalness: 0.05 });
const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D), floorMat);
floorMesh.position.set(0, -0.06, 0);
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const backWallMat = makeMat('#1f4e5f', { roughness: 0.85 });
const sideWallMat = makeMat('#eef2f6', { roughness: 0.88 });
const trimMat = makeMat('#cbd5e1', { roughness: 0.5, metalness: 0.15 });

const backWallGroup = new THREE.Group();
const backWallMesh = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, ROOM_H, WALL_T), backWallMat);
backWallMesh.position.set(0, ROOM_H / 2, -HALF_D - WALL_T / 2);
backWallMesh.receiveShadow = true; backWallMesh.castShadow = true;
backWallGroup.add(backWallMesh);
const backBase = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, 0.04), trimMat);
backBase.position.set(0, 0.06, -HALF_D + 0.02);
backWallGroup.add(backBase);
scene.add(backWallGroup);

const leftWallGroup = new THREE.Group();
const leftWallMesh = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H, ROOM_D), sideWallMat);
leftWallMesh.position.set(-HALF_W - WALL_T / 2, ROOM_H / 2, 0);
leftWallMesh.receiveShadow = true; leftWallMesh.castShadow = true;
leftWallGroup.add(leftWallMesh);
const leftBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, ROOM_D), trimMat);
leftBase.position.set(-HALF_W + 0.02, 0.06, 0);
leftWallGroup.add(leftBase);
scene.add(leftWallGroup);

// Right wall with large window
const rightWallGroup = new THREE.Group();
const winZMin = -2.7, winZMax = 2.7, winYMin = 0.85, winYMax = 2.65;
const winW = winZMax - winZMin, winH = winYMax - winYMin;
const rwBackLen = winZMin - (-HALF_D), rwFrontLen = HALF_D - winZMax, rwX = HALF_W + WALL_T / 2;

const rwBack = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H, rwBackLen), sideWallMat);
rwBack.position.set(rwX, ROOM_H / 2, -HALF_D + rwBackLen / 2);
rwBack.receiveShadow = true; rwBack.castShadow = true; rightWallGroup.add(rwBack);

const rwFront = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H, rwFrontLen), sideWallMat);
rwFront.position.set(rwX, ROOM_H / 2, winZMax + rwFrontLen / 2);
rwFront.receiveShadow = true; rwFront.castShadow = true; rightWallGroup.add(rwFront);

const rwBottom = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, winYMin, winW), sideWallMat);
rwBottom.position.set(rwX, winYMin / 2, 0);
rwBottom.receiveShadow = true; rwBottom.castShadow = true; rightWallGroup.add(rwBottom);

const rwTop = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H - winYMax, winW), sideWallMat);
rwTop.position.set(rwX, winYMax + (ROOM_H - winYMax) / 2, 0);
rwTop.receiveShadow = true; rwTop.castShadow = true; rightWallGroup.add(rwTop);

const winFrameMat = makeMat('#334155', { roughness: 0.35, metalness: 0.55 });
const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, winW + 0.16), trimMat);
sill.position.set(HALF_W + 0.02, winYMin, 0); rightWallGroup.add(sill);
[-winW / 2, 0, winW / 2].forEach((mz) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, winH, 0.06), winFrameMat);
  bar.position.set(HALF_W + 0.04, (winYMin + winYMax) / 2, mz); rightWallGroup.add(bar);
});
[winYMin + 0.03, winYMax - 0.03].forEach((my) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, winW), winFrameMat);
  bar.position.set(HALF_W + 0.04, my, 0); rightWallGroup.add(bar);
});
const winGlass = new THREE.Mesh(
  new THREE.PlaneGeometry(winW, winH),
  new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide })
);
winGlass.rotation.y = -Math.PI / 2; winGlass.position.set(HALF_W + 0.05, (winYMin + winYMax) / 2, 0); rightWallGroup.add(winGlass);

const skyBackMat = new THREE.MeshBasicMaterial({ map: daySkyTex, side: THREE.DoubleSide });
const skyBack = new THREE.Mesh(new THREE.PlaneGeometry(winW + 0.8, winH + 0.6), skyBackMat);
skyBack.rotation.y = -Math.PI / 2; skyBack.position.set(HALF_W + 0.42, (winYMin + winYMax) / 2, 0); rightWallGroup.add(skyBack);

const rightBase = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, ROOM_D), trimMat);
rightBase.position.set(HALF_W - 0.02, 0.06, 0); rightWallGroup.add(rightBase);
scene.add(rightWallGroup);

const dividerGroup = new THREE.Group();
let dividerEnabled = true;

function buildGlassPartition(targetGroup, zPos, doorHalfW, showWelcomeMat = false, headerText = '') {
  const frameMat = makeMat('#1f2937', { roughness: 0.32, metalness: 0.6 });
  const kickMat = makeMat('#334155', { roughness: 0.45, metalness: 0.35 });
  const partGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.24,
    roughness: 0.06,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });

  const doorH = 2.38;
  const wingW = HALF_W - doorHalfW;
  const sideCenters = [-(doorHalfW + wingW / 2), doorHalfW + wingW / 2];

  sideCenters.forEach((cx) => {
    // Low base kickplate
    const kick = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.28, 0.08), kickMat);
    kick.position.set(cx, 0.14, zPos);
    kick.receiveShadow = true;
    targetGroup.add(kick);

    // Top beam
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.09, 0.09), frameMat);
    topBar.position.set(cx, ROOM_H - 0.045, zPos);
    targetGroup.add(topBar);

    // Door-height transom bar
    const midBar = new THREE.Mesh(new THREE.BoxGeometry(wingW, 0.06, 0.08), frameMat);
    midBar.position.set(cx, doorH, zPos);
    targetGroup.add(midBar);

    // Glass pane
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wingW - 0.06, ROOM_H - 0.38), partGlassMat);
    pane.position.set(cx, 0.28 + (ROOM_H - 0.38) / 2, zPos);
    targetGroup.add(pane);

    // Vertical mullions every ~1.6 m
    const steps = Math.max(2, Math.round(wingW / 1.6));
    for (let i = 0; i <= steps; i++) {
      const mx = cx - wingW / 2 + (i / steps) * wingW;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, ROOM_H, 0.09), frameMat);
      post.position.set(mx, ROOM_H / 2, zPos);
      post.castShadow = true;
      targetGroup.add(post);
    }
  });

  // Doorway header transom
  const headerH = ROOM_H - doorH;
  const headerGlass = new THREE.Mesh(new THREE.PlaneGeometry(doorHalfW * 2, headerH - 0.06), partGlassMat);
  headerGlass.position.set(0, doorH + headerH / 2, zPos);
  targetGroup.add(headerGlass);
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW * 2 + 0.12, 0.08, 0.11), frameMat);
  doorLintel.position.set(0, doorH, zPos);
  targetGroup.add(doorLintel);

  if (headerText) {
    const signC = makeCanvas(320, 72);
    const sctx = signC.getContext('2d');
    sctx.fillStyle = '#0f172a';
    sctx.fillRect(0, 0, 320, 72);
    sctx.strokeStyle = '#d4af37';
    sctx.lineWidth = 3;
    sctx.strokeRect(4, 4, 312, 64);
    drawCaptionText(sctx, headerText, 160, 38, 280, 28, '#f8fafc');
    const sTex = new THREE.CanvasTexture(signC);
    sTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.05), [
      frameMat, frameMat, frameMat, frameMat,
      new THREE.MeshBasicMaterial({ map: sTex }),
      new THREE.MeshBasicMaterial({ map: sTex }),
    ]);
    signMesh.position.set(0, doorH + 0.22, zPos);
    targetGroup.add(signMesh);
  }

  if (showWelcomeMat) {
    const matMesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.016, 0.78), makeMat('#1e293b', { roughness: 0.96 }));
    matMesh.position.set(0, 0.008, zPos - 0.55);
    matMesh.receiveShadow = true;
    targetGroup.add(matMesh);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.018, 0.62), makeMat('#334155', { roughness: 0.96 }));
    trim.position.set(0, 0.009, zPos - 0.55);
    targetGroup.add(trim);
  }
}

// Front Entry Wall (auto-hides when orbiting from outside, visible inside & in Walk mode)
const frontWallGroup = new THREE.Group();
buildGlassPartition(frontWallGroup, HALF_D + 0.04, 1.0, true, 'ENTRY');
scene.add(frontWallGroup);

// Interior Glass Room Divider (splits Entry/Reception zone from Main Office zone)
const DIVIDER_Z = 0.5;
const DIVIDER_DOOR_HALF_W = 1.0;
buildGlassPartition(dividerGroup, DIVIDER_Z, DIVIDER_DOOR_HALF_W, false, 'OFFICE ZONE');
scene.add(dividerGroup);

const floorGrid = new THREE.GridHelper(12, 24, 0x94a3b8, 0xcbd5e1);
floorGrid.scale.set(1, 1, 9 / 12);
floorGrid.position.y = 0.002;
floorGrid.material.opacity = 0.18;
floorGrid.material.transparent = true;
scene.add(floorGrid);

const selectionHelper = new THREE.BoxHelper(new THREE.Object3D(), 0xfacc15);
selectionHelper.visible = false;
selectionHelper.material.depthTest = false;
selectionHelper.renderOrder = 999;
scene.add(selectionHelper);

// =============================================================================
// Floor, Wall & Day/Night State
// =============================================================================
let currentFloor = 'wood';
let isNight = false;
let activePresetId = null;

function applyFloor(kind) {
  currentFloor = kind === 'tile' ? 'tile' : 'wood';
  floorMat.map = currentFloor === 'tile' ? concreteFloorTex : woodFloorTex;
  floorMat.roughness = currentFloor === 'tile' ? 0.72 : 0.62;
  floorMat.needsUpdate = true;
  $('btn-floor-wood').classList.toggle('active', currentFloor === 'wood');
  $('btn-floor-tile').classList.toggle('active', currentFloor === 'tile');
}

function setBackWallColor(hex) {
  backWallMat.color.set(hex);
  $('wall-color').value = hex;
}

function applyLighting() {
  if (isNight) {
    scene.background.set('#141c2c');
    hemiLight.intensity = 0.35;
    sunLight.intensity = 0.25;
    sunLight.color.set(0x9cb9f5);
    panelGlowMat.emissiveIntensity = 1.85;
    ceilingLights.forEach((l) => { l.intensity = 2.6; });
    skyBackMat.map = nightSkyTex;
    renderer.toneMappingExposure = 1.0;
  } else {
    scene.background.set('#dfe7ef');
    hemiLight.intensity = 0.88;
    sunLight.intensity = 1.65;
    sunLight.color.set(0xfff1d6);
    panelGlowMat.emissiveIntensity = 1.1;
    ceilingLights.forEach((l) => { l.intensity = 1.25; });
    skyBackMat.map = daySkyTex;
    renderer.toneMappingExposure = 1.05;
  }
  skyBackMat.needsUpdate = true;
  $('btn-night').classList.toggle('active', isNight);
  $('btn-night').textContent = isNight ? 'Day' : 'Night';
}

// =============================================================================
// Furniture & Decor Builders (NO 3D products!)
// =============================================================================
function buildCheckoutCounter(g, color) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.94, 0.74), makeMat(color, { roughness: 0.45 }));
  body.position.y = 0.47; g.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.82), makeMat('#f8fafc', { roughness: 0.25 }));
  top.position.y = 0.97; g.add(top);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.08, 0.76), makeMat('#d4af37', { metalness: 0.65, roughness: 0.28 }));
  strip.position.y = 0.82; g.add(strip);
}

function buildWallShelf(g, color) {
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 0.32), makeMat(color, { roughness: 0.5 }));
  plank.position.set(0, 0, 0.16); g.add(plank);
  const bracketMat = makeMat('#1f2937', { metalness: 0.6, roughness: 0.3 });
  [-0.78, 0.78].forEach((x) => {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.26), bracketMat);
    br.position.set(x, -0.09, 0.13); g.add(br);
  });
}

function buildDesk(g, color) {
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.8), makeMat(color, { roughness: 0.48 }));
  top.position.y = 0.75; g.add(top);
  const legMat = makeMat('#1f2937', { metalness: 0.55, roughness: 0.35 });
  [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 0.05), legMat);
    leg.position.set(x, 0.36, z); g.add(leg);
  });
  const backMod = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.34, 0.03), makeMat(shadeHex(color, 0.88), { roughness: 0.55 }));
  backMod.position.set(0, 0.54, -0.32); g.add(backMod);
}

function buildMonitor(g, color) {
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.18), makeMat(color, { roughness: 0.35, metalness: 0.4 }));
  base.position.y = 0.009; g.add(base);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.2, 0.035), makeMat(color, { roughness: 0.35, metalness: 0.4 }));
  stand.position.set(0, 0.11, -0.03); g.add(stand);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.03), makeMat('#111827', { roughness: 0.3 }));
  panel.position.set(0, 0.32, 0); g.add(panel);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.34), makeMat('#ffffff', { map: makeMonitorScreenTexture(), emissive: 0x0f172a, emissiveIntensity: 0.3 }));
  screen.position.set(0, 0.32, 0.017); g.add(screen);
}

function buildLaptop(g, color) {
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.018, 0.24), makeMat(color, { metalness: 0.55, roughness: 0.3 }));
  base.position.y = 0.009; g.add(base);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.23, 0.014), makeMat(color, { metalness: 0.55, roughness: 0.3 }));
  lid.position.set(0, 0.12, -0.12); lid.rotation.x = -0.22; g.add(lid);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.19), makeMat('#0f172a', { emissive: 0x38bdf8, emissiveIntensity: 0.3 }));
  scr.position.set(0, 0.12, -0.111); scr.rotation.x = -0.22; g.add(scr);
}

function buildOfficeChair(g, color) {
  const metalMat = makeMat('#1f2937', { metalness: 0.65, roughness: 0.3 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.028, 0.036), metalMat);
    arm.position.set(Math.cos(a) * 0.15, 0.04, Math.sin(a) * 0.15); arm.rotation.y = -a; g.add(arm);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), metalMat);
    wheel.position.set(Math.cos(a) * 0.28, 0.024, Math.sin(a) * 0.28); g.add(wheel);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.42, 12), metalMat);
  stem.position.y = 0.25; g.add(stem);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.48), makeMat(color, { roughness: 0.78 }));
  seat.position.y = 0.48; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.07), makeMat(color, { roughness: 0.78 }));
  back.position.set(0, 0.8, -0.22); back.rotation.x = -0.08; g.add(back);
  [-0.25, 0.25].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.045), metalMat);
    arm.position.set(x, 0.6, 0); g.add(arm);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.28), metalMat);
    pad.position.set(x, 0.71, 0); g.add(pad);
  });
}

function buildBookshelf(g, color) {
  const frameMat = makeMat(color, { roughness: 0.55 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.04), makeMat(shadeHex(color, 0.82), { roughness: 0.6 }));
  back.position.set(0, 0.95, -0.18); g.add(back);
  [-0.53, 0.53].forEach((x) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.9, 0.36), frameMat);
    side.position.set(x, 0.95, 0); g.add(side);
  });
  const rng = mulberry32(77);
  const bookCols = ['#0f766e', '#dc2626', '#2563eb', '#d97706', '#7c3aed', '#059669', '#334155', '#e11d48'];
  for (let s = 0; s < 5; s++) {
    const y = 0.04 + s * 0.44;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.04, 0.36), frameMat);
    shelf.position.set(0, y, 0); g.add(shelf);
    if (s < 4) {
      let bx = -0.44;
      while (bx < 0.42) {
        const bw = 0.045 + rng() * 0.035;
        const bh = 0.22 + rng() * 0.1;
        const bc = bookCols[Math.floor(rng() * bookCols.length)];
        const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.22), makeMat(bc, { roughness: 0.68 }));
        book.position.set(bx + bw / 2, y + 0.02 + bh / 2, 0.02); g.add(book);
        bx += bw + 0.012 + (rng() > 0.85 ? 0.06 : 0);
      }
    }
  }
}

function buildSofa(g, color) {
  const mat = makeMat(color, { roughness: 0.88 });
  const darkMat = makeMat(shadeHex(color, 0.84), { roughness: 0.88 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.34, 0.86), darkMat);
  base.position.y = 0.22; g.add(base);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.52, 0.2), mat);
  back.position.set(0, 0.62, -0.33); g.add(back);
  [-0.9, 0.9].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.86), darkMat);
    arm.position.set(x, 0.42, 0); g.add(arm);
  });
  [-0.4, 0.4].forEach((x) => {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.62), mat);
    cushion.position.set(x, 0.44, 0.08); g.add(cushion);
  });
  const legMat = makeMat('#3f2e21', { roughness: 0.5 });
  [[-0.88, -0.34], [0.88, -0.34], [-0.88, 0.34], [0.88, 0.34]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.08, 10), legMat);
    leg.position.set(x, 0.04, z); g.add(leg);
  });
}

function buildCoffeeTable(g, color) {
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.64), makeMat(color, { roughness: 0.38 }));
  top.position.y = 0.44; g.add(top);
  const legMat = makeMat('#1f2937', { metalness: 0.55, roughness: 0.35 });
  [[-0.48, -0.24], [0.48, -0.24], [-0.48, 0.24], [0.48, 0.24]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.42, 10), legMat);
    leg.position.set(x, 0.21, z); g.add(leg);
  });
}

function buildPlant(g, color) {
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 18), makeMat(color, { roughness: 0.65 }));
  pot.position.y = 0.18; g.add(pot);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), makeMat('#4b3621'));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.355; g.add(soil);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.65, 10), makeMat('#6b4423'));
  stem.position.y = 0.62; g.add(stem);
  const leafMat1 = makeMat('#15803d', { roughness: 0.72 });
  const leafMat2 = makeMat('#22c55e', { roughness: 0.7 });
  [[0, 1.05, 0, 0.26], [0.16, 0.92, 0.08, 0.2], [-0.15, 0.9, -0.06, 0.21], [0.04, 0.85, -0.15, 0.18], [-0.05, 1.18, 0.06, 0.18]].forEach(([x, y, z, r], i) => {
    const f = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), i % 2 === 0 ? leafMat1 : leafMat2);
    f.position.set(x, y, z); g.add(f);
  });
}

function buildFloorLamp(g, color) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.04, 20), makeMat('#1f2937', { metalness: 0.7, roughness: 0.3 }));
  base.position.y = 0.02; g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.48, 12), makeMat('#d4af37', { metalness: 0.75, roughness: 0.25 }));
  pole.position.y = 0.76; g.add(pole);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.3, 20, 1, true), makeMat(color, { roughness: 0.8, emissive: 0xfff3d1, emissiveIntensity: 0.45, side: THREE.DoubleSide }));
  shade.position.y = 1.56; g.add(shade);
  const light = new THREE.PointLight(0xffe8b5, 1.1, 6, 1.7);
  light.position.set(0, 1.48, 0); g.add(light);
}

function buildRoundRug(g, color) {
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.02, 36), makeMat(color, { roughness: 0.96 }));
  rug.position.y = 0.01; g.add(rug);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.024, 32), makeMat(shadeHex(color, 1.16), { roughness: 0.96 }));
  inner.position.y = 0.012; g.add(inner);
}

function buildWallArt(g, color) {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.04, 0.045), makeMat('#1f2937', { roughness: 0.4 }));
  frame.position.set(0, 0, 0.022); g.add(frame);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.94), makeMat('#ffffff', { map: makeWallArtTexture(color), roughness: 0.7 }));
  art.position.set(0, 0, 0.048); g.add(art);
}

function buildWhiteboard(g, color) {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.68, 1.08, 0.04), makeMat(color, { metalness: 0.5, roughness: 0.35 }));
  frame.position.set(0, 0, 0.02); g.add(frame);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.98), makeMat('#ffffff', { map: makeWhiteboardTexture(), roughness: 0.2 }));
  board.position.set(0, 0, 0.043); g.add(board);
}

function buildFilingCabinet(g, color) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.56), makeMat(color, { roughness: 0.42, metalness: 0.35 }));
  body.position.y = 0.625; g.add(body);
  const handleMat = makeMat('#e2e8f0', { metalness: 0.8, roughness: 0.2 });
  for (let i = 0; i < 4; i++) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.008, 0.01), makeMat('#0f172a'));
    seam.position.set(0, 0.22 + i * 0.28, 0.282); g.add(seam);
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), handleMat);
    h.position.set(0, 0.2 + i * 0.28, 0.295); g.add(h);
  }
}

function buildWaterCooler(g, color) {
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.96, 0.36), makeMat(color, { roughness: 0.3 }));
  body.position.y = 0.48; g.add(body);
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 20), makeMat('#38bdf8', { transparent: true, opacity: 0.65, roughness: 0.08 }));
  bottle.position.y = 1.18; g.add(bottle);
  const tapR = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.04), makeMat('#ef4444'));
  tapR.position.set(-0.06, 0.72, 0.19); g.add(tapR);
  const tapB = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.04), makeMat('#3b82f6'));
  tapB.position.set(0.06, 0.72, 0.19); g.add(tapB);
}

// =============================================================================
// Item Catalog (Photo Stands + Office Furniture + Branding — ZERO Products)
// =============================================================================
const CATALOG = [
  // --- Photo Display Stands (User uploads place photo here!) ---
  { id: 'easelStand', cat: 'Photo Display Stands', name: 'Easel Photo Stand', kind: 'floor', color: '#0f766e', defaultText: 'Place Photo', hasImage: true, hasText: true, hasFormat: true },
  { id: 'pedestalStand', cat: 'Photo Display Stands', name: 'Pedestal Photo Stand', kind: 'floor', color: '#0f766e', defaultText: 'Place Photo', hasImage: true, hasText: true, hasFormat: true },
  { id: 'kioskStand', cat: 'Photo Display Stands', name: 'Totem Kiosk Stand', kind: 'floor', color: '#0f766e', defaultText: 'Place Photo', hasImage: true, hasText: true, hasFormat: true },
  { id: 'tableStand', cat: 'Photo Display Stands', name: 'Desk Acrylic Stand', kind: 'surface', color: '#0f766e', defaultText: 'Place Photo', hasImage: true, hasText: true, hasFormat: true },
  { id: 'frame', cat: 'Photo Display Stands', name: 'Wall Photo Frame', kind: 'wall', color: '#1f2937', defaultText: 'Place Photo', wallY: 1.72, hasImage: true, hasText: true, hasFormat: true },

  // --- Branding & Media ---
  { id: 'logo', cat: 'Branding & Media', name: 'Logo Sign', kind: 'wall', color: '#d4af37', defaultText: 'UDYOGPUR OFFICE', wallY: 2.35, hasText: true, hasImage: true },
  { id: 'tv', cat: 'Branding & Media', name: 'Wall TV (10s)', kind: 'wall', color: '#111827', wallY: 1.85, hasVideo: true },
  { id: 'neon', cat: 'Branding & Media', name: 'Neon Sign', kind: 'wall', color: '#ff4d94', defaultText: 'OPEN', wallY: 2.25, hasText: true },

  // --- Office Furniture & Decor ---
  { id: 'desk', cat: 'Office Furniture', name: 'Desk', kind: 'floor', color: '#c8a27a', surfaceTop: 0.78, footprint: [1.6, 0.8], build: buildDesk },
  { id: 'officeChair', cat: 'Office Furniture', name: 'Office Chair', kind: 'floor', color: '#0f766e', build: buildOfficeChair },
  { id: 'monitor', cat: 'Office Furniture', name: 'PC Monitor', kind: 'surface', color: '#334155', build: buildMonitor },
  { id: 'laptop', cat: 'Office Furniture', name: 'Laptop', kind: 'surface', color: '#94a3b8', build: buildLaptop },
  { id: 'checkoutCounter', cat: 'Office Furniture', name: 'Reception Counter', kind: 'floor', color: '#1e293b', surfaceTop: 1.0, footprint: [2.08, 0.82], build: buildCheckoutCounter },
  { id: 'bookshelf', cat: 'Office Furniture', name: 'Bookshelf', kind: 'floor', color: '#a47e56', build: buildBookshelf },
  { id: 'sofa', cat: 'Office Furniture', name: 'Sofa', kind: 'floor', color: '#3b526b', build: buildSofa },
  { id: 'coffeeTable', cat: 'Office Furniture', name: 'Coffee Table', kind: 'floor', color: '#b58d63', surfaceTop: 0.47, footprint: [1.15, 0.64], build: buildCoffeeTable },
  { id: 'filingCabinet', cat: 'Office Furniture', name: 'Filing Cabinet', kind: 'floor', color: '#475569', build: buildFilingCabinet },
  { id: 'waterCooler', cat: 'Office Furniture', name: 'Water Cooler', kind: 'floor', color: '#f1f5f9', build: buildWaterCooler },
  { id: 'wallShelf', cat: 'Office Furniture', name: 'Wall Shelf', kind: 'wall', color: '#b58d63', wallY: 1.65, build: buildWallShelf },
  { id: 'whiteboard', cat: 'Office Furniture', name: 'Whiteboard', kind: 'wall', color: '#94a3b8', wallY: 1.7, build: buildWhiteboard },
  { id: 'wallArt', cat: 'Office Furniture', name: 'Wall Art', kind: 'wall', color: '#0f766e', wallY: 1.75, build: buildWallArt },
  { id: 'plant', cat: 'Office Furniture', name: 'Plant', kind: 'floor', color: '#d6a27e', build: buildPlant },
  { id: 'floorLamp', cat: 'Office Furniture', name: 'Floor Lamp', kind: 'floor', color: '#fef3c7', build: buildFloorLamp },
  { id: 'roundRug', cat: 'Office Furniture', name: 'Round Rug', kind: 'floor', color: '#64748b', noCollide: true, build: buildRoundRug },
];

const CATALOG_MAP = new Map(CATALOG.map((c) => [c.id, c]));

// =============================================================================
// Item Instances, Photo Stands, TV Loop & Management
// =============================================================================
let nextId = 1;
const items = [];
let selectedItem = null;

function disposeTexture(tex) {
  if (tex && tex.dispose) tex.dispose();
}

function disposeObject(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m.map && m.map !== woodFloorTex && m.map !== concreteFloorTex) m.map.dispose();
        m.dispose();
      });
    }
  });
}

function isPhotoStandType(type) {
  return type === 'easelStand' || type === 'pedestalStand' || type === 'kioskStand' || type === 'tableStand' || type === 'frame';
}

function updateItemVisual(item) {
  const def = CATALOG_MAP.get(item.type);
  if (!def) return;

  if (item.type === 'logo') {
    drawLogoCanvas(item.canvas.getContext('2d'), item.canvas.width, item.canvas.height, item.text, item.loadedImg);
    item.canvasTex.needsUpdate = true;
    return;
  }
  if (item.type === 'neon') {
    drawNeonCanvas(item.canvas.getContext('2d'), item.canvas.width, item.canvas.height, item.text, item.color);
    item.canvasTex.needsUpdate = true;
    if (item.neonLight) item.neonLight.color.set(item.color);
    return;
  }
  if (isPhotoStandType(item.type)) {
    drawFormattedPhotoCanvas(item.canvas.getContext('2d'), item.canvas.width, item.canvas.height, item.loadedImg, item.format, item.text, item.color);
    item.canvasTex.needsUpdate = true;
    if (item.accentMat) item.accentMat.color.set(item.color);
    return;
  }
  if (item.type === 'tv') {
    if (item.tvFrameMat) item.tvFrameMat.color.set(item.color);
    return;
  }

  // Standard furniture item rebuild
  const group = item.group;
  while (group.children.length > 0) {
    const ch = group.children.pop();
    disposeObject(ch);
  }
  def.build(group, item.color, item.text || def.name);
  setMeshShadows(group, true, true);
}

function createItem(type, opts = {}) {
  const def = CATALOG_MAP.get(type);
  if (!def) return null;

  const group = new THREE.Group();
  const item = {
    id: nextId++,
    type,
    def,
    group,
    color: opts.color || def.color,
    text: opts.text !== undefined ? opts.text : (def.defaultText !== undefined ? def.defaultText : def.name),
    format: opts.format || 'fit',
    imageDataUrl: opts.imageDataUrl || null,
    loadedImg: null,
    wallSide: opts.wallSide || 'back',
    video: null,
    videoUrl: null,
    videoTex: null,
    videoDuration: 0,
    soundOn: false,
    canvas: null,
    canvasTex: null,
    neonLight: null,
    tvScreenMat: null,
    tvFrameMat: null,
    accentMat: null,
  };
  group.userData.item = item;

  if (type === 'easelStand') {
    const woodMat = makeMat('#8d6e4c', { roughness: 0.65 });
    const accentMat = makeMat(item.color, { roughness: 0.4 });
    item.accentMat = accentMat;
    // Tripod legs
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.72, 0.045), woodMat);
    l1.position.set(-0.28, 0.84, 0.06); l1.rotation.z = -0.14; l1.rotation.x = -0.12; group.add(l1);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.72, 0.045), woodMat);
    l2.position.set(0.28, 0.84, 0.06); l2.rotation.z = 0.14; l2.rotation.x = -0.12; group.add(l2);
    const l3 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.68, 0.045), woodMat);
    l3.position.set(0, 0.82, -0.34); l3.rotation.x = 0.28; group.add(l3);
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.045, 0.12), accentMat);
    ledge.position.set(0, 0.78, 0.12); group.add(ledge);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.08, 0.045), accentMat);
    frame.position.set(0, 1.32, 0.05); frame.rotation.x = -0.12; group.add(frame);
    const c = makeCanvas(512, 640);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.98), makeMat('#ffffff', { map: tex, roughness: 0.45 }));
    face.position.set(0, 1.32, 0.078); face.rotation.x = -0.12; group.add(face);
    item.canvas = c; item.canvasTex = tex;
    drawFormattedPhotoCanvas(c.getContext('2d'), c.width, c.height, null, item.format, item.text, item.color);
    setMeshShadows(group, true, true);
  } else if (type === 'pedestalStand') {
    const accentMat = makeMat(item.color, { roughness: 0.38 });
    item.accentMat = accentMat;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.56), makeMat('#1e293b', { roughness: 0.4 }));
    base.position.y = 0.03; group.add(base);
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.9, 0.46), makeMat('#f8fafc', { roughness: 0.35 }));
    col.position.y = 0.51; group.add(col);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.52), accentMat);
    trim.position.y = 0.985; group.add(trim);
    const holder = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.045), accentMat);
    holder.position.set(0, 1.4, 0.02); holder.rotation.x = -0.1; group.add(holder);

    const c = makeCanvas(512, 640);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.74), makeMat('#ffffff', { map: tex, roughness: 0.4 }));
    face.position.set(0, 1.4, 0.048); face.rotation.x = -0.1; group.add(face);
    item.canvas = c; item.canvasTex = tex;
    drawFormattedPhotoCanvas(c.getContext('2d'), c.width, c.height, null, item.format, item.text, item.color);
    setMeshShadows(group, true, true);
  } else if (type === 'kioskStand') {
    const accentMat = makeMat(item.color, { roughness: 0.32, metalness: 0.25 });
    item.accentMat = accentMat;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.48), makeMat('#0f172a', { roughness: 0.35, metalness: 0.5 }));
    foot.position.y = 0.025; group.add(foot);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.85, 0.14), makeMat('#111827', { roughness: 0.3 }));
    body.position.y = 0.975; group.add(body);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.16), accentMat);
    strip.position.y = 1.9; group.add(strip);

    const c = makeCanvas(480, 800);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.98), new THREE.MeshBasicMaterial({ map: tex }));
    scr.position.set(0, 1.18, 0.075); group.add(scr);
    item.canvas = c; item.canvasTex = tex;
    drawFormattedPhotoCanvas(c.getContext('2d'), c.width, c.height, null, item.format, item.text, item.color);
    setMeshShadows(group, true, true);
  } else if (type === 'tableStand') {
    const accentMat = makeMat(item.color, { roughness: 0.3 });
    item.accentMat = accentMat;
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.024, 0.16), accentMat);
    base.position.y = 0.012; group.add(base);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.024), accentMat);
    frame.position.set(0, 0.27, 0); frame.rotation.x = -0.14; group.add(frame);

    const c = makeCanvas(400, 480);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.37, 0.45), makeMat('#ffffff', { map: tex, roughness: 0.35 }));
    face.position.set(0, 0.27, 0.015); face.rotation.x = -0.14; group.add(face);
    item.canvas = c; item.canvasTex = tex;
    drawFormattedPhotoCanvas(c.getContext('2d'), c.width, c.height, null, item.format, item.text, item.color);
    setMeshShadows(group, true, true);
  } else if (type === 'frame') {
    const accentMat = makeMat(item.color, { roughness: 0.4 });
    item.accentMat = accentMat;
    const border = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.2, 0.045), accentMat);
    border.position.set(0, 0, 0.022); group.add(border);
    const c = makeCanvas(512, 640);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 1.08), makeMat('#ffffff', { map: tex, roughness: 0.5 }));
    pic.position.set(0, 0, 0.048); group.add(pic);
    item.canvas = c; item.canvasTex = tex;
    drawFormattedPhotoCanvas(c.getContext('2d'), c.width, c.height, null, item.format, item.text, item.color);
    setMeshShadows(group, true, true);
  } else if (type === 'logo') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.88, 0.08), makeMat('#111827', { roughness: 0.35 }));
    board.position.set(0, 0, 0.04); group.add(board);
    const goldMat = makeMat('#d4af37', { metalness: 0.85, roughness: 0.22 });
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.045, 0.1), goldMat); trimTop.position.set(0, 0.44, 0.05); group.add(trimTop);
    const trimBot = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.045, 0.1), goldMat); trimBot.position.set(0, -0.44, 0.05); group.add(trimBot);
    const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.1), goldMat); trimL.position.set(-1.42, 0, 0.05); group.add(trimL);
    const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.1), goldMat); trimR.position.set(1.42, 0, 0.05); group.add(trimR);
    const c = makeCanvas(768, 224);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.68, 0.78), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.set(0, 0, 0.085); group.add(face);
    item.canvas = c; item.canvasTex = tex;
    drawLogoCanvas(c.getContext('2d'), c.width, c.height, item.text, null);
    setMeshShadows(group, true, true);
  } else if (type === 'tv') {
    const tvFrameMat = makeMat(item.color, { roughness: 0.28, metalness: 0.45 });
    item.tvFrameMat = tvFrameMat;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.24, 1.3, 0.08), tvFrameMat);
    frame.position.set(0, 0, 0.04); group.add(frame);
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.05), makeMat('#334155', { metalness: 0.6 }));
    mount.position.set(0, 0, -0.01); group.add(mount);
    const c = makeCanvas(640, 360);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 1.16), screenMat);
    screen.position.set(0, 0, 0.085); group.add(screen);
    item.canvas = c; item.canvasTex = tex; item.tvScreenMat = screenMat;
    drawTvIdleFrame(item, 0);
    setMeshShadows(group, true, false);
  } else if (type === 'neon') {
    const c = makeCanvas(640, 192);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.52),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    plane.position.set(0, 0, 0.08); group.add(plane);
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.04), makeMat('#111827', { roughness: 0.5 }));
    backBar.position.set(0, 0, 0.02); group.add(backBar);
    const nLight = new THREE.PointLight(item.color, 1.2, 4.5, 1.8);
    nLight.position.set(0, 0, 0.38); group.add(nLight);
    item.canvas = c; item.canvasTex = tex; item.neonLight = nLight;
    drawNeonCanvas(c.getContext('2d'), c.width, c.height, item.text, item.color);
  } else {
    updateItemVisual(item);
  }

  const px = opts.x !== undefined ? opts.x : 0;
  const pz = opts.z !== undefined ? opts.z : 0;
  const py = opts.y !== undefined ? opts.y : (def.kind === 'wall' ? (def.wallY || 1.7) : 0);
  group.position.set(px, py, pz);

  if (def.kind === 'wall') {
    snapToWall(item, opts.wallSide || 'back', px, py, pz);
  } else {
    group.rotation.y = opts.rotY || 0;
    if (def.kind === 'surface' && opts.y === undefined) {
      const sup = findSupportUnder(px, pz, item);
      group.position.y = sup ? sup.y : 0;
    }
  }

  if (item.imageDataUrl) {
    loadImage(item.imageDataUrl).then((img) => {
      item.loadedImg = img;
      updateItemVisual(item);
    }).catch(() => {});
  }

  scene.add(group);
  items.push(item);
  return item;
}

function drawTvIdleFrame(item, elapsedSec) {
  const c = item.canvas;
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0f172a'); grad.addColorStop(0.55, '#134e4a'); grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(w / 2, h / 2 - 10, 95 + Math.sin(elapsedSec * 2) * 8, 0, Math.PI * 2); ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath(); ctx.arc(w / 2, h / 2 - 58, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(w / 2 - 9, h / 2 - 71); ctx.lineTo(w / 2 - 9, h / 2 - 45); ctx.lineTo(w / 2 + 15, h / 2 - 58); ctx.closePath(); ctx.fill();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff'; ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('OFFICE SHOWCASE VIDEO', w / 2, h / 2 + 12);
  ctx.fillStyle = '#5eead4'; ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('plays here, 10 s loop', w / 2, h / 2 + 50);

  const t = elapsedSec % 10;
  const barX = 90, barY = h - 54, barW = w - 180, barH = 10;
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, barX, barY, barW, barH, 5); ctx.fill();
  ctx.fillStyle = '#2dd4bf'; roundRect(ctx, barX, barY, Math.max(8, barW * (t / 10)), barH, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${t.toFixed(1)} s / 10.0 s`, w / 2, barY + 24);
  item.canvasTex.needsUpdate = true;
}

function attachVideoToTv(item, file) {
  clearTvVideo(item, true);
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url; video.muted = true; video.playsInline = true; video.loop = false;
  video.crossOrigin = 'anonymous'; video.preload = 'auto';
  item.video = video; item.videoUrl = url; item.soundOn = false;

  const vTex = new THREE.VideoTexture(video);
  vTex.colorSpace = THREE.SRGBColorSpace; vTex.toneMapped = false;
  vTex.minFilter = THREE.LinearFilter; vTex.magFilter = THREE.LinearFilter;
  item.videoTex = vTex;
  if (item.tvScreenMat) { item.tvScreenMat.map = vTex; item.tvScreenMat.needsUpdate = true; }

  video.addEventListener('loadedmetadata', () => {
    const dur = Math.round(video.duration || 0);
    item.videoDuration = video.duration || 0;
    showToast(video.duration > 10 ? `Video is ${dur} s - the first 10 s will loop` : `Video loaded (${dur} s) - looping`, 4000);
    video.play().catch(() => {});
    if (selectedItem === item) updateInspector();
  });
  video.play().catch(() => {});
  updateInspector();
}

function clearTvVideo(item, silent = false) {
  if (item.video) { item.video.pause(); item.video.src = ''; item.video.load(); item.video = null; }
  if (item.videoUrl) { URL.revokeObjectURL(item.videoUrl); item.videoUrl = null; }
  if (item.videoTex) { item.videoTex.dispose(); item.videoTex = null; }
  item.videoDuration = 0; item.soundOn = false;
  if (item.tvScreenMat && item.canvasTex) { item.tvScreenMat.map = item.canvasTex; item.tvScreenMat.needsUpdate = true; }
  if (!silent && selectedItem === item) updateInspector();
}

function deleteItem(item) {
  if (!item) return;
  if (item.type === 'tv') clearTvVideo(item, true);
  scene.remove(item.group);
  disposeObject(item.group);
  if (item.canvasTex) disposeTexture(item.canvasTex);
  const idx = items.indexOf(item);
  if (idx >= 0) items.splice(idx, 1);
  if (selectedItem === item) selectItem(null);
}

function duplicateItem(item) {
  if (!item) return;
  const def = item.def;
  let nx = item.group.position.x + 0.5, nz = item.group.position.z + 0.5;
  if (def.kind === 'wall') {
    if (item.wallSide === 'back') { nx = clamp(item.group.position.x + 1.0, -HALF_W + 1.2, HALF_W - 1.2); nz = -HALF_D; }
    else if (item.wallSide === 'left') { nx = -HALF_W; nz = clamp(item.group.position.z + 1.0, -HALF_D + 1.2, HALF_D - 1.2); }
    else { nx = HALF_W; nz = clamp(item.group.position.z + 1.0, -HALF_D + 1.2, HALF_D - 1.2); }
  } else {
    nx = clamp(nx, -HALF_W + 0.5, HALF_W - 0.5);
    nz = clamp(nz, -HALF_D + 0.5, HALF_D - 0.5);
  }
  const copy = createItem(item.type, {
    color: item.color, text: item.text, format: item.format, imageDataUrl: item.imageDataUrl,
    x: nx, y: item.group.position.y, z: nz, rotY: item.group.rotation.y, wallSide: item.wallSide,
  });
  selectItem(copy);
  showToast(`Duplicated ${def.name}`);
}

function clearAllItems() {
  while (items.length > 0) deleteItem(items[items.length - 1]);
  selectItem(null);
}

function snapToWall(item, side, x, y, z) {
  const clampedY = clamp(y, 0.7, ROOM_H - 0.45);
  item.wallSide = side;
  if (side === 'back') {
    item.group.position.set(clamp(snap(x, GRID_STEP), -HALF_W + 0.9, HALF_W - 0.9), clampedY, -HALF_D + 0.01);
    item.group.rotation.set(0, 0, 0);
  } else if (side === 'left') {
    item.group.position.set(-HALF_W + 0.01, clampedY, clamp(snap(z, GRID_STEP), -HALF_D + 0.9, HALF_D - 0.9));
    item.group.rotation.set(0, Math.PI / 2, 0);
  } else {
    item.group.position.set(HALF_W - 0.01, clampedY, clamp(snap(z, GRID_STEP), -HALF_D + 0.9, HALF_D - 0.9));
    item.group.rotation.set(0, -Math.PI / 2, 0);
  }
}

function getSurfaceFootprintWorld(supItem) {
  const [fw, fd] = supItem.def.footprint || [0.6, 0.6];
  const rot = supItem.group.rotation.y;
  const hw = (fw * Math.abs(Math.cos(rot)) + fd * Math.abs(Math.sin(rot))) / 2;
  const hd = (fw * Math.abs(Math.sin(rot)) + fd * Math.abs(Math.cos(rot))) / 2;
  return {
    minX: supItem.group.position.x - hw, maxX: supItem.group.position.x + hw,
    minZ: supItem.group.position.z - hd, maxZ: supItem.group.position.z + hd,
    y: supItem.group.position.y + supItem.def.surfaceTop,
  };
}

function findSupportUnder(x, z, excludeItem) {
  let best = null;
  for (const candidate of items) {
    if (candidate === excludeItem || !candidate.def.surfaceTop) continue;
    const fp = getSurfaceFootprintWorld(candidate);
    if (x >= fp.minX - 0.04 && x <= fp.maxX + 0.04 && z >= fp.minZ - 0.04 && z <= fp.maxZ + 0.04) {
      if (!best || fp.y > best.y) best = { item: candidate, y: fp.y };
    }
  }
  return best;
}

function findItemsRestingOn(supItem) {
  if (!supItem.def.surfaceTop) return [];
  const fp = getSurfaceFootprintWorld(supItem);
  return items.filter((it) => {
    if (it === supItem || it.def.kind !== 'surface') return false;
    const pos = it.group.position;
    return Math.abs(pos.y - fp.y) < 0.08 && pos.x >= fp.minX - 0.08 && pos.x <= fp.maxX + 0.08 && pos.z >= fp.minZ - 0.08 && pos.z <= fp.maxZ + 0.08;
  });
}

function selectItem(item) {
  selectedItem = item;
  if (item) { selectionHelper.setFromObject(item.group); selectionHelper.visible = true; }
  else selectionHelper.visible = false;
  updateInspector();
}

function updateInspector() {
  const panel = $('inspector');
  if (!selectedItem) { panel.classList.remove('visible'); return; }
  const def = selectedItem.def;
  panel.classList.add('visible');
  $('insp-title').textContent = selectedItem.text || def.name;
  $('insp-type').textContent = def.kind === 'wall' ? 'Wall' : (def.kind === 'surface' ? 'Desk' : 'Floor');
  $('insp-color').value = selectedItem.color;

  const showText = Boolean(def.hasText);
  $('insp-text-field').classList.toggle('hidden', !showText);
  if (showText) $('insp-text').value = selectedItem.text || '';

  const showFmt = Boolean(def.hasFormat);
  $('insp-format-field').classList.toggle('hidden', !showFmt);
  if (showFmt) $('insp-format').value = selectedItem.format || 'fit';

  const showImg = Boolean(def.hasImage);
  $('insp-image-field').classList.toggle('hidden', !showImg);
  $('insp-image-clear').classList.toggle('hidden', !selectedItem.imageDataUrl);

  const showVid = Boolean(def.hasVideo);
  $('insp-video-field').classList.toggle('hidden', !showVid);
  if (showVid) {
    const hasVid = Boolean(selectedItem.video);
    $('insp-sound').textContent = selectedItem.soundOn ? 'Sound: On' : 'Sound: Off';
    $('insp-sound').classList.toggle('active', selectedItem.soundOn);
    $('insp-video-clear').classList.toggle('hidden', !hasVid);
    $('insp-video-info').textContent = hasVid
      ? (selectedItem.videoDuration > 10 ? `Video is ${Math.round(selectedItem.videoDuration)} s — first 10 s looping.` : `Playing ${Math.round(selectedItem.videoDuration)} s video loop.`)
      : 'No video loaded. Idle loop shown.';
  }
}

// =============================================================================
// Preset Loader (28 Office Categories × 5 Presets = 140!)
// =============================================================================
function loadOfficePreset(presetId) {
  const preset = PRESET_MAP.get(presetId);
  if (!preset) return;
  activePresetId = preset.id;
  clearAllItems();
  applyFloor(preset.floor);
  setBackWallColor(preset.wall);
  isNight = Boolean(preset.night);
  applyLighting();

  preset.items.forEach((rec) => createItem(rec.type, rec));
  renderSidebar($('search-input').value);
  showToast(`Loaded: ${preset.fullName}`);
}

// =============================================================================
// Save / Load / Export PNG
// =============================================================================
function saveLayout() {
  const data = {
    version: 3,
    floor: currentFloor,
    wallColor: $('wall-color').value,
    isNight,
    dividerEnabled,
    activePresetId,
    items: items.map((it) => ({
      type: it.type,
      color: it.color,
      text: it.text,
      format: it.format,
      imageDataUrl: it.imageDataUrl || null,
      wallSide: it.wallSide,
      x: it.group.position.x,
      y: it.group.position.y,
      z: it.group.position.z,
      rotY: it.group.rotation.y,
    })),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    const hasTvVideo = items.some((it) => it.type === 'tv' && it.video);
    showToast(hasTvVideo ? 'Saved. Videos are not saved — re-upload after reload.' : 'Office layout saved.');
  } catch {
    showToast('Save failed: storage quota exceeded.');
  }
}

function loadLayout() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) { showToast('No saved layout found.'); return; }
  try {
    const data = JSON.parse(raw);
    clearAllItems();
    applyFloor(data.floor || 'wood');
    if (data.wallColor) setBackWallColor(data.wallColor);
    isNight = Boolean(data.isNight);
    dividerEnabled = data.dividerEnabled !== undefined ? Boolean(data.dividerEnabled) : true;
    $('btn-divider').classList.toggle('active', dividerEnabled);
    dividerGroup.visible = dividerEnabled;
    activePresetId = data.activePresetId || null;
    applyLighting();
    let hasTv = false;
    (data.items || []).forEach((rec) => {
      if (rec.type === 'tv') hasTv = true;
      createItem(rec.type, rec);
    });
    renderSidebar($('search-input').value);
    showToast(hasTv ? 'Layout loaded. Please re-upload any TV videos.' : 'Layout loaded.');
  } catch {
    showToast('Could not load saved layout.');
  }
}

function exportPhoto() {
  const prevVis = selectionHelper.visible;
  selectionHelper.visible = false;
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  selectionHelper.visible = prevVis;
  const a = document.createElement('a');
  a.href = url;
  a.download = `udyogpur-office-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast('PNG screenshot downloaded');
}

// =============================================================================
// Camera Presets & First-Person Walk Mode
// =============================================================================
let walkMode = false;
const walkKeys = new Set();
let walkYaw = 0, walkPitch = 0, walkDragging = false, walkLastX = 0, walkLastY = 0;
const savedOrbitPos = new THREE.Vector3(), savedOrbitTarget = new THREE.Vector3();

function setCameraPreset(preset) {
  if (walkMode) toggleWalkMode(false);
  camera.fov = 48; camera.updateProjectionMatrix();
  if (preset === 'default') { camera.position.set(8.2, 6.2, 10.6); controls.target.set(0, 1.15, -0.2); }
  else if (preset === 'top') { camera.position.set(0, 15.5, 0.25); controls.target.set(0, 0, 0); }
  else if (preset === 'inside') { camera.position.set(0.4, 1.72, 3.85); controls.target.set(0, 1.55, -3.5); }
  controls.update();
}

function toggleWalkMode(force) {
  const target = force !== undefined ? force : !walkMode;
  if (target === walkMode) return;
  walkMode = target;
  document.body.classList.toggle('walking', walkMode);
  if (walkMode) {
    savedOrbitPos.copy(camera.position); savedOrbitTarget.copy(controls.target);
    selectItem(null); controls.enabled = false;
    camera.fov = 72; camera.updateProjectionMatrix();
    camera.position.set(0, 1.62, 3.85); walkYaw = 0; walkPitch = 0;
    camera.rotation.order = 'YXZ'; camera.rotation.set(walkPitch, walkYaw, 0);
    canvas.focus();
  } else {
    walkKeys.clear(); walkDragging = false;
    camera.fov = 48; camera.updateProjectionMatrix();
    camera.position.copy(savedOrbitPos); controls.target.copy(savedOrbitTarget);
    controls.enabled = true; controls.update();
  }
}

function getFloorColliders() {
  const boxes = [];
  for (const it of items) {
    if (it.def.kind !== 'floor' || it.def.noCollide) continue;
    const b = new THREE.Box3().setFromObject(it.group);
    boxes.push({ minX: b.min.x - 0.28, maxX: b.max.x + 0.28, minZ: b.min.z - 0.28, maxZ: b.max.z + 0.28 });
  }
  if (dividerEnabled) {
    // Solid left and right wings of interior glass divider, leaving center doorway open!
    boxes.push({ minX: -HALF_W, maxX: -DIVIDER_DOOR_HALF_W + 0.15, minZ: DIVIDER_Z - 0.3, maxZ: DIVIDER_Z + 0.3 });
    boxes.push({ minX: DIVIDER_DOOR_HALF_W - 0.15, maxX: HALF_W, minZ: DIVIDER_Z - 0.3, maxZ: DIVIDER_Z + 0.3 });
  }
  return boxes;
}

function collidesAt(x, z, colliders) {
  const pad = 0.35;
  if (x < -HALF_W + pad || x > HALF_W - pad || z < -HALF_D + pad || z > HALF_D - pad) return true;
  for (const b of colliders) { if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) return true; }
  return false;
}

// =============================================================================
// Pointer Raycasting, Dragging & Snapping
// =============================================================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const planeHit = new THREE.Vector3();
let dragItem = null;
let dragOffset = new THREE.Vector3();
let dragFollowers = [];

function updatePointer(ev) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
}

function pickItem(ev) {
  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);
  const roots = items.filter((it) => it.group.visible).map((it) => it.group);
  const hits = raycaster.intersectObjects(roots, true);
  for (const h of hits) {
    let cur = h.object;
    while (cur && !cur.userData.item) cur = cur.parent;
    if (cur && cur.userData.item) return cur.userData.item;
  }
  return null;
}

canvas.addEventListener('pointerdown', (ev) => {
  if (walkMode) { if (ev.button === 0) { walkDragging = true; walkLastX = ev.clientX; walkLastY = ev.clientY; } return; }
  if (ev.button !== 0 || ev.shiftKey) return;
  const hit = pickItem(ev);
  if (hit) {
    dragItem = hit; selectItem(hit); controls.enabled = false;
    if (hit.def.kind === 'wall') dragFollowers = [];
    else {
      dragPlane.set(new THREE.Vector3(0, 1, 0), -hit.group.position.y);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(dragPlane, planeHit)) dragOffset.copy(hit.group.position).sub(planeHit);
      else dragOffset.set(0, 0, 0);
      dragFollowers = findItemsRestingOn(hit).map((f) => ({
        item: f, dx: f.group.position.x - hit.group.position.x, dz: f.group.position.z - hit.group.position.z, y: f.group.position.y,
      }));
    }
    canvas.setPointerCapture(ev.pointerId);
  }
});

canvas.addEventListener('pointermove', (ev) => {
  if (walkMode) {
    if (!walkDragging) return;
    walkYaw -= (ev.clientX - walkLastX) * 0.004;
    walkPitch = clamp(walkPitch - (ev.clientY - walkLastY) * 0.0032, -1.1, 1.1);
    walkLastX = ev.clientX; walkLastY = ev.clientY;
    camera.rotation.set(walkPitch, walkYaw, 0);
    return;
  }
  if (!dragItem) return;
  updatePointer(ev);
  raycaster.setFromCamera(pointer, camera);

  if (dragItem.def.kind === 'wall') {
    const hits = raycaster.intersectObjects([backWallMesh, leftWallMesh, rwBottom, rwTop, rwBack, rwFront], false);
    if (hits.length > 0) {
      const h = hits[0];
      const side = h.object === leftWallMesh ? 'left' : (h.object === backWallMesh ? 'back' : 'right');
      snapToWall(dragItem, side, h.point.x, h.point.y, h.point.z);
      selectionHelper.setFromObject(dragItem.group);
    }
    return;
  }
  if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
    const nx = clamp(snap(planeHit.x + dragOffset.x, GRID_STEP), -HALF_W + 0.35, HALF_W - 0.35);
    const nz = clamp(snap(planeHit.z + dragOffset.z, GRID_STEP), -HALF_D + 0.35, HALF_D - 0.35);
    dragItem.group.position.x = nx; dragItem.group.position.z = nz;
    if (dragItem.def.kind === 'surface') {
      const sup = findSupportUnder(nx, nz, dragItem);
      dragItem.group.position.y = sup ? sup.y : 0;
    }
    for (const f of dragFollowers) f.item.group.position.set(nx + f.dx, f.y, nz + f.dz);
    selectionHelper.setFromObject(dragItem.group);
  }
});

canvas.addEventListener('pointerup', (ev) => {
  if (walkMode) { walkDragging = false; return; }
  if (dragItem) {
    if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
    dragItem = null; dragFollowers = []; controls.enabled = true; return;
  }
  if (ev.button === 0 && !ev.shiftKey) { if (!pickItem(ev)) selectItem(null); }
});

window.addEventListener('keydown', (ev) => {
  const tag = ev.target && ev.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (ev.key === 'Escape') {
    if (walkMode) toggleWalkMode(false);
    else if (selectedItem) selectItem(null);
    return;
  }
  if (walkMode) {
    walkKeys.add(ev.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
    return;
  }
  if (typing) return;
  if ((ev.key === 'r' || ev.key === 'R') && selectedItem) rotateSelected(Math.PI / 4);
  else if ((ev.key === 'd' || ev.key === 'D') && selectedItem) { ev.preventDefault(); duplicateItem(selectedItem); }
  else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selectedItem) { deleteItem(selectedItem); showToast('Item deleted'); }
});
window.addEventListener('keyup', (ev) => walkKeys.delete(ev.code));

function rotateSelected(delta) {
  if (!selectedItem || selectedItem.def.kind === 'wall') return;
  selectedItem.group.rotation.y += delta;
  selectionHelper.setFromObject(selectedItem.group);
}

// =============================================================================
// Sidebar: Presets (28 Categories × 5) & Items/Stands Tabs
// =============================================================================
let activeTab = 'presets';
const expandedCats = new Set(['saas', 'design', 'executive']);

function renderSidebar(filter = '') {
  const list = $('palette-list');
  list.innerHTML = '';
  const q = filter.trim().toLowerCase();

  if (activeTab === 'presets') {
    let any = false;
    OFFICE_CATEGORIES.forEach((cat) => {
      const catPresets = OFFICE_PRESETS.filter((p) => p.catId === cat.id);
      const matchCat = cat.name.toLowerCase().includes(q);
      const visiblePresets = q && !matchCat
        ? catPresets.filter((p) => p.fullName.toLowerCase().includes(q))
        : catPresets;
      if (visiblePresets.length === 0) return;
      any = true;

      const sec = document.createElement('div');
      const isOpen = q ? true : expandedCats.has(cat.id);
      sec.className = isOpen ? 'cat-section' : 'cat-section collapsed';

      const header = document.createElement('div');
      header.className = 'cat-header';
      header.innerHTML = `<span>${cat.name}</span><span class="cat-count">5</span>`;
      header.addEventListener('click', () => {
        if (expandedCats.has(cat.id)) expandedCats.delete(cat.id);
        else expandedCats.add(cat.id);
        sec.classList.toggle('collapsed');
      });
      sec.appendChild(header);

      const col = document.createElement('div');
      col.className = 'preset-list-col';
      visiblePresets.forEach((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `preset-btn${activePresetId === preset.id ? ' active' : ''}`;
        btn.innerHTML = `<span class="preset-dot" style="background:${preset.accent}"></span><span class="preset-name">${preset.name}</span><span class="preset-tag">${preset.badge}</span>`;
        btn.addEventListener('click', () => {
          loadOfficePreset(preset.id);
          if (window.innerWidth <= 980) $('palette').classList.remove('open');
        });
        col.appendChild(btn);
      });
      sec.appendChild(col);
      list.appendChild(sec);
    });
    if (!any) list.innerHTML = '<div class="empty-search">No office types match your search.</div>';
    return;
  }

  // Items & Stands tab
  const grouped = new Map();
  CATALOG.forEach((item) => {
    if (q && !item.name.toLowerCase().includes(q) && !item.cat.toLowerCase().includes(q)) return;
    if (!grouped.has(item.cat)) grouped.set(item.cat, []);
    grouped.get(item.cat).push(item);
  });
  if (grouped.size === 0) { list.innerHTML = '<div class="empty-search">No items match your search.</div>'; return; }

  grouped.forEach((catItems, catName) => {
    const sec = document.createElement('div');
    sec.className = 'cat-section';
    const header = document.createElement('div');
    header.className = 'cat-header';
    header.innerHTML = `<span>${catName}</span><span class="cat-count">${catItems.length}</span>`;
    header.addEventListener('click', () => sec.classList.toggle('collapsed'));
    sec.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'cat-grid';
    catItems.forEach((def) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-btn';
      btn.innerHTML = `<span class="item-swatch" style="background:${def.color}"></span><span class="item-label">${def.name}</span>`;
      btn.addEventListener('click', () => {
        const offset = (Math.random() - 0.5) * 1.2;
        const created = createItem(def.id, {
          x: snap(offset, GRID_STEP),
          z: def.kind === 'wall' ? -HALF_D : snap((Math.random() - 0.5) * 1.2, GRID_STEP),
          wallSide: 'back',
        });
        selectItem(created);
        showToast(isPhotoStandType(def.id) ? `Added ${def.name} — upload a place photo in the inspector` : `Added ${def.name}`);
        if (window.innerWidth <= 980) $('palette').classList.remove('open');
      });
      grid.appendChild(btn);
    });
    sec.appendChild(grid);
    list.appendChild(sec);
  });
}

function setActiveTab(tab) {
  activeTab = tab;
  $('tab-presets').classList.toggle('active', tab === 'presets');
  $('tab-items').classList.toggle('active', tab === 'items');
  $('search-input').placeholder = tab === 'presets' ? 'Search 28 office types...' : 'Search stands & furniture...';
  renderSidebar($('search-input').value);
}

$('tab-presets').addEventListener('click', () => setActiveTab('presets'));
$('tab-items').addEventListener('click', () => setActiveTab('items'));
$('search-input').addEventListener('input', (e) => renderSidebar(e.target.value));
$('btn-toggle-palette').addEventListener('click', () => $('palette').classList.toggle('open'));

// Topbar controls
$('btn-floor-wood').addEventListener('click', () => applyFloor('wood'));
$('btn-floor-tile').addEventListener('click', () => applyFloor('tile'));
$('btn-divider').addEventListener('click', () => {
  dividerEnabled = !dividerEnabled;
  dividerGroup.visible = dividerEnabled;
  $('btn-divider').classList.toggle('active', dividerEnabled);
  showToast(dividerEnabled ? 'Room divider shown' : 'Room divider hidden (open plan)');
});
$('btn-cam-default').addEventListener('click', () => setCameraPreset('default'));
$('btn-cam-top').addEventListener('click', () => setCameraPreset('top'));
$('btn-cam-inside').addEventListener('click', () => setCameraPreset('inside'));
$('btn-walk').addEventListener('click', () => toggleWalkMode());
$('btn-walk-exit').addEventListener('click', () => toggleWalkMode(false));
$('btn-night').addEventListener('click', () => { isNight = !isNight; applyLighting(); });
$('wall-color').addEventListener('input', (e) => backWallMat.color.set(e.target.value));
$('btn-save').addEventListener('click', saveLayout);
$('btn-load').addEventListener('click', loadLayout);
$('btn-photo').addEventListener('click', exportPhoto);
$('btn-reset').addEventListener('click', () => { clearAllItems(); activePresetId = null; renderSidebar($('search-input').value); showToast('Room cleared'); });

// Inspector controls
$('insp-color').addEventListener('input', (e) => { if (selectedItem) { selectedItem.color = e.target.value; updateItemVisual(selectedItem); } });
$('insp-text').addEventListener('input', (e) => {
  if (!selectedItem) return;
  selectedItem.text = e.target.value;
  $('insp-title').textContent = selectedItem.text || selectedItem.def.name;
  updateItemVisual(selectedItem);
});
$('insp-format').addEventListener('change', (e) => {
  if (!selectedItem) return;
  selectedItem.format = e.target.value;
  updateItemVisual(selectedItem);
  showToast(`Photo format: ${e.target.options[e.target.selectedIndex].text}`);
});
$('insp-image').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file || !selectedItem) return;
  try {
    const dataUrl = await downscaleImageToDataUrl(file, 640);
    const img = await loadImage(dataUrl);
    selectedItem.imageDataUrl = dataUrl;
    selectedItem.loadedImg = img;
    updateItemVisual(selectedItem);
    updateInspector();
    showToast('Place photo uploaded & formatted on stand');
  } catch {
    showToast('Could not read image file');
  }
});
$('insp-image-clear').addEventListener('click', () => {
  if (!selectedItem) return;
  selectedItem.imageDataUrl = null; selectedItem.loadedImg = null;
  updateItemVisual(selectedItem); updateInspector();
  showToast('Photo removed');
});
$('insp-video').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (file && selectedItem && selectedItem.type === 'tv') attachVideoToTv(selectedItem, file);
});
$('insp-sound').addEventListener('click', () => {
  if (!selectedItem || selectedItem.type !== 'tv' || !selectedItem.video) return;
  selectedItem.soundOn = !selectedItem.soundOn;
  selectedItem.video.muted = !selectedItem.soundOn;
  updateInspector();
});
$('insp-video-clear').addEventListener('click', () => {
  if (selectedItem && selectedItem.type === 'tv') { clearTvVideo(selectedItem); showToast('Video removed'); }
});
$('insp-rot-l').addEventListener('click', () => rotateSelected(-Math.PI / 4));
$('insp-rot-r').addEventListener('click', () => rotateSelected(Math.PI / 4));
$('insp-dup').addEventListener('click', () => duplicateItem(selectedItem));
$('insp-del').addEventListener('click', () => { if (selectedItem) { deleteItem(selectedItem); showToast('Item deleted'); } });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =============================================================================
// Main Render Loop
// =============================================================================
const clock = new THREE.Clock();
let totalElapsed = 0;
let lastIdleDraw = 0;
const forwardVec = new THREE.Vector3(), rightVec = new THREE.Vector3(), moveVec = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  totalElapsed += dt;

  if (walkMode) {
    const speed = (walkKeys.has('ShiftLeft') || walkKeys.has('ShiftRight')) ? 5.2 : 2.8;
    forwardVec.set(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
    rightVec.set(Math.cos(walkYaw), 0, -Math.sin(walkYaw));
    moveVec.set(0, 0, 0);
    if (walkKeys.has('KeyW') || walkKeys.has('ArrowUp')) moveVec.add(forwardVec);
    if (walkKeys.has('KeyS') || walkKeys.has('ArrowDown')) moveVec.sub(forwardVec);
    if (walkKeys.has('KeyD') || walkKeys.has('ArrowRight')) moveVec.add(rightVec);
    if (walkKeys.has('KeyA') || walkKeys.has('ArrowLeft')) moveVec.sub(rightVec);
    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(speed * dt);
      const cols = getFloorColliders();
      const tryX = camera.position.x + moveVec.x, tryZ = camera.position.z + moveVec.z;
      if (!collidesAt(tryX, camera.position.z, cols)) camera.position.x = tryX;
      if (!collidesAt(camera.position.x, tryZ, cols)) camera.position.z = tryZ;
    }
    camera.position.y = 1.62;
  } else {
    controls.update();
  }

  const showBackWall = camera.position.z > -HALF_D;
  const showLeftWall = camera.position.x > -HALF_W;
  const showRightWall = camera.position.x < HALF_W;
  const showFrontWall = walkMode || camera.position.z < HALF_D - 0.08;
  backWallGroup.visible = showBackWall;
  leftWallGroup.visible = showLeftWall;
  rightWallGroup.visible = showRightWall;
  frontWallGroup.visible = showFrontWall;
  dividerGroup.visible = dividerEnabled;
  ceilingGroup.visible = camera.position.y < ROOM_H - 0.04;

  const updateIdle = (totalElapsed - lastIdleDraw) > 0.08;
  if (updateIdle) lastIdleDraw = totalElapsed;

  for (const it of items) {
    if (it.def.kind === 'wall') {
      it.group.visible = it.wallSide === 'back' ? showBackWall : (it.wallSide === 'left' ? showLeftWall : showRightWall);
    }
    if (it.type === 'tv') {
      if (it.video) {
        if (it.video.currentTime >= 10 || it.video.ended) {
          it.video.currentTime = 0;
          it.video.play().catch(() => {});
        }
      } else if (updateIdle) {
        drawTvIdleFrame(it, totalElapsed);
      }
    }
  }

  if (selectedItem && selectionHelper.visible) selectionHelper.update();
  renderer.render(scene, camera);
}

// Initialize app — load ?preset=<id> from Udyogpur if present, else default showcase
applyLighting();
const urlPreset = new URLSearchParams(window.location.search).get('preset');
loadOfficePreset(urlPreset && PRESET_MAP.has(urlPreset) ? urlPreset : 'saas-showcase');
animate();

// Read-only helper for verification
window.__storeStudio = {
  get categoryCount() { return OFFICE_CATEGORIES.length; },
  get presetCount() { return OFFICE_PRESETS.length; },
  get itemCount() { return items.length; },
  get catalogCount() { return CATALOG.length; },
  selectStand() {
    const st = items.find((i) => i.type === 'easelStand' || i.type === 'kioskStand');
    if (st) selectItem(st);
    return Boolean(st);
  },
  loadPreset(id) { loadOfficePreset(id); },
  enterWalk() { toggleWalkMode(true); },
};
