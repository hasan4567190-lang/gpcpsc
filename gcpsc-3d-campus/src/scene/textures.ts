import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeat = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function heightToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  anisotropy: number,
  repeat = true,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const [nc, nctx] = makeCanvas(w, h);
  try {
    const hctx = heightCanvas.getContext('2d');
    if (hctx && typeof hctx.getImageData === 'function' && typeof nctx.createImageData === 'function') {
      const src = hctx.getImageData(0, 0, w, h).data;
      const out = nctx.createImageData(w, h);
      const dst = out.data;
      if (src.length === w * h * 4 && dst.length === w * h * 4) {
        const sample = (x: number, y: number): number => {
          const sx = repeat ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
          const sy = repeat ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
          return src[(sy * w + sx) * 4] / 255;
        };
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const tl = sample(x - 1, y - 1);
            const tc = sample(x, y - 1);
            const tr = sample(x + 1, y - 1);
            const ml = sample(x - 1, y);
            const mr = sample(x + 1, y);
            const bl = sample(x - 1, y + 1);
            const bc = sample(x, y + 1);
            const br = sample(x + 1, y + 1);
            const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
            const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
            const dz = 1.0;
            const inv = 1 / Math.hypot(dx, dy, dz);
            const idx = (y * w + x) * 4;
            dst[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
            dst[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
            dst[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
            dst[idx + 3] = 255;
          }
        }
        nctx.putImageData(out, 0, 0);
        return configureTexture(nc, false, anisotropy, repeat);
      }
    }
  } catch {
    // Fallback to flat tangent-space normal
  }
  nctx.fillStyle = 'rgb(128,128,255)';
  nctx.fillRect(0, 0, w, h);
  return configureTexture(nc, false, anisotropy, repeat);
}

export interface TextureBundle {
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  brickRough: THREE.CanvasTexture;
  plasterMap: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  plasterNormal: THREE.CanvasTexture;
  plasterRough: THREE.CanvasTexture;
  ochreMap: THREE.CanvasTexture;
  brickFasciaMap: THREE.CanvasTexture;
  brickFasciaBump: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  courtyardMap: THREE.CanvasTexture;
  courtyardNormal: THREE.CanvasTexture;
  courtyardRough: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofNormal: THREE.CanvasTexture;
  roofRough: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  hedgeMap: THREE.CanvasTexture;
  hedgeBump: THREE.CanvasTexture;
  hedgeNormal: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  foliageNormal: THREE.CanvasTexture;
  windowMap: THREE.CanvasTexture;
  windowEmissive: THREE.CanvasTexture;
  solarPanelMap: THREE.CanvasTexture;
  waterTankBump: THREE.CanvasTexture;
  signClassicMap: THREE.CanvasTexture;
  signClassicBump: THREE.CanvasTexture;
  signExpandedMap: THREE.CanvasTexture;
  bannerMap: THREE.CanvasTexture;
  flagMap: THREE.CanvasTexture;
  schoolFlagMap: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  woodRough: THREE.CanvasTexture;
  barkMap: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  boardMap: THREE.CanvasTexture;
  umbrellaMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  edgeAoMap: THREE.CanvasTexture;
  lampHaloMap: THREE.CanvasTexture;
  corridorTileMap: THREE.CanvasTexture;
  corridorNormal: THREE.CanvasTexture;
  corridorRough: THREE.CanvasTexture;
  noticeBoardMap: THREE.CanvasTexture;
  stairsRightMap: THREE.CanvasTexture;
  stairsLeftMap: THREE.CanvasTexture;
  collegeSignMap: THREE.CanvasTexture;
  gateSignMap: THREE.CanvasTexture;
  liftSignMap: THREE.CanvasTexture;
  floor6SignMap: THREE.CanvasTexture;
  collegeBoardMap: THREE.CanvasTexture;
  busSideMap: THREE.CanvasTexture;
  wallClockMap: THREE.CanvasTexture;
  classroomChartMap: THREE.CanvasTexture;
  acGrilleMap: THREE.CanvasTexture;
  floorSignMaps: THREE.CanvasTexture[];
  dispose: () => void;
}

