import { t } from '../i18n/i18n';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ProductConfig, StoreConfig } from '../config/storesConfig';
import { productPlaque, drawLogoMark } from '../textures/brandTextures';
import type { Builder } from './geometry';
import type { Materials } from './materials';
import type { Interactable } from './doors';

/* --------------------------------------------------------------------------
 * Procedural product models — real-world sizes in metres, origin at the base.
 * ------------------------------------------------------------------------ */

function std(color: string, roughness = 0.5, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function screenTexture(store: StoreConfig, w: number, h: number, kind: 'phone' | 'laptop' | 'watch'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, store.primaryColor);
  g.addColorStop(0.55, '#1b2a44');
  g.addColorStop(1, store.accentColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // soft aurora blobs
  for (let i = 0; i < 4; i++) {
    const rg = ctx.createRadialGradient(w * (0.2 + i * 0.22), h * (0.3 + (i % 2) * 0.35), 0, w * (0.2 + i * 0.22), h * (0.3 + (i % 2) * 0.35), Math.max(w, h) * 0.4);
    rg.addColorStop(0, 'rgba(255,255,255,0.18)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (kind === 'watch') {
    ctx.font = `600 ${h * 0.3}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText('10:09', w / 2, h * 0.45);
    ctx.font = `400 ${h * 0.1}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText('♥ 64  ·  8,420 steps', w / 2, h * 0.72);
  } else {
    drawLogoMark(ctx, store, w / 2, h * 0.42, Math.min(w, h) * 0.12, '#ffffff', 'rgba(0,0,0,0)');
    ctx.font = `600 ${Math.min(w, h) * 0.07}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText(store.brandName, w / 2, h * 0.62);
    if (kind === 'phone') {
      ctx.font = `300 ${w * 0.2}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText('10:09', w / 2, h * 0.16);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function screenMat(tex: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#000', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.1, roughness: 0.08, metalness: 0 });
}

function shadowAll(g: THREE.Object3D): THREE.Object3D {
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

function phone(p: ProductConfig, s: StoreConfig): THREE.Group {
  const g = new THREE.Group();
  const W = 0.0715, H = 0.1505, D = 0.0082;
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.21; // leaning back on its stand
  tilt.position.set(0, 0.012, 0.004);
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 4, 0.009), std(p.finish, 0.3, 0.85));
  body.position.y = H / 2;
  tilt.add(body);
  const screen = new THREE.Mesh(new RoundedBoxGeometry(W - 0.004, H - 0.004, 0.0006, 2, 0.007), screenMat(screenTexture(s, 360, 760, 'phone')));
  screen.position.set(0, H / 2, D / 2 + 0.0001);
  tilt.add(screen);
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.0025, 3, 0.006), std(p.trim, 0.25, 0.6));
  bump.position.set(-W / 2 + 0.021, H - 0.022, -D / 2 - 0.001);
  tilt.add(bump);
  const lensMat = std('#05070a', 0.05, 0.2);
  for (const [lx, ly] of [[-0.0075, 0.0075], [0.0075, -0.0075]] as const) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 24), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(-W / 2 + 0.021 + lx, H - 0.022 + ly, -D / 2 - 0.0028);
    tilt.add(lens);
  }
  g.add(tilt);
  // clear acrylic stand
  const stand = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.012, 0.05),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.9, thickness: 0.01, transparent: true, opacity: 0.6 }),
  );
  stand.position.y = 0.006;
  g.add(stand);
  return g;
}

