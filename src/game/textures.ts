import * as THREE from 'three';

export interface ProceduralTextureSet {
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  hedgeMap: THREE.CanvasTexture;
  containerBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function pseudoNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const created: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    created.push(t);
    return t;
  };

  // 1. Courtyard cobblestone ground
  const [cobC, cobCtx] = makeCanvas(512);
  const [cobBC, cobBCtx] = makeCanvas(512);
  const rng1 = pseudoNoise(101);
  cobCtx.fillStyle = '#1b2029';
  cobCtx.fillRect(0, 0, 512, 512);
  cobBCtx.fillStyle = '#181818';
  cobBCtx.fillRect(0, 0, 512, 512);
  const rows = 10;
  const cols = 8;
  const cellH = 512 / rows;
  const cellW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const px = c * cellW + offset + 3;
      const py = r * cellH + 3;
      const pw = cellW - 6;
      const ph = cellH - 6;
      const shade = 40 + Math.floor(rng1() * 24);
      const blueTint = Math.floor(rng1() * 10);
      cobCtx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10 + blueTint})`;
      cobCtx.beginPath();
      cobCtx.roundRect(px, py, pw, ph, 7);
      cobCtx.fill();

      const bVal = 140 + Math.floor(rng1() * 70);
      cobBCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      cobBCtx.beginPath();
      cobBCtx.roundRect(px + 1, py + 1, pw - 2, ph - 2, 6);
      cobBCtx.fill();
    }
  }
  // Subtle dampness speckles
  for (let i = 0; i < 1600; i++) {
    const x = rng1() * 512;
    const y = rng1() * 512;
    const a = 0.04 + rng1() * 0.08;
    cobCtx.fillStyle = rng1() > 0.5 ? `rgba(180,200,225,${a})` : `rgba(8,10,16,${a})`;
    cobCtx.fillRect(x, y, 2, 2);
  }
  const cobbleMap = track(finalizeTexture(cobC, true, maxAnisotropy, 16, 16));
  const cobbleBump = track(finalizeTexture(cobBC, false, maxAnisotropy, 16, 16));

  // 2. Ashlar stone masonry
  const [stC, stCtx] = makeCanvas(256);
  const [stBC, stBCtx] = makeCanvas(256);
  const rng2 = pseudoNoise(202);
  stCtx.fillStyle = '#252b36';
  stCtx.fillRect(0, 0, 256, 256);
  stBCtx.fillStyle = '#202020';
  stBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 6; r++) {
    const h = 256 / 6;
    const off = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      const x = c * 64 + off + 2;
      const y = r * h + 2;
      const v = 76 + Math.floor(rng2() * 26);
      stCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 11})`;
      stCtx.fillRect(x, y, 60, h - 4);
      const bv = 150 + Math.floor(rng2() * 75);
      stBCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      stBCtx.fillRect(x, y, 60, h - 4);
    }
  }
  const stoneMap = track(finalizeTexture(stC, true, maxAnisotropy, 2, 1));
  const stoneBump = track(finalizeTexture(stBC, false, maxAnisotropy, 2, 1));

  // 3. Weathered warehouse brick
  const [brC, brCtx] = makeCanvas(256);
  const [brBC, brBCtx] = makeCanvas(256);
  const rng3 = pseudoNoise(303);
  brCtx.fillStyle = '#2b2424';
  brCtx.fillRect(0, 0, 256, 256);
  brBCtx.fillStyle = '#1d1d1d';
  brBCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 12; r++) {
    const bh = 256 / 12;
    const off = (r % 2) * 21;
    for (let c = -1; c < 7; c++) {
      const x = c * 42 + off + 2;
      const y = r * bh + 2;
      const rr = 88 + Math.floor(rng3() * 32);
      const gg = 50 + Math.floor(rng3() * 18);
      const bb = 44 + Math.floor(rng3() * 16);
      brCtx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      brCtx.fillRect(x, y, 38, bh - 3);
      const bv = 140 + Math.floor(rng3() * 80);
      brBCtx.fillStyle = `rgb(${bv}, ${bv}, ${bv})`;
      brBCtx.fillRect(x, y, 38, bh - 3);
    }
  }
  const brickMap = track(finalizeTexture(brC, true, maxAnisotropy, 2.5, 1.5));
  const brickBump = track(finalizeTexture(brBC, false, maxAnisotropy, 2.5, 1.5));

  // 4. Industrial concrete
  const [cnC, cnCtx] = makeCanvas(256);
  const [cnBC, cnBCtx] = makeCanvas(256);
  const rng4 = pseudoNoise(404);
  cnCtx.fillStyle = '#565d68';
  cnCtx.fillRect(0, 0, 256, 256);
  cnBCtx.fillStyle = '#808080';
  cnBCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = rng4() * 256;
    const y = rng4() * 256;
    const v = 64 + Math.floor(rng4() * 52);
    cnCtx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.22)`;
    cnCtx.fillRect(x, y, 3, 3);
    cnBCtx.fillStyle = `rgba(${v * 2},${v * 2},${v * 2},0.2)`;
    cnBCtx.fillRect(x, y, 3, 3);
  }
  cnCtx.strokeStyle = 'rgba(20,24,32,0.4)';
  cnCtx.lineWidth = 2;
  cnCtx.strokeRect(2, 2, 252, 252);
  const concreteMap = track(finalizeTexture(cnC, true, maxAnisotropy, 1, 1));
  const concreteBump = track(finalizeTexture(cnBC, false, maxAnisotropy, 1, 1));

  // 5. Wood planks
  const [wdC, wdCtx] = makeCanvas(256);
  const rng5 = pseudoNoise(505);
  wdCtx.fillStyle = '#5c4432';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 6; p++) {
    const y = p * (256 / 6);
    const v = 76 + Math.floor(rng5() * 22);
    wdCtx.fillStyle = `rgb(${v + 16}, ${v - 2}, ${v - 18})`;
    wdCtx.fillRect(0, y + 1, 256, 256 / 6 - 2);
    for (let g = 0; g < 18; g++) {
      wdCtx.fillStyle = `rgba(30,20,12,${0.08 + rng5() * 0.1})`;
      wdCtx.fillRect(0, y + rng5() * (256 / 6), 256, 1.5);
    }
  }
  const woodMap = track(finalizeTexture(wdC, true, maxAnisotropy, 1, 1));

  // 6. Hedge foliage
  const [hgC, hgCtx] = makeCanvas(256);
  const rng6 = pseudoNoise(606);
  hgCtx.fillStyle = '#1f3324';
  hgCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 950; i++) {
    const x = rng6() * 256;
    const y = rng6() * 256;
    const r = 4 + rng6() * 9;
    const g = 52 + Math.floor(rng6() * 44);
    hgCtx.fillStyle = `rgb(${Math.floor(g * 0.55)}, ${g}, ${Math.floor(g * 0.6)})`;
    hgCtx.beginPath();
    hgCtx.arc(x, y, r, 0, Math.PI * 2);
    hgCtx.fill();
  }
  const hedgeMap = track(finalizeTexture(hgC, true, maxAnisotropy, 2, 1));

  // 7. Corrugated shipping container bump
  const [ctBC, ctBCtx] = makeCanvas(256);
  for (let x = 0; x < 256; x++) {
    const val = Math.floor(128 + Math.sin((x / 256) * Math.PI * 2 * 16) * 90);
    ctBCtx.fillStyle = `rgb(${val},${val},${val})`;
    ctBCtx.fillRect(x, 0, 1, 256);
  }
  const containerBump = track(finalizeTexture(ctBC, false, maxAnisotropy, 2, 1));

  // 8. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128);
  const grad = csCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(new THREE.CanvasTexture(csC));
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 9. Soft dust mote sprite
  const [dsC, dsCtx] = makeCanvas(64);
  const dGrad = dsCtx.createRadialGradient(32, 32, 0, 32, 32, 30);
  dGrad.addColorStop(0, 'rgba(235, 240, 255, 0.95)');
  dGrad.addColorStop(0.45, 'rgba(200, 215, 240, 0.35)');
  dGrad.addColorStop(1, 'rgba(200, 215, 240, 0)');
  dsCtx.fillStyle = dGrad;
  dsCtx.fillRect(0, 0, 64, 64);
  const dustSprite = track(new THREE.CanvasTexture(dsC));
  dustSprite.colorSpace = THREE.SRGBColorSpace;

  // 10. Clock tower warm illuminated dial
  const [clC, clCtx] = makeCanvas(256);
  const cGrad = clCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  cGrad.addColorStop(0, '#ffe8b8');
  cGrad.addColorStop(0.75, '#d9a45c');
  cGrad.addColorStop(1, '#5a3b1a');
  clCtx.fillStyle = cGrad;
  clCtx.fillRect(0, 0, 256, 256);
  clCtx.strokeStyle = '#1b140d';
  clCtx.lineWidth = 10;
  clCtx.beginPath();
  clCtx.arc(128, 128, 112, 0, Math.PI * 2);
  clCtx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x1 = 128 + Math.sin(a) * 86;
    const y1 = 128 - Math.cos(a) * 86;
    const x2 = 128 + Math.sin(a) * 102;
    const y2 = 128 - Math.cos(a) * 102;
    clCtx.lineWidth = i % 3 === 0 ? 7 : 4;
    clCtx.beginPath();
    clCtx.moveTo(x1, y1);
    clCtx.lineTo(x2, y2);
    clCtx.stroke();
  }
  clCtx.lineCap = 'round';
  clCtx.lineWidth = 9;
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(128 + 38, 128 - 44);
  clCtx.stroke();
  clCtx.lineWidth = 6;
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(128 - 10, 128 - 76);
  clCtx.stroke();
  const clockFace = track(new THREE.CanvasTexture(clC));
  clockFace.colorSpace = THREE.SRGBColorSpace;

  return {
    cobbleMap,
    cobbleBump,
    stoneMap,
    stoneBump,
    brickMap,
    brickBump,
    concreteMap,
    concreteBump,
    woodMap,
    hedgeMap,
    containerBump,
    contactShadow,
    dustSprite,
    clockFace,
    dispose: () => {
      for (const t of created) t.dispose();
    },
  };
}