export function createCampusTextures(
  maxAnisotropy: number,
  onAsyncLoad?: () => void,
): TextureBundle {
  const all: THREE.Texture[] = [];
  let disposed = false;
  const track = (t: THREE.CanvasTexture) => {
    all.push(t);
    return t;
  };
  const aniso = Math.min(maxAnisotropy || 1, 8);

  // 1. Terracotta Red Brick (albedo + bump + normal + roughness) — 1 tile represents ~2.4m x 2.4m
  const [brickC, brickCtx] = makeCanvas(512, 512);
  const [brickBC, brickBCtx] = makeCanvas(512, 512);
  const [brickRC, brickRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(1042);
    brickCtx.fillStyle = '#c4bab0'; // recessed cement mortar
    brickCtx.fillRect(0, 0, 512, 512);
    brickBCtx.fillStyle = '#242424';
    brickBCtx.fillRect(0, 0, 512, 512);
    brickRCtx.fillStyle = '#efefef'; // matte gritty mortar
    brickRCtx.fillRect(0, 0, 512, 512);

    // Fine mortar grit
    for (let i = 0; i < 1600; i++) {
      const v = Math.round(165 + rng() * 50);
      brickCtx.fillStyle = `rgb(${v},${v - 5},${v - 11})`;
      brickCtx.fillRect(rng() * 512, rng() * 512, 1.5, 1.5);
    }

    const rows = 28;
    const cols = 10;
    const rowH = 512 / rows;
    const colW = 512 / cols;
    const mortar = 2.4;
    const palette = [
      [168, 76, 52],
      [150, 64, 43],
      [182, 88, 60],
      [130, 52, 35],
      [162, 72, 48],
      [140, 59, 40],
      [186, 97, 67],
      [120, 46, 31],
      [156, 70, 50],
      [174, 83, 56],
    ];

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + offset + mortar * 0.5;
        const y = r * rowH + mortar * 0.5;
        const w = colW - mortar;
        const h = rowH - mortar;
        const base = palette[Math.floor(rng() * palette.length)];
        const jitter = (rng() - 0.5) * 20;
        const cr = Math.min(230, Math.max(66, Math.round(base[0] + jitter)));
        const cg = Math.min(180, Math.max(28, Math.round(base[1] + jitter * 0.68)));
        const cb = Math.min(150, Math.max(18, Math.round(base[2] + jitter * 0.54)));
        brickCtx.fillStyle = `rgb(${cr},${cg},${cb})`;
        brickCtx.fillRect(x, y, w, h);

        // Kiln-fired directional variation + crisp micro-bevel top highlight / bottom shadow
        const kg = brickCtx.createLinearGradient(x, y, x + w, y + h);
        kg.addColorStop(0, `rgba(255,215,180,${(0.04 + rng() * 0.08).toFixed(2)})`);
        kg.addColorStop(0.6, 'rgba(0,0,0,0)');
        kg.addColorStop(1, `rgba(38,12,6,${(0.08 + rng() * 0.14).toFixed(2)})`);
        brickCtx.fillStyle = kg;
        brickCtx.fillRect(x, y, w, h);

        brickCtx.fillStyle = 'rgba(255,228,200,0.16)';
        brickCtx.fillRect(x, y, w, 1.3);
        brickCtx.fillStyle = 'rgba(32,10,5,0.22)';
        brickCtx.fillRect(x, y + h - 1.6, w, 1.6);

        // Subtle horizontal extruded wire-cut face striation
        const bv = Math.round(175 + rng() * 62);
        brickBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        brickBCtx.fillRect(x, y, w, h);
        brickBCtx.fillStyle = `rgb(${Math.max(90, bv - 42)},${Math.max(90, bv - 42)},${Math.max(90, bv - 42)})`;
        brickBCtx.fillRect(x, y + h - 1.4, w, 1.4);

        const rv = Math.round(186 + rng() * 44);
        brickRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        brickRCtx.fillRect(x, y, w, h);

        // Occasional subtle pale mineral efflorescence or dark kiln-scorch speck
        if (rng() < 0.12) {
          brickCtx.fillStyle = rng() > 0.45 ? 'rgba(232,224,212,0.09)' : 'rgba(28,12,8,0.12)';
          brickCtx.fillRect(x + rng() * w * 0.4, y + 1, w * (0.3 + rng() * 0.4), h - 2);
        }
      }
    }
    // Fine clay grain & micro pits
    for (let i = 0; i < 6500; i++) {
      const gx = rng() * 512;
      const gy = rng() * 512;
      const light = rng() > 0.5;
      brickCtx.fillStyle = light ? 'rgba(255,235,215,0.065)' : 'rgba(30,12,8,0.09)';
      brickCtx.fillRect(gx, gy, 2, 1.4);
      brickBCtx.fillStyle = light ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
      brickBCtx.fillRect(gx, gy, 2, 1.4);
    }
    // Very subtle monsoon rain weathering vertical streaks (wrapped seamlessly)
    for (let i = 0; i < 28; i++) {
      const sx = rng() * 512;
      const sw = 3 + rng() * 11;
      const sy = rng() * 512;
      const sh = 40 + rng() * 140;
      const sg = brickCtx.createLinearGradient(0, sy, 0, sy + sh);
      sg.addColorStop(0, 'rgba(32,22,18,0)');
      sg.addColorStop(0.25, 'rgba(32,22,18,0.045)');
      sg.addColorStop(1, 'rgba(32,22,18,0)');
      brickCtx.fillStyle = sg;
      brickCtx.fillRect(sx, sy, sw, sh);
    }
  }
  const brickMap = track(configureTexture(brickC, true, aniso, true));
  const brickBump = track(configureTexture(brickBC, false, aniso, true));
  const brickNormal = track(heightToNormalMap(brickBC, 2.2, aniso, true));
  const brickRough = track(configureTexture(brickRC, false, aniso, true));

  // 2. Crisp Architectural Stucco Plaster (warm-neutral off-white + normal + roughness)
  const [plasterC, plasterCtx] = makeCanvas(512, 512);
  const [plasterBC, plasterBCtx] = makeCanvas(512, 512);
  const [plasterRC, plasterRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(2026);
    plasterCtx.fillStyle = '#f0eee8';
    plasterCtx.fillRect(0, 0, 512, 512);
    plasterBCtx.fillStyle = '#888888';
    plasterBCtx.fillRect(0, 0, 512, 512);
    plasterRCtx.fillStyle = '#dcdcdc';
    plasterRCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 12000; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const s = 1 + rng() * 2.6;
      const v = rng() > 0.5 ? 255 : 202;
      plasterCtx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.10)`;
      plasterCtx.fillRect(x, y, s, s);
      const bv = Math.round(108 + rng() * 54);
      plasterBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      plasterBCtx.fillRect(x, y, s, s);
    }
    // Seamless broad trowel & subtle roller variation
    for (let i = 0; i < 72; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const rad = 24 + rng() * 68;
      const isLight = rng() > 0.5;
      for (const ox of [-512, 0, 512]) {
        for (const oy of [-512, 0, 512]) {
          const px = x + ox;
          const py = y + oy;
          if (px + rad < 0 || px - rad > 512 || py + rad < 0 || py - rad > 512) continue;
          const grad = plasterCtx.createRadialGradient(px, py, 2, px, py, rad);
          grad.addColorStop(0, isLight ? 'rgba(255,255,255,0.055)' : 'rgba(155,150,140,0.05)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          plasterCtx.fillStyle = grad;
          plasterCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

          const rg = plasterRCtx.createRadialGradient(px, py, 2, px, py, rad);
          rg.addColorStop(0, isLight ? 'rgba(202,202,202,0.16)' : 'rgba(240,240,240,0.16)');
          rg.addColorStop(1, 'rgba(220,220,220,0)');
          plasterRCtx.fillStyle = rg;
          plasterRCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        }
      }
    }
    // Faint crisp plaster hair-drip grain
    for (let i = 0; i < 20; i++) {
      const sx = rng() * 512;
      plasterCtx.fillStyle = 'rgba(130,126,118,0.032)';
      plasterCtx.fillRect(sx, 0, 2 + rng() * 4, 512);
    }
  }
  const plasterMap = track(configureTexture(plasterC, true, aniso, true));
  const plasterBump = track(configureTexture(plasterBC, false, aniso, true));
  const plasterNormal = track(heightToNormalMap(plasterBC, 0.9, aniso, true));
  const plasterRough = track(configureTexture(plasterRC, false, aniso, true));

  // 3. Warm Golden-Ochre Skybridge Fascia (Photo 1 & 3)
  const [ochreC, ochreCtx] = makeCanvas(512, 256);
  {
    const rng = mulberry32(3311);
    const grad = ochreCtx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#dc9552');
    grad.addColorStop(0.5, '#e8a463');
    grad.addColorStop(1, '#d98f4d');
    ochreCtx.fillStyle = grad;
    ochreCtx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 3800; i++) {
      ochreCtx.fillStyle = rng() > 0.5 ? 'rgba(255,230,195,0.08)' : 'rgba(120,58,20,0.08)';
      ochreCtx.fillRect(rng() * 512, rng() * 256, 3, 2);
    }
    // Subtle vertical cladding seams with bevel highlight
    for (let x = 64; x < 512; x += 64) {
      ochreCtx.fillStyle = 'rgba(120,60,22,0.22)';
      ochreCtx.fillRect(x, 0, 2, 256);
      ochreCtx.fillStyle = 'rgba(255,230,195,0.16)';
      ochreCtx.fillRect(x + 2, 0, 1.5, 256);
    }
  }
  const ochreMap = track(configureTexture(ochreC, true, aniso, true));

  // 4. Terracotta Brick Fascia for Expanded 2-tier Skybridge (Photo 2)
  const [bfC, bfCtx] = makeCanvas(512, 128);
  const [bfBC, bfBCtx] = makeCanvas(512, 128);
  {
    const rng = mulberry32(4412);
    bfCtx.fillStyle = '#bc7350';
    bfCtx.fillRect(0, 0, 512, 128);
    bfBCtx.fillStyle = '#383838';
    bfBCtx.fillRect(0, 0, 512, 128);
    const rh = 128 / 6;
    const cw = 512 / 12;
    for (let r = 0; r < 6; r++) {
      const y = r * rh;
      bfCtx.fillStyle = 'rgba(232,222,210,0.34)';
      bfCtx.fillRect(0, y, 512, 2);
      for (let c = -1; c <= 12; c++) {
        const x = (c + (r % 2) * 0.5) * cw;
        const j = (rng() - 0.5) * 18;
        bfCtx.fillStyle = `rgb(${Math.round(188 + j)},${Math.round(115 + j * 0.65)},${Math.round(80 + j * 0.5)})`;
        bfCtx.fillRect(x + 1, y + 2, cw - 2.5, rh - 3);
        const bv = Math.round(185 + rng() * 50);
        bfBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bfBCtx.fillRect(x + 1, y + 2, cw - 2.5, rh - 3);
      }
    }
  }
  const brickFasciaMap = track(configureTexture(bfC, true, aniso, true));
  const brickFasciaBump = track(configureTexture(bfBC, false, aniso, true));

  // 5. Natural Sunlit Bangladeshi Cantonment Grass (albedo + bump + normal; macro stripes handled in world-space shader)
  const [grassC, grassCtx] = makeCanvas(512, 512);
  const [grassBC, grassBCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(5050);
    grassCtx.fillStyle = '#509022';
    grassCtx.fillRect(0, 0, 512, 512);
    grassBCtx.fillStyle = '#808080';
    grassBCtx.fillRect(0, 0, 512, 512);

    // Seamless subtle micro mottling (no hard repeating grid)
    for (let i = 0; i < 160; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const rad = 16 + rng() * 48;
      const tone = rng();
      const col =
        tone < 0.45
          ? 'rgba(46,98,16,0.14)'
          : tone < 0.85
            ? 'rgba(112,172,38,0.13)'
            : 'rgba(138,162,54,0.10)';
      for (const ox of [-512, 0, 512]) {
        for (const oy of [-512, 0, 512]) {
          const px = x + ox;
          const py = y + oy;
          if (px + rad < 0 || px - rad > 512 || py + rad < 0 || py - rad > 512) continue;
          const g = grassCtx.createRadialGradient(px, py, 1, px, py, rad);
          g.addColorStop(0, col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          grassCtx.fillStyle = g;
          grassCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
        }
      }
    }
    // Dense crisp angled blades + tiny dry-straw & clover flecks
    for (let i = 0; i < 20000; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const pick = rng();
      grassCtx.fillStyle =
        pick < 0.34
          ? 'rgba(34,78,12,0.38)'
          : pick < 0.72
            ? 'rgba(104,166,34,0.34)'
            : pick < 0.95
              ? 'rgba(148,194,62,0.24)'
              : 'rgba(176,164,86,0.22)'; // subtle sun-dried blade fleck
      const bw = 1.2 + rng() * 0.9;
      const bh = 2.0 + rng() * 3.8;
      grassCtx.fillRect(x, y, bw, bh);
      const bv = Math.round(58 + rng() * 165);
      grassBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      grassBCtx.fillRect(x, y, 1.5, 3);
    }
  }
  const grassMap = track(configureTexture(grassC, true, aniso, true));
  grassMap.repeat.set(34, 34);
  const grassBump = track(configureTexture(grassBC, false, aniso, true));
  grassBump.repeat.set(34, 34);
  const grassNormal = track(heightToNormalMap(grassBC, 1.0, aniso, true));
  grassNormal.repeat.set(34, 34);

  // 6. Courtyard Terrazzo Grid Tiles (albedo + normal + roughness)
  const [courtC, courtCtx] = makeCanvas(512, 512);
  const [courtBC, courtBCtx] = makeCanvas(512, 512);
  const [courtRC, courtRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(6012);
    courtCtx.fillStyle = '#9c968c';
    courtCtx.fillRect(0, 0, 512, 512);
    courtBCtx.fillStyle = '#363636';
    courtBCtx.fillRect(0, 0, 512, 512);
    courtRCtx.fillStyle = '#e8e8e8';
    courtRCtx.fillRect(0, 0, 512, 512);
    const cells = 8;
    const step = 512 / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const delta = (r + c) % 2 === 0 ? 6 : -6;
        const j = Math.round((rng() - 0.5) * 7);
        const x = c * step + 1.5;
        const y = r * step + 1.5;
        const sz = step - 3;
        courtCtx.fillStyle = `rgb(${216 + delta + j},${211 + delta + j},${201 + delta + j})`;
        courtCtx.fillRect(x, y, sz, sz);
        // Subtle bevel lip
        courtCtx.fillStyle = 'rgba(255,253,248,0.22)';
        courtCtx.fillRect(x, y, sz, 1.5);
        courtCtx.fillStyle = 'rgba(90,84,74,0.12)';
        courtCtx.fillRect(x, y + sz - 1.5, sz, 1.5);

        const bv = Math.round(205 + (rng() - 0.5) * 18);
        courtBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        courtBCtx.fillRect(x, y, sz, sz);
        const rv = Math.round(142 + (rng() - 0.5) * 28);
        courtRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        courtRCtx.fillRect(x, y, sz, sz);
      }
    }
    for (let i = 0; i < 4800; i++) {
      const p = rng();
      courtCtx.fillStyle =
        p < 0.35
          ? 'rgba(84,78,70,0.13)'
          : p < 0.72
            ? 'rgba(255,252,245,0.16)'
            : 'rgba(156,136,108,0.12)';
      const s = 1 + rng() * 2.2;
      courtCtx.fillRect(rng() * 512, rng() * 512, s, s);
    }
  }
  const courtyardMap = track(configureTexture(courtC, true, aniso, true));
  courtyardMap.repeat.set(4, 6);
  const courtyardNormal = track(heightToNormalMap(courtBC, 1.35, aniso, true));
  courtyardNormal.repeat.set(4, 6);
  const courtyardRough = track(configureTexture(courtRC, false, aniso, true));
  courtyardRough.repeat.set(4, 6);

  // 7. Concrete Walkway Pavement (albedo + normal + roughness)
  const [concC, concCtx] = makeCanvas(512, 512);
  const [concBC, concBCtx] = makeCanvas(512, 512);
  const [concRC, concRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(7019);
    concCtx.fillStyle = '#92908a';
    concCtx.fillRect(0, 0, 512, 512);
    concBCtx.fillStyle = '#2e2e2e';
    concBCtx.fillRect(0, 0, 512, 512);
    concRCtx.fillStyle = '#ececec';
    concRCtx.fillRect(0, 0, 512, 512);
    const step = 128;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const j = Math.round((rng() - 0.5) * 10);
        const x = c * step + 2;
        const y = r * step + 2;
        const sz = step - 4;
        concCtx.fillStyle = `rgb(${200 + j},${198 + j},${192 + j})`;
        concCtx.fillRect(x, y, sz, sz);
        // Chamfered edge tint
        concCtx.strokeStyle = 'rgba(255,253,248,0.16)';
        concCtx.lineWidth = 1.5;
        concCtx.strokeRect(x + 1, y + 1, sz - 2, sz - 2);
        const bv = Math.round(196 + (rng() - 0.5) * 14);
        concBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        concBCtx.fillRect(x, y, sz, sz);
        const rv = Math.round(212 + (rng() - 0.5) * 20);
        concRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        concRCtx.fillRect(x, y, sz, sz);
      }
    }
    for (let i = 0; i < 8500; i++) {
      const gx = rng() * 512;
      const gy = rng() * 512;
      const light = rng() > 0.5;
      concCtx.fillStyle = light ? 'rgba(255,255,255,0.09)' : 'rgba(65,65,62,0.095)';
      concCtx.fillRect(gx, gy, 1.8, 1.8);
      concBCtx.fillStyle = light ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      concBCtx.fillRect(gx, gy, 1.8, 1.8);
    }
  }
  const concreteMap = track(configureTexture(concC, true, aniso, true));
  const concreteNormal = track(heightToNormalMap(concBC, 1.4, aniso, true));
  const concreteRough = track(configureTexture(concRC, false, aniso, true));

  // 8. Flat Roof Terrace Waterproofing Grid (albedo + normal + roughness)
  const [roofC, roofCtx] = makeCanvas(512, 512);
  const [roofBC, roofBCtx] = makeCanvas(512, 512);
  const [roofRC, roofRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(8011);
    roofCtx.fillStyle = '#8b877f';
    roofCtx.fillRect(0, 0, 512, 512);
    roofBCtx.fillStyle = '#404040';
    roofBCtx.fillRect(0, 0, 512, 512);
    roofRCtx.fillStyle = '#eaeaea';
    roofRCtx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const j = Math.round((rng() - 0.5) * 9);
        const x = c * 64 + 1.5;
        const y = r * 64 + 1.5;
        roofCtx.fillStyle = `rgb(${188 + j},${184 + j},${176 + j})`;
        roofCtx.fillRect(x, y, 61, 61);
        const bv = Math.round(192 + (rng() - 0.5) * 16);
        roofBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        roofBCtx.fillRect(x, y, 61, 61);
        const rv = Math.round(218 + (rng() - 0.5) * 18);
        roofRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        roofRCtx.fillRect(x, y, 61, 61);
      }
    }
    // Subtle rainwater weathering stains
    for (let i = 0; i < 36; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const rad = 20 + rng() * 56;
      const g = roofCtx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, rng() > 0.35 ? 'rgba(92,88,78,0.12)' : 'rgba(68,82,58,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      roofCtx.fillStyle = g;
      roofCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 5500; i++) {
      roofCtx.fillStyle = rng() > 0.5 ? 'rgba(245,242,235,0.08)' : 'rgba(65,62,56,0.095)';
      roofCtx.fillRect(rng() * 512, rng() * 512, 2.5, 2.5);
    }
  }
  const roofMap = track(configureTexture(roofC, true, aniso, true));
  const roofNormal = track(heightToNormalMap(roofBC, 1.1, aniso, true));
  const roofRough = track(configureTexture(roofRC, false, aniso, true));

  // 9. Exterior Cantonment Asphalt Road (albedo + normal)
  const [aspC, aspCtx] = makeCanvas(256, 256);
  const [aspBC, aspBCtx] = makeCanvas(256, 256);
  {
    const rng = mulberry32(9001);
    aspCtx.fillStyle = '#444950';
    aspCtx.fillRect(0, 0, 256, 256);
    aspBCtx.fillStyle = '#808080';
    aspBCtx.fillRect(0, 0, 256, 256);
    // Faint longitudinal tire-wear tracks (U runs along road length)
    for (const ty of [52, 86, 170, 204]) {
      const tg = aspCtx.createLinearGradient(0, ty - 14, 0, ty + 14);
      tg.addColorStop(0, 'rgba(0,0,0,0)');
      tg.addColorStop(0.5, 'rgba(28,32,36,0.22)');
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      aspCtx.fillStyle = tg;
      aspCtx.fillRect(0, ty - 14, 256, 28);
    }
    for (let i = 0; i < 7500; i++) {
      const gx = rng() * 256;
      const gy = rng() * 256;
      const v = Math.round(48 + rng() * 58);
      aspCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      aspCtx.fillRect(gx, gy, 1.5, 1.5);
      const bv = Math.round(65 + rng() * 140);
      aspBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      aspBCtx.fillRect(gx, gy, 1.5, 1.5);
    }
  }
  const asphaltMap = track(configureTexture(aspC, true, aniso, true));
  asphaltMap.repeat.set(16, 2);
  const asphaltNormal = track(heightToNormalMap(aspBC, 1.25, aniso, true));
  asphaltNormal.repeat.set(16, 2);

  // 10. Trimmed Boxwood Hedge Foliage (albedo + bump + normal)
  const [hedgeC, hedgeCtx] = makeCanvas(256, 256);
  const [hedgeBC, hedgeBCtx] = makeCanvas(256, 256);
  {
    const rng = mulberry32(1122);
    hedgeCtx.fillStyle = '#1b3d14';
    hedgeCtx.fillRect(0, 0, 256, 256);
    hedgeBCtx.fillStyle = '#2e2e2e';
    hedgeBCtx.fillRect(0, 0, 256, 256);
    const greens = ['#1f4a17', '#295b1e', '#346d26', '#43802f', '#163310', '#508f36', '#5c9c3d'];
    for (let i = 0; i < 3200; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const rx = 2.0 + rng() * 4.2;
      const ry = 1.4 + rng() * 2.8;
      const ang = rng() * Math.PI;
      hedgeCtx.fillStyle = greens[Math.floor(rng() * greens.length)];
      hedgeCtx.beginPath();
      hedgeCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
      hedgeCtx.fill();
      const bv = Math.round(75 + rng() * 175);
      hedgeBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      hedgeBCtx.beginPath();
      hedgeBCtx.ellipse(x, y, rx, ry, ang, 0, Math.PI * 2);
      hedgeBCtx.fill();
    }
  }
  const hedgeMap = track(configureTexture(hedgeC, true, aniso, true));
  const hedgeBump = track(configureTexture(hedgeBC, false, aniso, true));
  const hedgeNormal = track(heightToNormalMap(hedgeBC, 1.8, aniso, true));

  // 10b. Neutral-Bright Dappled Leafy Tree Canopy (tinted per-instance via InstancedMesh.setColorAt)
  const [folC, folCtx] = makeCanvas(256, 256);
  const [folBC, folBCtx] = makeCanvas(256, 256);
  {
    const rng = mulberry32(1099);
    folCtx.fillStyle = '#7e8f76';
    folCtx.fillRect(0, 0, 256, 256);
    folBCtx.fillStyle = '#282828';
    folBCtx.fillRect(0, 0, 256, 256);
    const tones = ['#92a688', '#a8bc9c', '#bfd1b2', '#d6e4c9', '#e8f1de', '#f4f8ee', '#829579'];
    for (let i = 0; i < 2200; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const rx = 3.2 + rng() * 5.8;
      const ry = 1.8 + rng() * 3.4;
      const ang = rng() * Math.PI;
      const toneIdx = Math.floor(rng() * tones.length);
      for (const ox of [-256, 0, 256]) {
        for (const oy of [-256, 0, 256]) {
          const px = x + ox;
          const py = y + oy;
          if (px + rx < 0 || px - rx > 256 || py + rx < 0 || py - rx > 256) continue;
          folCtx.fillStyle = tones[toneIdx];
          folCtx.beginPath();
          folCtx.ellipse(px, py, rx, ry, ang, 0, Math.PI * 2);
          folCtx.fill();
          const bv = Math.round(70 + (toneIdx / tones.length) * 175);
          folBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
          folBCtx.beginPath();
          folBCtx.ellipse(px, py, rx, ry, ang, 0, Math.PI * 2);
          folBCtx.fill();
        }
      }
    }
  }
  const foliageMap = track(configureTexture(folC, true, aniso, true));
  foliageMap.repeat.set(2, 2);
  const foliageNormal = track(heightToNormalMap(folBC, 1.9, aniso, true));
  foliageNormal.repeat.set(2, 2);

  // 11. Architectural Window Glass (512x512) + Interior Depth, Blinds, Reflections & Evening Emissive
  const [winC, winCtx] = makeCanvas(512, 512);
  const [winEC, winECtx] = makeCanvas(512, 512);
  {
    const grad = winCtx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#192630');
    grad.addColorStop(0.28, '#263a47');
    grad.addColorStop(0.68, '#1b2a34');
    grad.addColorStop(1, '#111a20');
    winCtx.fillStyle = grad;
    winCtx.fillRect(0, 0, 512, 512);

    // Subtle interior classroom ceiling, back wall & lower desk silhouette
    winCtx.fillStyle = 'rgba(222,218,204,0.14)';
    winCtx.fillRect(16, 20, 480, 96);
    winCtx.fillStyle = 'rgba(180,176,164,0.08)';
    winCtx.fillRect(16, 116, 480, 220);
    // Faint warm chalk/wood interior desk band
    winCtx.fillStyle = 'rgba(72,48,30,0.16)';
    winCtx.fillRect(28, 372, 456, 44);
    // Twin faint fluorescent tube-light strips inside ceiling
    winCtx.fillStyle = 'rgba(245,250,255,0.28)';
    winCtx.fillRect(68, 42, 164, 10);
    winCtx.fillRect(280, 42, 164, 10);

    // Subtle partially lowered venetian blind slats across upper 18%
    winCtx.fillStyle = 'rgba(210,218,224,0.16)';
    for (let y = 8; y < 92; y += 11) {
      winCtx.fillRect(10, y, 492, 6);
    }

    // Diagonal sky-and-cloud architectural glass reflection glaze
    const ref = winCtx.createLinearGradient(0, 0, 512, 512);
    ref.addColorStop(0, 'rgba(182,224,255,0.28)');
    ref.addColorStop(0.24, 'rgba(170,215,250,0.09)');
    ref.addColorStop(0.46, 'rgba(255,255,255,0.0)');
    ref.addColorStop(0.62, 'rgba(235,248,255,0.16)');
    ref.addColorStop(0.76, 'rgba(165,212,248,0.10)');
    ref.addColorStop(1, 'rgba(120,165,130,0.08)'); // faint lawn bounce
    winCtx.fillStyle = ref;
    winCtx.fillRect(0, 0, 512, 512);

    // Crisp horizontal MS safety grille bars + faint vertical tie rods
    winCtx.fillStyle = 'rgba(18,24,28,0.34)';
    for (let y = 64; y < 512; y += 64) {
      winCtx.fillRect(0, y, 512, 3.5);
    }
    winCtx.fillStyle = 'rgba(18,24,28,0.20)';
    for (const x of [128, 256, 384]) {
      winCtx.fillRect(x - 1, 0, 2.5, 512);
    }

    // Dark rubber gasket / inner frame AO border
    winCtx.strokeStyle = 'rgba(8,12,16,0.48)';
    winCtx.lineWidth = 14;
    winCtx.strokeRect(7, 7, 498, 498);

    // Warm evening classroom glow mask
    const eg = winECtx.createLinearGradient(0, 0, 0, 512);
    eg.addColorStop(0, '#fff4d4');
    eg.addColorStop(0.45, '#ffd48a');
    eg.addColorStop(1, '#9c6a2e');
    winECtx.fillStyle = eg;
    winECtx.fillRect(0, 0, 512, 512);
    // Brighter upper tube glows
    winECtx.fillStyle = '#fff9eb';
    winECtx.fillRect(68, 42, 164, 14);
    winECtx.fillRect(280, 42, 164, 14);
    // Blinds & grille silhouettes in evening glow
    winECtx.fillStyle = 'rgba(32,24,14,0.52)';
    for (let y = 8; y < 92; y += 11) {
      winECtx.fillRect(0, y, 512, 5);
    }
    winECtx.fillStyle = '#1c150e';
    for (let y = 64; y < 512; y += 64) {
      winECtx.fillRect(0, y, 512, 4);
    }
    for (const x of [128, 256, 384]) {
      winECtx.fillRect(x - 1, 0, 2.5, 512);
    }
  }
  const windowMap = track(configureTexture(winC, true, aniso, false));
  const windowEmissive = track(configureTexture(winEC, true, aniso, false));

  // 11b. Monocrystalline Photovoltaic Solar Panel Grid
  const [solC, solCtx] = makeCanvas(256, 256);
  {
    const rng = mulberry32(1188);
    solCtx.fillStyle = '#d6dce2'; // anodized aluminum frame border
    solCtx.fillRect(0, 0, 256, 256);
    solCtx.fillStyle = '#0f2140';
    solCtx.fillRect(6, 6, 244, 244);
    const cols = 6;
    const rows = 6;
    const cw = 244 / cols;
    const ch = 244 / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 6 + c * cw + 1.5;
        const y = 6 + r * ch + 1.5;
        const j = Math.round((rng() - 0.5) * 14);
        solCtx.fillStyle = `rgb(${20 + j},${44 + j},${88 + j})`;
        solCtx.fillRect(x, y, cw - 3, ch - 3);
        // Fine silver micro-fingers
        solCtx.fillStyle = 'rgba(195,215,240,0.16)';
        for (let fy = y + 4; fy < y + ch - 4; fy += 5) {
          solCtx.fillRect(x, fy, cw - 3, 0.8);
        }
        // Twin vertical silver busbars
        solCtx.fillStyle = 'rgba(220,232,248,0.48)';
        solCtx.fillRect(x + cw * 0.28, y, 1.2, ch - 3);
        solCtx.fillRect(x + cw * 0.68, y, 1.2, ch - 3);
      }
    }
    // Bright white/silver inter-cell corner diamonds
    solCtx.fillStyle = 'rgba(232,238,244,0.82)';
    for (let r = 1; r < rows; r++) {
      for (let c = 1; c < cols; c++) {
        const dx = 6 + c * cw;
        const dy = 6 + r * ch;
        solCtx.beginPath();
        solCtx.moveTo(dx, dy - 3.5);
        solCtx.lineTo(dx + 3.5, dy);
        solCtx.lineTo(dx, dy + 3.5);
        solCtx.lineTo(dx - 3.5, dy);
        solCtx.closePath();
        solCtx.fill();
      }
    }
  }
  const solarPanelMap = track(configureTexture(solC, true, aniso, false));

  // 11c. Horizontal Corrugated Rib Bump for Rooftop Water Tanks
  const [wtC, wtCtx] = makeCanvas(64, 128);
  {
    wtCtx.fillStyle = '#808080';
    wtCtx.fillRect(0, 0, 64, 128);
    for (let y = 18; y < 112; y += 16) {
      const g = wtCtx.createLinearGradient(0, y, 0, y + 10);
      g.addColorStop(0, '#505050');
      g.addColorStop(0.5, '#f0f0f0');
      g.addColorStop(1, '#505050');
      wtCtx.fillStyle = g;
      wtCtx.fillRect(0, y, 64, 10);
    }
  }
  const waterTankBump = track(configureTexture(wtC, false, 2, true));

  // 12. Official Raised Architectural Nameplate (Classic Photo 3 & Expanded Photo 2)
  const drawSign = (
    bgColor: string | null,
    borderColor: string,
    textColor: string,
    shadowAlpha: number,
  ): [THREE.CanvasTexture, THREE.CanvasTexture] => {
    const [c, ctx] = makeCanvas(1024, 688);
    const [bc, bctx] = makeCanvas(1024, 688);
    const rng = mulberry32(777);

    if (bgColor !== null) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, 1024, 688);
      // Subtle plaster grain on sign panel
      for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(40,40,40,0.04)';
        ctx.fillRect(rng() * 1024, rng() * 688, 3, 3);
      }
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, 1019, 683);
    }

    bctx.fillStyle = '#555555';
    bctx.fillRect(0, 0, 1024, 688);

    const lines = [
      'GAZIPUR',
      'CANTONMENT',
      'PUBLIC',
      'SCHOOL',
      'AND',
      'COLLEGE',
    ];

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '800 84px "Plus Jakarta Sans", Arial, Helvetica, sans-serif';
    bctx.textAlign = 'left';
    bctx.textBaseline = 'top';
    bctx.font = '800 84px "Plus Jakarta Sans", Arial, Helvetica, sans-serif';

    const startX = 48;
    const startY = 38;
    const lineH = 103;

    lines.forEach((line, idx) => {
      const y = startY + idx * lineH;
      // Fit CANTONMENT cleanly inside 920px width
      const maxW = 924;
      ctx.save();
      ctx.shadowColor = `rgba(20, 26, 32, ${shadowAlpha})`;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 6;
      ctx.shadowBlur = 3;
      ctx.fillStyle = textColor;
      ctx.fillText(line, startX, y, maxW);
      ctx.restore();

      // Crisp bevel highlight on raised lettering
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fillText(line, startX, y, maxW);

      bctx.fillStyle = '#f8f8f8';
      bctx.fillText(line, startX, y, maxW);
    });

    return [
      track(configureTexture(c, true, aniso, false)),
      track(configureTexture(bc, false, aniso, false)),
    ];
  };

  const [signClassicMap, signClassicBump] = drawSign(
    '#b8b7b2',
    'rgba(120,118,112,0.45)',
    '#f9f9f7',
    0.58,
  );
  const [signExpandedMap] = drawSign(
    null,
    'transparent',
    '#ffffff',
    0.64,
  );

  // 13. Subtle Vertical Banner on Brick Block (matches Photo 1)
  const [banC, banCtx] = makeCanvas(192, 512);
  {
    const g = banCtx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#133d2b');
    g.addColorStop(0.5, '#1d573d');
    g.addColorStop(1, '#103022');
    banCtx.fillStyle = g;
    banCtx.fillRect(0, 0, 192, 512);
    banCtx.strokeStyle = '#e6c66e';
    banCtx.lineWidth = 6;
    banCtx.strokeRect(10, 10, 172, 492);
    // Emblem circle
    banCtx.fillStyle = '#e6c66e';
    banCtx.beginPath();
    banCtx.arc(96, 86, 38, 0, Math.PI * 2);
    banCtx.fill();
    banCtx.fillStyle = '#133d2b';
    banCtx.beginPath();
    banCtx.arc(96, 86, 30, 0, Math.PI * 2);
    banCtx.fill();
    banCtx.fillStyle = '#ffffff';
    banCtx.font = '700 26px "Plus Jakarta Sans", Arial, sans-serif';
    banCtx.textAlign = 'center';
    banCtx.fillText('GPCPSC', 96, 176);
    banCtx.fillStyle = '#f3d98b';
    banCtx.fillRect(42, 196, 108, 3);
    banCtx.fillStyle = '#eef5f0';
    banCtx.font = '600 18px "Plus Jakarta Sans", Arial, sans-serif';
    banCtx.fillText('ESTD. 2017', 96, 232);
    banCtx.fillText('EDUCATION', 96, 300);
    banCtx.fillText('DISCIPLINE', 96, 336);
    banCtx.fillText('MORALITY', 96, 372);
    banCtx.fillStyle = '#e6c66e';
    banCtx.fillRect(54, 412, 84, 3);
    banCtx.fillStyle = '#dbeae0';
    banCtx.font = '600 15px "Plus Jakarta Sans", Arial, sans-serif';
    banCtx.fillText('BOF · GAZIPUR', 96, 448);
  }
  const bannerMap = track(configureTexture(banC, true, aniso, false));

  // 14. Bangladesh National Flag (official 10:6 ratio, crimson disc offset 9/20 toward hoist + woven hem & grommets)
  const [flagC, flagCtx] = makeCanvas(512, 308);
  {
    flagCtx.fillStyle = '#006a4e';
    flagCtx.fillRect(0, 0, 512, 308);
    flagCtx.fillStyle = '#f42a41';
    flagCtx.beginPath();
    flagCtx.arc(512 * 0.45, 154, 512 * 0.2, 0, Math.PI * 2);
    flagCtx.fill();
    // Fine woven cross-fabric grain
    for (let x = 0; x < 512; x += 4) {
      flagCtx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
      flagCtx.fillRect(x, 0, 2, 308);
    }
    for (let y = 0; y < 308; y += 4) {
      flagCtx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
      flagCtx.fillRect(0, y, 512, 1.5);
    }
    // Reinforced white-canvas hoist sleeve & stitched hem
    flagCtx.fillStyle = 'rgba(244,246,248,0.88)';
    flagCtx.fillRect(0, 0, 14, 308);
    flagCtx.strokeStyle = 'rgba(0,0,0,0.18)';
    flagCtx.lineWidth = 1.5;
    flagCtx.setLineDash([5, 4]);
    flagCtx.strokeRect(16, 6, 490, 296);
    flagCtx.setLineDash([]);
    for (const gy of [20, 288]) {
      flagCtx.fillStyle = '#94a3b8';
      flagCtx.beginPath();
      flagCtx.arc(7, gy, 4, 0, Math.PI * 2);
      flagCtx.fill();
    }
  }
  const flagMap = track(configureTexture(flagC, true, aniso, false));

  // 14b. GCPSC Institutional School Flag (pure white woven cloth + exact emblem from attached photo)
  const [sfC, sfCtx] = makeCanvas(1024, 640);
  const paintSchoolFlagBase = () => {
    sfCtx.fillStyle = '#f5f6f7';
    sfCtx.fillRect(0, 0, 1024, 640);
    // Subtle woven fabric grain (horizontal & vertical)
    for (let x = 0; x < 1024; x += 6) {
      sfCtx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.018)';
      sfCtx.fillRect(x, 0, 3, 640);
    }
    for (let y = 0; y < 640; y += 6) {
      sfCtx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.014)';
      sfCtx.fillRect(0, y, 1024, 2);
    }
    // Reinforced hoist header & fine stitched perimeter hem
    sfCtx.fillStyle = 'rgba(255,255,255,0.45)';
    sfCtx.fillRect(0, 0, 30, 640);
    sfCtx.strokeStyle = 'rgba(30,41,59,0.09)';
    sfCtx.lineWidth = 2;
    sfCtx.setLineDash([7, 5]);
    sfCtx.strokeRect(10, 10, 1004, 620);
    sfCtx.beginPath();
    sfCtx.moveTo(30, 10);
    sfCtx.lineTo(30, 630);
    sfCtx.stroke();
    sfCtx.setLineDash([]);
    // Top & bottom metallic hoist grommets
    for (const gy of [36, 604]) {
      sfCtx.fillStyle = '#94a3b8';
      sfCtx.beginPath();
      sfCtx.arc(16, gy, 7, 0, Math.PI * 2);
      sfCtx.fill();
      sfCtx.fillStyle = '#e2e8f0';
      sfCtx.beginPath();
      sfCtx.arc(16, gy, 3.5, 0, Math.PI * 2);
      sfCtx.fill();
    }
  };
  {
    paintSchoolFlagBase();
    // Clean initial crest silhouette while /assets/aistudio/image_68ba33dd.png decodes
    const cx = 524;
    const cy = 316;
    sfCtx.strokeStyle = '#008f39';
    sfCtx.lineWidth = 10;
    sfCtx.beginPath();
    sfCtx.arc(cx, cy, 168, 0, Math.PI * 2);
    sfCtx.stroke();
    sfCtx.fillStyle = '#0062a8';
    sfCtx.beginPath();
    sfCtx.arc(cx, cy, 152, 0, Math.PI * 2);
    sfCtx.fill();
    sfCtx.fillStyle = '#dbeafe';
    sfCtx.beginPath();
    sfCtx.arc(cx, cy, 108, 0, Math.PI * 2);
    sfCtx.fill();
    sfCtx.fillStyle = '#00923f';
    sfCtx.beginPath();
    sfCtx.arc(cx, cy + 128, 138, Math.PI * 1.18, Math.PI * 1.82);
    sfCtx.fill();
    sfCtx.fillStyle = '#d4a017';
    sfCtx.beginPath();
    sfCtx.arc(cx, cy - 18, 42, Math.PI, 0);
    sfCtx.fill();
    sfCtx.fillStyle = '#d62828';
    sfCtx.beginPath();
    sfCtx.arc(cx, cy - 18, 16, 0, Math.PI * 2);
    sfCtx.fill();
  }
  const schoolFlagMap = track(configureTexture(sfC, true, aniso, false));

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (disposed || img.naturalWidth < 100 || img.naturalHeight < 100) return;
      // Crop exact padded crest region from the user's 1248x832 school flag photo
      const scaleX = img.naturalWidth / 1248;
      const scaleY = img.naturalHeight / 832;
      const sx = Math.round(460 * scaleX);
      const sy = Math.round(229 * scaleY);
      const sw = Math.round(366 * scaleX);
      const sh = Math.round(400 * scaleY);

      const [tmpC, tmpCtx] = makeCanvas(sw, sh);
      tmpCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      try {
        const imgData = tmpCtx.getImageData(0, 0, sw, sh);
        const d = imgData.data;
        const total = sw * sh;
        const bg = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const isOuterCloth = (idx: number) => {
          const p = idx * 4;
          const r = d[p];
          const g = d[p + 1];
          const b = d[p + 2];
          const lum = (r + g + b) / 3;
          return lum >= 135 && g - r <= 18 && b - r <= 85;
        };

        const seed = (x: number, y: number) => {
          const idx = y * sw + x;
          if (!bg[idx] && isOuterCloth(idx)) {
            bg[idx] = 1;
            queue[tail++] = idx;
          }
        };
        for (let x = 0; x < sw; x++) {
          seed(x, 0);
          seed(x, sh - 1);
        }
        for (let y = 0; y < sh; y++) {
          seed(0, y);
          seed(sw - 1, y);
        }
        while (head < tail) {
          const idx = queue[head++];
          const x = idx % sw;
          const y = (idx - x) / sw;
          if (x + 1 < sw) seed(x + 1, y);
          if (x - 1 >= 0) seed(x - 1, y);
          if (y + 1 < sh) seed(x, y + 1);
          if (y - 1 >= 0) seed(x, y - 1);
        }

        // Remove shadowed outer cloth & gently lift interior white brightness to match crisp white flag
        for (let i = 0; i < total; i++) {
          const p = i * 4;
          if (bg[i]) {
            d[p + 3] = 0;
            continue;
          }
          const r = d[p];
          const g = d[p + 1];
          const b = d[p + 2];
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          if (sat < 22 && lum > 175) {
            const lift = 1 + ((lum - 175) / 80) * 0.14;
            d[p] = Math.min(255, Math.round(r * lift));
            d[p + 1] = Math.min(255, Math.round(g * lift));
            d[p + 2] = Math.min(255, Math.round(b * lift));
          }
          // Soft 1px edge feather on the outer border pixels for smooth anti-aliasing
          const x = i % sw;
          const y = (i - x) / sw;
          const touchesBg =
            (x > 0 && bg[i - 1]) ||
            (x + 1 < sw && bg[i + 1]) ||
            (y > 0 && bg[i - sw]) ||
            (y + 1 < sh && bg[i + sw]);
          if (touchesBg && lum > 145 && g - r < 42) {
            d[p + 3] = Math.max(40, Math.min(255, Math.round((235 - lum) * 3.0)));
          }
        }
        tmpCtx.putImageData(imgData, 0, 0);
      } catch {
        // Fallback if canvas pixel readback is restricted
      }

      paintSchoolFlagBase();
      // Gently de-foreshorten crest width (~4%) so the circular seal reads perfectly round on the flat 3D flag
      const dstH = 446;
      const dstW = Math.round(dstH * (sw / sh) * 1.045);
      const dstX = Math.round((1024 - dstW) * 0.5 + 10);
      const dstY = Math.round((640 - dstH) * 0.5);
      sfCtx.drawImage(tmpC, dstX, dstY, dstW, dstH);
      schoolFlagMap.needsUpdate = true;
      onAsyncLoad?.();
    };
    img.src = '/assets/aistudio/image_68ba33dd.png';
  }

  // 15. Teak Wood (doors & student benches — warped cathedral grain + normal + roughness)
  const [woodC, woodCtx] = makeCanvas(256, 256);
  const [woodBC, woodBCtx] = makeCanvas(256, 256);
  const [woodRC, woodRCtx] = makeCanvas(256, 256);
  {
    const rng = mulberry32(1501);
    woodCtx.fillStyle = '#6f4627';
    woodCtx.fillRect(0, 0, 256, 256);
    woodBCtx.fillStyle = '#888888';
    woodBCtx.fillRect(0, 0, 256, 256);
    woodRCtx.fillStyle = '#a0a0a0';
    woodRCtx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 1) {
      const wave = Math.sin((y / 256) * Math.PI * 10) * 0.5 + Math.sin((y / 256) * Math.PI * 24 + 1.1) * 0.5;
      const dark = wave * 0.5 + 0.5;
      const r = Math.round(92 + dark * 48 + (rng() - 0.5) * 8);
      const g = Math.round(54 + dark * 34 + (rng() - 0.5) * 6);
      const b = Math.round(28 + dark * 19 + (rng() - 0.5) * 4);
      woodCtx.fillStyle = `rgb(${r},${g},${b})`;
      woodCtx.fillRect(0, y, 256, 1);
      const bv = Math.round(105 + dark * 52 + (rng() - 0.5) * 18);
      woodBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      woodBCtx.fillRect(0, y, 256, 1);
      const rv = Math.round(132 + (1 - dark) * 38);
      woodRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      woodRCtx.fillRect(0, y, 256, 1);
    }
    // Fine open-pore wood streaks
    for (let i = 0; i < 650; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const len = 8 + rng() * 34;
      woodCtx.fillStyle = rng() > 0.35 ? 'rgba(34,16,6,0.22)' : 'rgba(176,120,68,0.14)';
      woodCtx.fillRect(x, y, len, 1);
      woodBCtx.fillStyle = 'rgba(40,40,40,0.32)';
      woodBCtx.fillRect(x, y, len, 1);
    }
    // Subtle dark heartwood knot
    woodCtx.fillStyle = 'rgba(42,20,8,0.28)';
    woodCtx.beginPath();
    woodCtx.ellipse(164, 92, 16, 4.5, 0.08, 0, Math.PI * 2);
    woodCtx.fill();
  }
  const woodMap = track(configureTexture(woodC, true, aniso, true));
  const woodNormal = track(heightToNormalMap(woodBC, 1.25, aniso, true));
  const woodRough = track(configureTexture(woodRC, false, aniso, true));

  // 16. Tree Bark (deep interwoven vertical fissures + subtle lichen + normal)
  const [barkC, barkCtx] = makeCanvas(128, 256);
  const [barkBC, barkBCtx] = makeCanvas(128, 256);
  {
    const rng = mulberry32(1602);
    barkCtx.fillStyle = '#4c392a';
    barkCtx.fillRect(0, 0, 128, 256);
    barkBCtx.fillStyle = '#555555';
    barkBCtx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 190; i++) {
      const x = rng() * 128;
      const y = rng() * 256;
      const w = 1.8 + rng() * 3.8;
      const h = 28 + rng() * 96;
      const ridge = rng() > 0.42;
      barkCtx.fillStyle = ridge ? 'rgba(104,84,64,0.36)' : 'rgba(24,15,9,0.52)';
      barkCtx.fillRect(x, y, w, h);
      const bv = ridge ? Math.round(160 + rng() * 75) : Math.round(20 + rng() * 45);
      barkBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      barkBCtx.fillRect(x, y, w, h);
    }
    // Faint pale grey-green tropical bark moss/lichen specks
    for (let i = 0; i < 45; i++) {
      barkCtx.fillStyle = 'rgba(108,122,88,0.16)';
      barkCtx.beginPath();
      barkCtx.ellipse(rng() * 128, rng() * 256, 2 + rng() * 4, 4 + rng() * 9, 0, 0, Math.PI * 2);
      barkCtx.fill();
    }
  }
  const barkMap = track(configureTexture(barkC, true, aniso, true));
  const barkNormal = track(heightToNormalMap(barkBC, 2.2, aniso, true));

  const addChalkDustPatina = (ctx: CanvasRenderingContext2D, seed: number) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < 24; i++) {
      const x = 30 + rng() * 452;
      const y = 30 + rng() * 196;
      const rad = 28 + rng() * 68;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(235,244,235,0.065)');
      g.addColorStop(1, 'rgba(235,244,235,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // Soft powdery chalk smudge near bottom tray
    const bg = ctx.createLinearGradient(0, 212, 0, 252);
    bg.addColorStop(0, 'rgba(240,245,238,0)');
    bg.addColorStop(1, 'rgba(240,245,238,0.12)');
    ctx.fillStyle = bg;
    ctx.fillRect(10, 212, 492, 40);
  };

  // 17. Classroom Greenboard
  const [boardC, boardCtx] = makeCanvas(512, 256);
  {
    boardCtx.fillStyle = '#1b4a33';
    boardCtx.fillRect(0, 0, 512, 256);
    addChalkDustPatina(boardCtx, 1701);
    boardCtx.strokeStyle = 'rgba(255,255,255,0.14)';
    boardCtx.lineWidth = 4;
    boardCtx.strokeRect(8, 8, 496, 240);
    boardCtx.fillStyle = 'rgba(245,248,242,0.9)';
    boardCtx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif';
    boardCtx.fillText('GPCPSC  ·  Mathematics', 28, 44);
    boardCtx.fillStyle = 'rgba(245,248,242,0.45)';
    boardCtx.fillRect(28, 56, 224, 2);
    boardCtx.fillStyle = 'rgba(245,248,242,0.84)';
    boardCtx.font = '400 19px "Plus Jakarta Sans", Arial, sans-serif';
    boardCtx.fillText('a² + b² = c²', 34, 108);
    boardCtx.fillText('sin²θ + cos²θ = 1', 34, 148);
    boardCtx.fillText('Area = ½ × b × h', 34, 188);
    // Chalk right triangle with right-angle marker & labels
    boardCtx.strokeStyle = 'rgba(245,248,242,0.82)';
    boardCtx.lineWidth = 2.5;
    boardCtx.beginPath();
    boardCtx.moveTo(320, 195);
    boardCtx.lineTo(445, 195);
    boardCtx.lineTo(445, 95);
    boardCtx.closePath();
    boardCtx.stroke();
    boardCtx.strokeStyle = 'rgba(243,217,139,0.78)';
    boardCtx.lineWidth = 1.8;
    boardCtx.strokeRect(431, 181, 14, 14);
  }
  const boardMap = track(configureTexture(boardC, true, aniso, false));

  // 17b. College Lecture Hall Greenboard (Physics & Calculus notes)
  const [cbC, cbCtx] = makeCanvas(512, 256);
  {
    cbCtx.fillStyle = '#194530';
    cbCtx.fillRect(0, 0, 512, 256);
    addChalkDustPatina(cbCtx, 1702);
    cbCtx.strokeStyle = 'rgba(255,255,255,0.14)';
    cbCtx.lineWidth = 4;
    cbCtx.strokeRect(8, 8, 496, 240);
    cbCtx.fillStyle = 'rgba(245,248,242,0.9)';
    cbCtx.font = '600 22px "Plus Jakarta Sans", Arial, sans-serif';
    cbCtx.fillText('GPCPSC College  ·  Physics', 28, 44);
    cbCtx.fillStyle = 'rgba(245,248,242,0.45)';
    cbCtx.fillRect(28, 56, 260, 2);
    cbCtx.fillStyle = 'rgba(245,248,242,0.84)';
    cbCtx.font = '400 19px "Plus Jakarta Sans", Arial, sans-serif';
    cbCtx.fillText('F = m · a', 34, 104);
    cbCtx.fillText('v² = u² + 2as', 34, 144);
    cbCtx.fillText('E = mc²   ·   P = W / t', 34, 184);
    // Crisp chalk wave curve
    cbCtx.strokeStyle = 'rgba(243,217,139,0.88)';
    cbCtx.lineWidth = 2.5;
    cbCtx.beginPath();
    for (let x = 0; x <= 140; x += 4) {
      const y = 148 - Math.sin((x / 140) * Math.PI * 2) * 34;
      if (x === 0) cbCtx.moveTo(320 + x, y);
      else cbCtx.lineTo(320 + x, y);
    }
    cbCtx.stroke();
    cbCtx.strokeStyle = 'rgba(245,248,242,0.45)';
    cbCtx.lineWidth = 1.5;
    cbCtx.beginPath();
    cbCtx.moveTo(312, 148);
    cbCtx.lineTo(468, 148);
    cbCtx.stroke();
  }
  const collegeBoardMap = track(configureTexture(cbC, true, aniso, false));

  // 18. Red & White Striped Canopy Umbrella (matches Photo 1)
  const [umbC, umbCtx] = makeCanvas(256, 64);
  {
    const stripes = 8;
    const sw = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      umbCtx.fillStyle = i % 2 === 0 ? '#f4f2ec' : '#c6352e';
      umbCtx.fillRect(i * sw, 0, sw, 64);
    }
  }
  const umbrellaMap = track(configureTexture(umbC, true, aniso, true));

  // 19. Soft Radial Contact Shadow
  const [csC, csCtx] = makeCanvas(256, 256);
  {
    const g = csCtx.createRadialGradient(128, 128, 10, 128, 128, 124);
    g.addColorStop(0, 'rgba(12, 26, 10, 0.55)');
    g.addColorStop(0.5, 'rgba(12, 26, 10, 0.24)');
    g.addColorStop(1, 'rgba(12, 26, 10, 0.0)');
    csCtx.fillStyle = g;
    csCtx.fillRect(0, 0, 256, 256);
  }
  const contactShadowMap = track(configureTexture(csC, true, 1, false));

  // 20. Soft Rectangular Edge AO Strip (along building bases)
  const [aoC, aoCtx] = makeCanvas(64, 256);
  {
    const g = aoCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(14, 24, 14, 0.42)');
    g.addColorStop(0.35, 'rgba(14, 24, 14, 0.14)');
    g.addColorStop(1, 'rgba(14, 24, 14, 0.0)');
    aoCtx.fillStyle = g;
    aoCtx.fillRect(0, 0, 64, 256);
  }
  const edgeAoMap = track(configureTexture(aoC, true, 1, false));

  // 20b. Soft Warm Radial Lamp Halo (evening mode streetlamps)
  const [lhC, lhCtx] = makeCanvas(128, 128);
  {
    const g = lhCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 224, 152, 0.72)');
    g.addColorStop(0.35, 'rgba(255, 198, 104, 0.28)');
    g.addColorStop(1, 'rgba(255, 180, 72, 0.0)');
    lhCtx.fillStyle = g;
    lhCtx.fillRect(0, 0, 128, 128);
  }
  const lampHaloMap = track(configureTexture(lhC, true, 1, false));

  // 21. Speckled Off-White Terrazzo / Ceramic Corridor Floor Tile (3x3 grid = 1.8m x 1.8m + normal + roughness)
  const [ctC, ctCtx] = makeCanvas(512, 512);
  const [ctBC, ctBCtx] = makeCanvas(512, 512);
  const [ctRC, ctRCtx] = makeCanvas(512, 512);
  {
    const rng = mulberry32(9021);
    ctCtx.fillStyle = '#aba69c';
    ctCtx.fillRect(0, 0, 512, 512);
    ctBCtx.fillStyle = '#323232';
    ctBCtx.fillRect(0, 0, 512, 512);
    ctRCtx.fillStyle = '#e8e8e8';
    ctRCtx.fillRect(0, 0, 512, 512);
    const cells = 3;
    const step = 512 / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const shade = (r + c) % 2 === 0 ? 1 : -4;
        const j = Math.round((rng() - 0.5) * 4);
        const x = c * step + 2;
        const y = r * step + 2;
        const sz = step - 4;
        ctCtx.fillStyle = `rgb(${229 + shade + j}, ${225 + shade + j}, ${215 + shade + j})`;
        ctCtx.fillRect(x, y, sz, sz);
        // Subtle bevel highlight
        ctCtx.fillStyle = 'rgba(255,254,250,0.28)';
        ctCtx.fillRect(x, y, sz, 2);
        const bv = Math.round(212 + (rng() - 0.5) * 10);
        ctBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        ctBCtx.fillRect(x, y, sz, sz);
        // Satin polished terrazzo tile face vs matte recessed grout
        const rv = Math.round(108 + (rng() - 0.5) * 20);
        ctRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        ctRCtx.fillRect(x, y, sz, sz);
      }
    }
    // Fine terrazzo marble speckles
    for (let i = 0; i < 5600; i++) {
      const p = rng();
      ctCtx.fillStyle =
        p < 0.4
          ? 'rgba(204, 201, 194, 0.36)'
          : p < 0.78
            ? 'rgba(148, 144, 136, 0.32)'
            : 'rgba(110, 108, 104, 0.24)';
      ctCtx.fillRect(rng() * 512, rng() * 512, 1 + rng() * 2.4, 1 + rng() * 2.4);
    }
  }
  const corridorTileMap = track(configureTexture(ctC, true, aniso, true));
  const corridorNormal = track(heightToNormalMap(ctBC, 1.35, aniso, true));
  const corridorRough = track(configureTexture(ctRC, false, aniso, true));

  // 22. Campus Glass-Fronted Notice Board (512x320, deep green felt + pinned white notices)
  const [nbC, nbCtx] = makeCanvas(512, 320);
  {
    nbCtx.fillStyle = '#183d2d';
    nbCtx.fillRect(0, 0, 512, 320);
    nbCtx.fillStyle = '#122f22';
    nbCtx.fillRect(0, 0, 512, 52);
    nbCtx.fillStyle = '#f2e8cf';
    nbCtx.textAlign = 'center';
    nbCtx.textBaseline = 'middle';
    nbCtx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
    nbCtx.fillText('GPCPSC  ·  NOTICE BOARD', 256, 27);
    const sheets = [
      { x: 26, y: 72, w: 102, h: 122, bg: '#faf8f2', pin: '#d64541' },
      { x: 146, y: 78, w: 112, h: 138, bg: '#fffdf7', pin: '#e0a938' },
      { x: 276, y: 70, w: 96, h: 112, bg: '#f5f1e1', pin: '#3b82f6' },
      { x: 388, y: 76, w: 98, h: 130, bg: '#faf8f2', pin: '#d64541' },
      { x: 34, y: 208, w: 98, h: 86, bg: '#fef3c7', pin: '#22c55e' },
      { x: 278, y: 198, w: 102, h: 94, bg: '#faf8f2', pin: '#e0a938' },
    ];
    for (const s of sheets) {
      nbCtx.fillStyle = 'rgba(0,0,0,0.22)';
      nbCtx.fillRect(s.x + 3, s.y + 4, s.w, s.h);
      nbCtx.fillStyle = s.bg;
      nbCtx.fillRect(s.x, s.y, s.w, s.h);
      nbCtx.fillStyle = '#1b4332';
      nbCtx.fillRect(s.x + 12, s.y + 18, s.w - 24, 5);
      nbCtx.fillStyle = '#94a3b8';
      for (let ly = 32; ly < s.h - 14; ly += 11) {
        nbCtx.fillRect(s.x + 12, s.y + ly, s.w - 24 - ((ly * 7) % 18), 3);
      }
      nbCtx.fillStyle = s.pin;
      nbCtx.beginPath();
      nbCtx.arc(s.x + s.w * 0.5, s.y + 8, 4.5, 0, Math.PI * 2);
      nbCtx.fill();
    }
  }
  const noticeBoardMap = track(configureTexture(nbC, true, aniso, false));

  // 23. Directional Stairwell Signs (320x112, crisp cantonment green & white)
  const makeDirSign = (dir: 'right' | 'left') => {
    const [sc, sctx] = makeCanvas(320, 112);
    sctx.fillStyle = '#1b4332';
    sctx.fillRect(0, 0, 320, 112);
    sctx.strokeStyle = '#e6c66e';
    sctx.lineWidth = 4;
    sctx.strokeRect(5, 5, 310, 102);
    // Crisp stepped-stair pictogram
    sctx.strokeStyle = '#ffffff';
    sctx.lineWidth = 5;
    sctx.beginPath();
    const ox = dir === 'right' ? 28 : 234;
    sctx.moveTo(ox, 78);
    sctx.lineTo(ox + 16, 78);
    sctx.lineTo(ox + 16, 62);
    sctx.lineTo(ox + 32, 62);
    sctx.lineTo(ox + 32, 46);
    sctx.lineTo(ox + 48, 46);
    sctx.lineTo(ox + 48, 30);
    sctx.lineTo(ox + 60, 30);
    sctx.stroke();
    sctx.fillStyle = '#ffffff';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.font = '700 26px "Hind Siliguri", "Plus Jakarta Sans", Arial, sans-serif';
    const tx = dir === 'right' ? 198 : 122;
    sctx.fillText(dir === 'right' ? 'STAIRS  →' : '←  STAIRS', tx, 44);
    sctx.font = '600 20px "Hind Siliguri", Arial, sans-serif';
    sctx.fillStyle = '#e6c66e';
    sctx.fillText('সিঁড়ি', tx, 78);
    return track(configureTexture(sc, true, aniso, false));
  };
  const stairsRightMap = makeDirSign('right');
  const stairsLeftMap = makeDirSign('left');

  // 23b. College Building Main Entrance Fascia Signboard (1024x160 = exact 6.4:1 ratio)
  const [csgC, csgCtx] = makeCanvas(1024, 160);
  {
    const bg = csgCtx.createLinearGradient(0, 0, 0, 160);
    bg.addColorStop(0, '#184230');
    bg.addColorStop(0.5, '#133526');
    bg.addColorStop(1, '#0e291d');
    csgCtx.fillStyle = bg;
    csgCtx.fillRect(0, 0, 1024, 160);
    // Crisp brushed-gold double architectural rule
    csgCtx.strokeStyle = '#e6c66e';
    csgCtx.lineWidth = 4;
    csgCtx.strokeRect(10, 10, 1004, 140);
    csgCtx.strokeStyle = 'rgba(230,198,110,0.42)';
    csgCtx.lineWidth = 1.5;
    csgCtx.strokeRect(18, 18, 988, 124);
    // Small heraldic accent diamonds flanking the title
    const drawDiamond = (dx: number, dy: number, r: number) => {
      csgCtx.fillStyle = '#e6c66e';
      csgCtx.beginPath();
      csgCtx.moveTo(dx, dy - r);
      csgCtx.lineTo(dx + r, dy);
      csgCtx.lineTo(dx, dy + r);
      csgCtx.lineTo(dx - r, dy);
      csgCtx.closePath();
      csgCtx.fill();
    };
    drawDiamond(74, 80, 11);
    drawDiamond(950, 80, 11);

    csgCtx.textAlign = 'center';
    csgCtx.textBaseline = 'middle';
    // Raised crisp white English title
    csgCtx.save();
    csgCtx.shadowColor = 'rgba(0,0,0,0.45)';
    csgCtx.shadowOffsetX = 0;
    csgCtx.shadowOffsetY = 3;
    csgCtx.shadowBlur = 4;
    csgCtx.fillStyle = '#ffffff';
    csgCtx.font = '800 54px "Plus Jakarta Sans", Arial, Helvetica, sans-serif';
    csgCtx.fillText('COLLEGE BUILDING', 512, 60, 800);
    // Warm gold Bengali subtitle
    csgCtx.fillStyle = '#f3d98b';
    csgCtx.font = '700 34px "Hind Siliguri", Arial, sans-serif';
    csgCtx.fillText('কলেজ বিল্ডিং', 512, 116, 760);
    csgCtx.restore();
  }
  const collegeSignMap = track(configureTexture(csgC, true, aniso, false));

  // 23c. College Elevator Overhead Sign (320x112)
  const [lsC, lsCtx] = makeCanvas(320, 112);
  {
    lsCtx.fillStyle = '#184230';
    lsCtx.fillRect(0, 0, 320, 112);
    lsCtx.strokeStyle = '#e6c66e';
    lsCtx.lineWidth = 4;
    lsCtx.strokeRect(5, 5, 310, 102);
    // Up/down arrows icon
    lsCtx.fillStyle = '#e6c66e';
    lsCtx.beginPath();
    lsCtx.moveTo(52, 28);
    lsCtx.lineTo(68, 50);
    lsCtx.lineTo(36, 50);
    lsCtx.closePath();
    lsCtx.fill();
    lsCtx.beginPath();
    lsCtx.moveTo(52, 84);
    lsCtx.lineTo(68, 62);
    lsCtx.lineTo(36, 62);
    lsCtx.closePath();
    lsCtx.fill();
    lsCtx.fillStyle = '#ffffff';
    lsCtx.textAlign = 'center';
    lsCtx.textBaseline = 'middle';
    lsCtx.font = '800 30px "Plus Jakarta Sans", Arial, sans-serif';
    lsCtx.fillText('LIFT', 186, 42);
    lsCtx.fillStyle = '#f3d98b';
    lsCtx.font = '700 22px "Hind Siliguri", Arial, sans-serif';
    lsCtx.fillText('লিফট', 186, 78);
  }
  const liftSignMap = track(configureTexture(lsC, true, aniso, false));

  // 24. Stairwell Floor-Level Plaques (256x128: GF, 2nd, 3rd, 4th, 5th, ROOF)
  const makeFloorPlaque = (code: string, bn: string) => {
    const [fc, fctx] = makeCanvas(256, 128);
    fctx.fillStyle = '#f8f7f3';
    fctx.fillRect(0, 0, 256, 128);
    fctx.fillStyle = '#1b4332';
    fctx.fillRect(0, 0, 108, 128);
    fctx.strokeStyle = '#1b4332';
    fctx.lineWidth = 5;
    fctx.strokeRect(2.5, 2.5, 251, 123);
    fctx.fillStyle = '#ffffff';
    fctx.textAlign = 'center';
    fctx.textBaseline = 'middle';
    fctx.font = code.length > 2
      ? '800 30px "Plus Jakarta Sans", Arial, sans-serif'
      : '800 44px "Plus Jakarta Sans", Arial, sans-serif';
    fctx.fillText(code, 54, 65);
    fctx.fillStyle = '#1e293b';
    fctx.font = '700 28px "Hind Siliguri", Arial, sans-serif';
    fctx.fillText(bn, 182, 66);
    return track(configureTexture(fc, true, aniso, false));
  };
  const floorDefs: [string, string][] = [
    ['GF', 'নিচতলা'],
    ['2F', '২য় তলা'],
    ['3F', '৩য় তলা'],
    ['4F', '৪র্থ তলা'],
    ['5F', '৫ম তলা'],
    ['ROOF', 'ছাদ'],
  ];
  const floorSignMaps = floorDefs.map(([code, bn]) => makeFloorPlaque(code, bn));
  const floor6SignMap = makeFloorPlaque('6F', '৬ষ্ঠ তলা');

  // 25. Main Compound Gate Bilingual Arch Fascia Signboard (1024x176)
  const [gsC, gsCtx] = makeCanvas(1024, 176);
  {
    const bg = gsCtx.createLinearGradient(0, 0, 0, 176);
    bg.addColorStop(0, '#163f2d');
    bg.addColorStop(0.5, '#113223');
    bg.addColorStop(1, '#0c2419');
    gsCtx.fillStyle = bg;
    gsCtx.fillRect(0, 0, 1024, 176);
    gsCtx.strokeStyle = '#e6c66e';
    gsCtx.lineWidth = 4;
    gsCtx.strokeRect(10, 10, 1004, 156);
    gsCtx.strokeStyle = 'rgba(230,198,110,0.42)';
    gsCtx.lineWidth = 1.5;
    gsCtx.strokeRect(18, 18, 988, 140);
    gsCtx.textAlign = 'center';
    gsCtx.textBaseline = 'middle';
    gsCtx.fillStyle = '#ffffff';
    gsCtx.font = '800 34px "Plus Jakarta Sans", Arial, Helvetica, sans-serif';
    gsCtx.fillText('GAZIPUR CANTONMENT PUBLIC SCHOOL & COLLEGE (GPCPSC)', 512, 62, 956);
    gsCtx.fillStyle = '#f3d98b';
    gsCtx.font = '700 28px "Hind Siliguri", Arial, sans-serif';
    gsCtx.fillText('গাজীপুর ক্যান্টনমেন্ট পাবলিক স্কুল এন্ড কলেজ  ·  বিওএফ, গাজীপুর', 512, 118, 920);
  }
  const gateSignMap = track(configureTexture(gsC, true, aniso, false));

  // 26. Exterior GCPSC School Bus Side Livery (512x160)
  const [busC, busCtx] = makeCanvas(512, 160);
  {
    busCtx.fillStyle = '#f3f2ed';
    busCtx.fillRect(0, 0, 512, 160);
    busCtx.fillStyle = '#184733';
    busCtx.fillRect(0, 96, 512, 64);
    busCtx.fillStyle = '#e2be62';
    busCtx.fillRect(0, 90, 512, 8);
    // Dark tinted passenger windows
    busCtx.fillStyle = '#1b2b36';
    for (let x = 22; x < 460; x += 72) {
      busCtx.fillRect(x, 22, 62, 54);
      busCtx.fillStyle = 'rgba(170,215,248,0.18)';
      busCtx.fillRect(x + 2, 24, 58, 18);
      busCtx.fillStyle = '#1b2b36';
    }
    busCtx.fillStyle = '#ffffff';
    busCtx.textAlign = 'center';
    busCtx.textBaseline = 'middle';
    busCtx.font = '800 22px "Plus Jakarta Sans", Arial, sans-serif';
    busCtx.fillText('GPCPSC  ·  SCHOOL BUS', 256, 128);
  }
  const busSideMap = track(configureTexture(busC, true, aniso, false));

  // 27. Analog Classroom Wall Clock (128x128)
  const [clkC, clkCtx] = makeCanvas(128, 128);
  {
    clkCtx.fillStyle = '#1e293b';
    clkCtx.fillRect(0, 0, 128, 128);
    clkCtx.fillStyle = '#f8f7f2';
    clkCtx.beginPath();
    clkCtx.arc(64, 64, 54, 0, Math.PI * 2);
    clkCtx.fill();
    clkCtx.strokeStyle = '#1e293b';
    clkCtx.lineWidth = 5;
    clkCtx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
      const r0 = i % 3 === 0 ? 40 : 45;
      clkCtx.lineWidth = i % 3 === 0 ? 3.5 : 2;
      clkCtx.beginPath();
      clkCtx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
      clkCtx.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50);
      clkCtx.stroke();
    }
    // 10:10 hands
    clkCtx.lineWidth = 4;
    clkCtx.beginPath();
    clkCtx.moveTo(64, 64);
    clkCtx.lineTo(42, 48);
    clkCtx.stroke();
    clkCtx.lineWidth = 2.8;
    clkCtx.beginPath();
    clkCtx.moveTo(64, 64);
    clkCtx.lineTo(94, 46);
    clkCtx.stroke();
    clkCtx.fillStyle = '#b91c1c';
    clkCtx.beginPath();
    clkCtx.arc(64, 64, 4, 0, Math.PI * 2);
    clkCtx.fill();
  }
  const wallClockMap = track(configureTexture(clkC, true, aniso, false));

  // 28. Educational Classroom Wall Chart (256x192)
  const [chC, chCtx] = makeCanvas(256, 192);
  {
    chCtx.fillStyle = '#fbfaf5';
    chCtx.fillRect(0, 0, 256, 192);
    chCtx.fillStyle = '#1b4332';
    chCtx.fillRect(0, 0, 256, 30);
    chCtx.strokeStyle = '#94a3b8';
    chCtx.lineWidth = 4;
    chCtx.strokeRect(2, 2, 252, 188);
    chCtx.fillStyle = '#ffffff';
    chCtx.textAlign = 'center';
    chCtx.textBaseline = 'middle';
    chCtx.font = '700 13px "Plus Jakarta Sans", Arial, sans-serif';
    chCtx.fillText('BANGLADESH  ·  SCIENCE', 128, 16);
    // Stylized colorful chart blocks & map silhouette
    chCtx.fillStyle = '#dbeafe';
    chCtx.fillRect(16, 44, 104, 128);
    chCtx.fillStyle = '#2d8a4e';
    chCtx.beginPath();
    chCtx.ellipse(68, 108, 28, 42, -0.18, 0, Math.PI * 2);
    chCtx.fill();
    chCtx.fillStyle = '#e02424';
    chCtx.beginPath();
    chCtx.arc(68, 104, 7, 0, Math.PI * 2);
    chCtx.fill();
    const cols = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#7c3aed'];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 4; c++) {
        chCtx.fillStyle = cols[(r + c) % cols.length];
        chCtx.fillRect(136 + c * 26, 48 + r * 24, 21, 18);
      }
    }
  }
  const classroomChartMap = track(configureTexture(chC, true, aniso, false));

  // 29. Outdoor AC Condenser Fan Grille (128x128)
  const [acC, acCtx] = makeCanvas(128, 128);
  {
    acCtx.fillStyle = '#d8dad6';
    acCtx.fillRect(0, 0, 128, 128);
    acCtx.fillStyle = '#24292e';
    acCtx.beginPath();
    acCtx.arc(64, 64, 52, 0, Math.PI * 2);
    acCtx.fill();
    // 3 dark fan blades
    acCtx.fillStyle = '#3d454d';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      acCtx.beginPath();
      acCtx.ellipse(64 + Math.cos(a) * 24, 64 + Math.sin(a) * 24, 22, 10, a + 0.35, 0, Math.PI * 2);
      acCtx.fill();
    }
    // Concentric wire guard rings
    acCtx.strokeStyle = '#6c757d';
    acCtx.lineWidth = 2;
    for (const r of [14, 26, 38, 49]) {
      acCtx.beginPath();
      acCtx.arc(64, 64, r, 0, Math.PI * 2);
      acCtx.stroke();
    }
  }
  const acGrilleMap = track(configureTexture(acC, true, 2, false));

  return {
    brickMap,
    brickBump,
    brickNormal,
    brickRough,
    plasterMap,
    plasterBump,
    plasterNormal,
    plasterRough,
    ochreMap,
    brickFasciaMap,
    brickFasciaBump,
    grassMap,
    grassBump,
    grassNormal,
    courtyardMap,
    courtyardNormal,
    courtyardRough,
    concreteMap,
    concreteNormal,
    concreteRough,
    roofMap,
    roofNormal,
    roofRough,
    asphaltMap,
    asphaltNormal,
    hedgeMap,
    hedgeBump,
    hedgeNormal,
    foliageMap,
    foliageNormal,
    windowMap,
    windowEmissive,
    solarPanelMap,
    waterTankBump,
    signClassicMap,
    signClassicBump,
    signExpandedMap,
    bannerMap,
    flagMap,
    schoolFlagMap,
    woodMap,
    woodNormal,
    woodRough,
    barkMap,
    barkNormal,
    boardMap,
    umbrellaMap,
    contactShadowMap,
    edgeAoMap,
    lampHaloMap,
    corridorTileMap,
    corridorNormal,
    corridorRough,
    noticeBoardMap,
    stairsRightMap,
    stairsLeftMap,
    collegeSignMap,
    gateSignMap,
    liftSignMap,
    floor6SignMap,
    collegeBoardMap,
    busSideMap,
    wallClockMap,
    classroomChartMap,
    acGrilleMap,
    floorSignMaps,
    dispose: () => {
      disposed = true;
      all.forEach((t) => t.dispose());
    },
  };
}