function laptop(p: ProductConfig, s: StoreConfig): THREE.Group {
  const g = new THREE.Group();
  const W = 0.312, D = 0.221;
  const alu = std(p.finish, 0.38, 0.9);
  const base = new THREE.Mesh(new RoundedBoxGeometry(W, 0.0135, D, 3, 0.004), alu);
  base.position.y = 0.00675;
  g.add(base);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.0006, D * 0.42), std(p.trim, 0.6));
  deck.position.set(0, 0.0137, -D * 0.12);
  g.add(deck);
  // individual keys (instanced)
  const keyGeo = new THREE.BoxGeometry(0.0155, 0.0012, 0.0155);
  const keys = new THREE.InstancedMesh(keyGeo, std('#22252a', 0.7), 14 * 5);
  const m = new THREE.Matrix4();
  let k = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 14; c++) {
      m.makeTranslation(-W * 0.42 + 0.0092 + c * 0.0188, 0.0142, -D * 0.31 + r * 0.0188);
      keys.setMatrixAt(k++, m);
    }
  }
  g.add(keys);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.0004, 0.072), std(p.finish, 0.2, 0.7));
  pad.position.set(0, 0.0137, D * 0.27);
  g.add(pad);
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.0135, -D / 2);
  hinge.rotation.x = -0.32; // opened ~108°
  const lid = new THREE.Mesh(new RoundedBoxGeometry(W, D, 0.006, 3, 0.003), alu);
  lid.position.set(0, D / 2, -0.003);
  hinge.add(lid);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.92, D * 0.88), screenMat(screenTexture(s, 1024, 680, 'laptop')));
  scr.position.set(0, D / 2 + 0.004, 0.0002);
  hinge.add(scr);
  g.add(hinge);
  return g;
}

function headphones(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const shell = std(p.finish, 0.45, 0.1);
  const accent = std(p.trim, 0.3, 0.6);
  const cushion = std('#15171a', 0.9);
  // walnut stand
  const standMat = std('#5a3d29', 0.55);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.012, 32), standMat);
  base.position.y = 0.006;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 16), std('#c4c7cb', 0.3, 1));
  pole.position.y = 0.11;
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 12, 24, Math.PI), standMat);
  cradle.position.y = 0.2;
  cradle.rotation.z = 0;
  g.add(base, pole, cradle);
  const top = 0.245;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 16, 48, Math.PI), shell);
  band.position.y = top - 0.088;
  band.scale.set(1, 1.05, 1.6);
  g.add(band);
  for (const side of [-1, 1]) {
    const cup = new THREE.Group();
    cup.position.set(side * 0.092, top - 0.088 - 0.06, 0);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.032, 40), shell);
    outer.rotation.z = Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0035, 8, 40), accent);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = side * 0.017;
    const pad = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.014, 16, 40), cushion);
    pad.rotation.y = Math.PI / 2;
    pad.position.x = -side * 0.02;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.07, 0.012), accent);
    yoke.position.set(side * 0.004, 0.05, 0);
    cup.add(outer, ring, pad, yoke);
    g.add(cup);
  }
  return g;
}

function smartwatch(p: ProductConfig, s: StoreConfig): THREE.Group {
  const g = new THREE.Group();
  const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.05, 8, 24), std('#d9d4cb', 0.95));
  pillow.rotation.z = Math.PI / 2;
  pillow.position.y = 0.032;
  g.add(pillow);
  // band is a flattened torus around the pillow
  const bandG = new THREE.Group();
  bandG.position.y = 0.032;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.022, 48, 1, true), std(p.trim, 0.75));
  band.rotation.z = Math.PI / 2;
  (band.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  bandG.add(band);
  g.add(bandG);
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.012, 0.049, 4, 0.008), std(p.finish, 0.25, 0.9));
  body.position.y = 0.0665;
  g.add(body);
  const screen = new THREE.Mesh(new RoundedBoxGeometry(0.039, 0.0005, 0.043, 2, 0.006), screenMat(screenTexture(s, 320, 360, 'watch')));
  screen.position.y = 0.0727;
  g.add(screen);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 16), std(p.trim, 0.3, 0.6));
  crown.rotation.z = Math.PI / 2;
  crown.position.set(0.0245, 0.0665, -0.008);
  g.add(crown);
  return g;
}

function speaker(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const fabric = std(p.finish, 0.98);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.064, 0.17, 64), fabric);
  body.position.y = 0.09;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.006, 48), std('#1a1b1e', 0.6));
  foot.position.y = 0.003;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.062, 0.01, 64), std('#2a2c30', 0.35, 0.2));
  cap.position.y = 0.18;
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.0028, 10, 64),
    new THREE.MeshStandardMaterial({ color: '#000', emissive: p.trim, emissiveIntensity: 3 }),
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.1855;
  g.add(body, foot, cap, halo);
  return g;
}

