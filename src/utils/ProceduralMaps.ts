import * as THREE from 'three';

export interface ProceduralMetalMaps {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  radialRoughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface ProceduralGlassMaps {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates high-resolution procedural CanvasTexture maps for brass/gold rings
 * and lathe-turned gears:
 * - Anisotropic concentric brushed roughnessMap for gear faces
 * - Engraved 0°-360° degree vernier scale + crosshair bumpMap for gimbal bands
 */
export function createAnisotropicBrushedMetalMaps(maxAnisotropy: number): ProceduralMetalMaps {
  const aniso = Math.min(Math.max(1, maxAnisotropy), 8);

  // 1. Engraved Astrolabe Ring Vernier Bump Map (0° - 360° ticks & crosshairs)
  const w = 2048;
  const h = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, w, h);

  // Fine longitudinal lathe brush grain
  for (let i = 0; i < 700; i++) {
    const y = Math.random() * h;
    const x = Math.random() * w;
    const len = 70 + Math.random() * 440;
    const shade = 114 + Math.floor(Math.random() * 44);
    bCtx.fillStyle = `rgba(${shade},${shade},${shade},0.42)`;
    bCtx.fillRect(x, y, len, 1);
  }

  // Machined bezel grooves near both ring edges
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, 20, w, 4);
  bCtx.fillRect(0, h - 24, w, 4);

  // 360-degree vernier tick marks and cardinal mechanical crosshairs
  const totalDegrees = 360;
  for (let deg = 0; deg < totalDegrees; deg++) {
    const x = (deg / totalDegrees) * w;
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 10 === 0;
    const isMid = deg % 5 === 0;
    const tickLen = isCardinal ? 62 : isMajor ? 48 : isMid ? 30 : 16;
    const tickW = isCardinal ? 4 : isMajor ? 3 : isMid ? 2 : 1;

    bCtx.fillStyle = isMajor ? '#141414' : '#323232';
    bCtx.fillRect(x, 24, tickW, tickLen);
    bCtx.fillRect(x, h - 24 - tickLen, tickW, tickLen);

    if (isCardinal) {
      // Centerline mechanical crosshair engraving
      const cy = h * 0.5;
      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 2;
      bCtx.beginPath();
      bCtx.arc(x, cy, 14, 0, Math.PI * 2);
      bCtx.moveTo(x - 22, cy);
      bCtx.lineTo(x + 22, cy);
      bCtx.moveTo(x, cy - 22);
      bCtx.lineTo(x, cy + 22);
      bCtx.stroke();
    }
  }

  // 2. Brushed Longitudinal Roughness Map for Gimbal Rings
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#383838';
  rCtx.fillRect(0, 0, w, h);

  for (let i = 0; i < 750; i++) {
    const y = Math.random() * h;
    const x = Math.random() * w;
    const len = 80 + Math.random() * 480;
    const shade = 34 + Math.floor(Math.random() * 46);
    rCtx.fillStyle = `rgba(${shade},${shade},${shade},0.48)`;
    rCtx.fillRect(x, y, len, 1);
  }

  // 3. Concentric Lathe-Turned Radial Roughness Map for Extruded Gears
  const radSize = 512;
  const radCanvas = document.createElement('canvas');
  radCanvas.width = radSize;
  radCanvas.height = radSize;
  const radCtx = radCanvas.getContext('2d')!;
  const half = radSize / 2;

  radCtx.fillStyle = '#3e3e3e';
  radCtx.fillRect(0, 0, radSize, radSize);

  for (let r = 8; r < half; r += 1.6) {
    const shade = 36 + Math.floor(Math.random() * 48);
    radCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.55)`;
    radCtx.lineWidth = 1;
    radCtx.beginPath();
    radCtx.arc(half, half, r, 0, Math.PI * 2);
    radCtx.stroke();
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);
  bumpMap.anisotropy = aniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 1);
  roughnessMap.anisotropy = aniso;

  const radialRoughnessMap = new THREE.CanvasTexture(radCanvas);
  radialRoughnessMap.wrapS = THREE.RepeatWrapping;
  radialRoughnessMap.wrapT = THREE.RepeatWrapping;
  radialRoughnessMap.anisotropy = aniso;

  return {
    bumpMap,
    roughnessMap,
    radialRoughnessMap,
    dispose: () => {
      bumpMap.dispose();
      roughnessMap.dispose();
      radialRoughnessMap.dispose();
    },
  };
}

/**
 * Generates subtle meridian degree etchings for the optical glass containment sphere.
 */
export function createGlassEngravingMaps(maxAnisotropy: number): ProceduralGlassMaps {
  const aniso = Math.min(Math.max(1, maxAnisotropy), 8);
  const w = 1024;
  const h = 512;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#0a0a0a';
  rCtx.fillRect(0, 0, w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  rCtx.strokeStyle = '#363636';
  bCtx.strokeStyle = '#5a5a5a';
  rCtx.lineWidth = 1.2;
  bCtx.lineWidth = 1.2;

  [h * 0.25, h * 0.5, h * 0.75].forEach((y, idx) => {
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.lineTo(w, y);
    rCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(w, y);
    bCtx.stroke();

    const ticks = idx === 1 ? 72 : 36;
    for (let i = 0; i < ticks; i++) {
      const x = (i / ticks) * w;
      const len = i % 6 === 0 ? 10 : 5;
      rCtx.fillStyle = '#424242';
      bCtx.fillStyle = '#545454';
      rCtx.fillRect(x, y - len * 0.5, 1, len);
      bCtx.fillRect(x, y - len * 0.5, 1, len);
    }
  });

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = aniso;

  return {
    bumpMap,
    roughnessMap,
    dispose: () => {
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Generates a strict zero-alpha-margin circular radial disc texture for ambient
 * micro-dust particles so zero square borders can ever appear.
 */
export function createRadialDustTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  ctx.clearRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(half, half, 0, half, half, 46);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.35, 'rgba(205, 228, 255, 0.52)');
  grad.addColorStop(0.75, 'rgba(70, 95, 140, 0.08)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