function sneaker(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const L = 0.29;
  // Sole outline (top view), extruded upward.
  const outline = new THREE.Shape();
  outline.moveTo(-L / 2, 0);
  outline.bezierCurveTo(-L / 2, 0.045, -L / 2 + 0.06, 0.05, -0.02, 0.043);
  outline.bezierCurveTo(0.06, 0.036, L / 2, 0.06, L / 2, 0);
  outline.bezierCurveTo(L / 2, -0.05, 0.06, -0.045, -0.02, -0.038);
  outline.bezierCurveTo(-L / 2 + 0.06, -0.045, -L / 2, -0.04, -L / 2, 0);
  const soleGeo = new THREE.ExtrudeGeometry(outline, { depth: 0.028, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3, curveSegments: 24 });
  soleGeo.rotateX(-Math.PI / 2);
  const sole = new THREE.Mesh(soleGeo, std('#efe9dc', 0.8));
  sole.position.y = 0.004;
  g.add(sole);
  // Upper: side profile extruded across the width.
  const prof = new THREE.Shape();
  prof.moveTo(-L / 2 + 0.005, 0);
  prof.lineTo(-L / 2 + 0.002, 0.075);
  prof.quadraticCurveTo(-L / 2 + 0.03, 0.085, -0.06, 0.07);
  prof.quadraticCurveTo(0.0, 0.064, 0.05, 0.045);
  prof.quadraticCurveTo(L / 2 - 0.01, 0.03, L / 2 - 0.004, 0.0);
  prof.lineTo(-L / 2 + 0.005, 0);
  const upGeo = new THREE.ExtrudeGeometry(prof, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 5, curveSegments: 20 });
  upGeo.translate(0, 0, -0.035);
  const upper = new THREE.Mesh(upGeo, std(p.finish, 0.55));
  upper.position.y = 0.032;
  g.add(upper);
  // accent heel tab & side stripe
  const tab = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.05, 0.05, 2, 0.008), std(p.trim, 0.45, 0.3));
  tab.position.set(-L / 2 + 0.008, 0.085, 0);
  g.add(tab);
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.012, 0.003, 2, 0.002), std(p.trim, 0.45, 0.3));
    stripe.position.set(-0.01, 0.066, side * 0.0475);
    stripe.rotation.z = -0.18;
    g.add(stripe);
  }
  // laces
  const lace = std('#f6f3ec', 0.9);
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.06, 8), lace);
    l.rotation.x = Math.PI / 2;
    l.position.set(-0.045 + i * 0.019, 0.108 - i * 0.006, 0);
    g.add(l);
  }
  g.scale.setScalar(1.0);
  g.rotation.y = -0.4;
  return g;
}

function handbag(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const leather = std(p.finish, 0.62);
  const shape = new THREE.Shape();
  shape.moveTo(-0.19, 0);
  shape.lineTo(0.19, 0);
  shape.lineTo(0.16, 0.3);
  shape.lineTo(-0.16, 0.3);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4 });
  geo.translate(0, 0.012, -0.06);
  g.add(new THREE.Mesh(geo, leather));
  const brass = std(p.trim, 0.3, 1);
  for (const x of [-0.09, 0.09]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 12, 32, Math.PI), leather);
    handle.position.set(0, 0.32, 0);
    handle.rotation.y = 0;
    handle.position.z = x * 0.35;
    handle.scale.set(1, 1.15, 1);
    g.add(handle);
    for (const hx of [-0.075, 0.075]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.0025, 8, 20), brass);
      ring.position.set(hx, 0.318, x * 0.35);
      g.add(ring);
    }
  }
  const clasp = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.022, 0.006, 2, 0.003), brass);
  clasp.position.set(0, 0.26, 0.075);
  g.add(clasp);
  return g;
}

function sunglasses(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const acetate = std(p.finish, 0.25, 0.05);
  const lensMat = new THREE.MeshPhysicalMaterial({ color: p.trim, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.82, clearcoat: 1 });
  const rr = (w: number, h: number, r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2);
    s.lineTo(w / 2 - r, -h / 2);
    s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r);
    s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2);
    s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r);
    s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return s;
  };
  const front = new THREE.Group();
  front.position.set(0, 0.06, 0.05);
  for (const side of [-1, 1]) {
    const outer = rr(0.056, 0.046, 0.014);
    outer.holes.push(rr(0.046, 0.036, 0.01) as unknown as THREE.Path);
    const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.006, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2 }), acetate);
    rim.position.x = side * 0.034;
    const lens = new THREE.Mesh(new THREE.ShapeGeometry(rr(0.047, 0.037, 0.01)), lensMat);
    lens.position.set(side * 0.034, 0, 0.003);
    front.add(rim, lens);
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.006, 0.135), acetate);
    temple.position.set(side * 0.064, 0.012, -0.066);
    front.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.002, 8, 16, Math.PI), acetate);
  bridge.position.set(0, 0.008, 0.003);
  front.add(bridge);
  g.add(front);
  // display block
  const block = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.05, 0.12, 3, 0.01), std('#efe9df', 0.4));
  block.position.set(0, 0.025, -0.02);
  g.add(block);
  return g;
}

function jacket(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = std('#ece8e1', 0.4);
  // mannequin base & pole
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.03, 48), std('#2a2c30', 0.4, 0.7));
  base.position.y = 0.015;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 16), std('#c8a46a', 0.3, 1));
  pole.position.y = 0.48;
  g.add(base, pole);
  // torso: lathe profile (hips → shoulders → neck)
  const torsoPts = [
    [0.0, 0.0], [0.15, 0.0], [0.165, 0.08], [0.14, 0.25], [0.16, 0.42], [0.19, 0.53], [0.17, 0.58], [0.07, 0.6], [0.05, 0.64], [0.055, 0.7], [0.0, 0.71],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 48), bodyMat);
  torso.scale.z = 0.62;
  torso.position.y = 0.92;
  g.add(torso);
  // jacket shell slightly larger than torso, open collar
  const jPts = [
    [0.172, -0.06], [0.178, 0.08], [0.153, 0.25], [0.172, 0.42], [0.205, 0.53], [0.185, 0.59], [0.085, 0.615], [0.075, 0.65],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const fabric = std(p.finish, 0.88);
  fabric.side = THREE.DoubleSide;
  const shell = new THREE.Mesh(new THREE.LatheGeometry(jPts, 48), fabric);
  shell.scale.z = 0.64;
  shell.position.y = 0.92;
  g.add(shell);
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.042, 0.56, 24), fabric);
    sleeve.position.set(side * 0.215, 0.92 + 0.3, 0);
    sleeve.rotation.z = side * 0.12;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.04, 24), std(p.trim, 0.5));
    cuff.position.set(side * 0.248, 0.92 + 0.03, 0);
    cuff.rotation.z = side * 0.12;
    g.add(sleeve, cuff);
    for (const py of [0.13, 0.33]) {
      const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.11, 0.02, 2, 0.006), fabric);
      pocket.position.set(side * 0.08, 0.92 + py, 0.105);
      g.add(pocket);
    }
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 10, 32), std('#3b2b1f', 0.7));
  collar.rotation.x = Math.PI / 2;
  collar.scale.y = 0.7;
  collar.position.y = 0.92 + 0.61;
  g.add(collar);
  const btnMat = std(p.trim, 0.3, 1);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 16), btnMat);
    b.rotation.x = Math.PI / 2;
    b.position.set(0, 0.92 + 0.05 + i * 0.11, 0.112);
    g.add(b);
  }
  return g;
}

function perfume(p: ProductConfig): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, transmission: 1, thickness: 0.02, ior: 1.5, transparent: true, opacity: 0.55 });
  const bottle = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.085, 0.036, 4, 0.006), glass);
  bottle.position.y = 0.0425;
  const juice = new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.062, 0.026, 3, 0.004), std(p.finish, 0.15));
  juice.position.y = 0.036;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 16), std('#c8a46a', 0.3, 1));
  neck.position.y = 0.09;
  const cap = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.035, 0.03, 3, 0.004), std(p.trim, 0.3, 0.2));
  cap.position.y = 0.112;
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.12, 0.05, 2, 0.002), std('#efe6d6', 0.7));
  box.position.set(0.08, 0.06, -0.02);
  box.rotation.y = 0.3;
  g.add(bottle, juice, neck, cap, box);
  return g;
}

/** Downloaded .glb scenes by URL (filled by ProductDisplay once a model has loaded). */
export const loadedModels = new Map<string, THREE.Group>();

function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

/** A downloaded model, scaled to the built-in model's size, centred, standing on y = 0. */
function fitLoaded(src: THREE.Group, reference: THREE.Object3D, rotateY: number): THREE.Group {
  const clone = src.clone(true); // geometry and materials are shared with the source
  clone.rotation.y = rotateY;
  const wrap = new THREE.Group();
  wrap.add(clone);
  const ref = new THREE.Box3().setFromObject(reference).getSize(new THREE.Vector3());
  const size = new THREE.Box3().setFromObject(wrap).getSize(new THREE.Vector3());
  const k = Math.max(ref.x, ref.y, ref.z) / Math.max(size.x, size.y, size.z, 1e-6);
  clone.scale.multiplyScalar(k);
  const box = new THREE.Box3().setFromObject(wrap);
  const c = box.getCenter(new THREE.Vector3());
  clone.position.set(-c.x, -box.min.y, -c.z);
  wrap.userData.shared = true; // owners must not dispose its geometry/materials
  shadowAll(wrap);
  return wrap;
}

export function buildProductModel(p: ProductConfig, s: StoreConfig): THREE.Group {
  let g: THREE.Group;
  switch (p.model) {
    case 'phone': g = phone(p, s); break;
    case 'laptop': g = laptop(p, s); break;
    case 'headphones': g = headphones(p); break;
    case 'smartwatch': g = smartwatch(p, s); break;
    case 'speaker': g = speaker(p); break;
    case 'sneaker': g = sneaker(p); break;
    case 'handbag': g = handbag(p); break;
    case 'sunglasses': g = sunglasses(p); break;
    case 'jacket': g = jacket(p); break;
    case 'perfume': g = perfume(p); break;
  }
  g.name = p.id;
  const real = p.modelUrl ? loadedModels.get(p.modelUrl) : undefined;
  if (real) {
    const fitted = fitLoaded(real, g, p.modelRotateY ?? 0);
    disposeTree(g);
    fitted.name = p.id;
    return fitted;
  }
  shadowAll(g);
  return g;
}

/* --------------------------------------------------------------------------
 * Display: pedestal + turntable + plaque + hover beacon + interaction.
 * ------------------------------------------------------------------------ */

export class ProductDisplay {
  readonly interactable: Interactable;
  model: THREE.Group;
  /** Set by main: downloads a .glb (lazy-loaded module). */
  static modelProvider: ((url: string) => Promise<THREE.Group>) | null = null;
  private modelState: 'idle' | 'loading' | 'ready' | 'failed' = 'idle';
  readonly anchorWorld = new THREE.Vector3();
  private readonly turntable = new THREE.Group();
  private readonly beacon: THREE.Mesh;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshStandardMaterial;
  private hoverAmount = 0;
  private readonly topY: number;
  private readonly beaconBaseY: number;

  constructor(
    b: Builder,
    mats: Materials,
    readonly store: StoreConfig,
    readonly product: ProductConfig,
    x: number,
    floorY: number,
    z: number,
    onInspect: (d: ProductDisplay) => void,
  ) {
    const boutique = store.interiorTheme.fixtureStyle === 'boutique';
    const mannequin = product.model === 'jacket';
    const pedH = mannequin ? 0.12 : 0.95;
    this.topY = floorY + pedH;

    this.haloMat = new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(store.accentColor), emissiveIntensity: 1.2 });
    if (boutique) {
      const r = mannequin ? 0.5 : 0.36;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r, r, pedH, 48), mats.flooring('terrazzo'));
      plinth.position.set(x, floorY + pedH / 2, z);
      plinth.castShadow = plinth.receiveShadow = true;
      b.root.add(plinth);
      b.collider([r * 1.6, pedH, r * 1.6], [x, floorY + pedH / 2, z]);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 64), mats.matte('#c8a46a', 0.3, 1));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, floorY + pedH, z);
      b.root.add(ring);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(r + 0.01, 0.006, 6, 64), this.haloMat);
      glow.rotation.x = Math.PI / 2;
      glow.position.set(x, floorY + 0.02, z);
      b.root.add(glow);
    } else {
      const w = mannequin ? 0.9 : 0.72;
      b.box({ size: [w, pedH, w], pos: [x, floorY + pedH / 2, z], material: mats.matte('#f3f3f1', 0.32), texMeters: 1 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.012, w + 0.01), mats.matte('#1c1f24', 0.15, 0.3));
      top.position.set(x, floorY + pedH + 0.006, z);
      top.receiveShadow = true;
      b.root.add(top);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.015, w + 0.02), this.haloMat);
      strip.position.set(x, floorY + 0.03, z);
      b.root.add(strip);
    }

    // Turntable disc + model
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 48), mats.matte('#d8d8d5', 0.25, 0.4));
    disc.position.y = 0.005;
    disc.receiveShadow = true;
    if (!mannequin) this.turntable.add(disc);
    this.model = buildProductModel(product, store);
    this.model.position.y = mannequin ? 0 : 0.012;
    this.turntable.add(this.model);
    this.turntable.position.set(x, floorY + pedH + (boutique || mannequin ? 0 : 0.012), z);
    b.root.add(this.turntable);

    // Plaque on the front face (local +z, towards the entrance).
    const plaqueTex = productPlaque(store, product);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.0975), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.5 }));
    if (mannequin) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 12), mats.stainless());
      post.position.set(x + 0.62, floorY + 0.45, z + 0.3);
      b.root.add(post);
      plaque.position.set(x + 0.62, floorY + 0.95, z + 0.31);
      plaque.rotation.x = -0.4;
    } else {
      plaque.position.set(x, floorY + pedH - 0.12, z + 0.364);
    }
    b.root.add(plaque);

    // Hover beacon: soft chevron that floats above the product.
    this.beaconMat = new THREE.MeshBasicMaterial({ color: store.accentColor, transparent: true, opacity: 0, depthWrite: false });
    this.beacon = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.07, 4), this.beaconMat);
    this.beacon.rotation.x = Math.PI;
    const box = new THREE.Box3().setFromObject(this.model);
    const modelH = box.isEmpty() ? 0.3 : box.max.y - box.min.y;
    this.beaconBaseY = this.topY + modelH + 0.22;
    this.beacon.position.set(x, this.beaconBaseY, z);
    b.root.add(this.beacon);

    this.anchorWorld.copy(b.toWorld(x, this.topY + Math.min(modelH, 0.6) * 0.5, z));
    this.interactable = {
      kind: 'product',
      prompt: () => t('prompt.inspect', { name: product.name }),
      activate: () => onInspect(this),
    };
    this.model.traverse((o) => (o.userData.interactable = this.interactable));
    disc.userData.interactable = this.interactable;
    plaque.userData.interactable = this.interactable;
  }

  /** Interaction targets (raycast). */
  get pickables(): THREE.Object3D[] {
    return [this.turntable];
  }

  /** Swap the built-in model for the downloaded one (same size and place). */
  private upgradeModel(url: string, source: THREE.Group): void {
    loadedModels.set(url, source);
    const next = buildProductModel(this.product, this.store);
    next.position.copy(this.model.position);
    this.turntable.remove(this.model);
    if (!this.model.userData.shared) disposeTree(this.model);
    this.turntable.add(next);
    this.model = next;
    this.model.traverse((o) => (o.userData.interactable = this.interactable));
    this.modelState = 'ready';
  }

  update(dt: number, time: number, distance: number, targeted: boolean): void {
    const url = this.product.modelUrl;
    if (url && this.modelState === 'idle' && distance < 8 && ProductDisplay.modelProvider) {
      this.modelState = 'loading';
      ProductDisplay.modelProvider(url).then(
        (src) => this.upgradeModel(url, src),
        (err) => {
          this.modelState = 'failed'; // keep the built-in model
          console.warn(`Could not load ${url}`, err);
        },
      );
    }
    this.turntable.rotation.y += dt * (targeted ? 0.12 : 0.3);
    const proximity = THREE.MathUtils.clamp((4.5 - distance) / 2.5, 0, 1);
    const goal = targeted ? 1 : proximity * 0.55;
    this.hoverAmount += (goal - this.hoverAmount) * Math.min(1, dt * 6);
    this.beaconMat.opacity = this.hoverAmount * 0.9;
    this.beacon.visible = this.hoverAmount > 0.01;
    this.beacon.position.y = this.beaconBaseY + Math.sin(time * 2.2) * 0.02;
    this.beacon.rotation.y = time * 1.5;
    this.haloMat.emissiveIntensity = 1.0 + this.hoverAmount * 2.5;
  }
}
