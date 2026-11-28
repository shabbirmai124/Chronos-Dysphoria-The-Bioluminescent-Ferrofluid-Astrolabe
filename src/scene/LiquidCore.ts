import * as THREE from 'three';
import type { ProceduralGlassMaps } from '../utils/ProceduralMaps';

export interface LiquidCoreUniforms {
  uTime: { value: number };
  uSwellAmp: { value: number };
  uWaveFreq: { value: number };
  uPulse: { value: number };
  uPulseProgress: { value: number };
  uMouse3D: { value: THREE.Vector3 };
  uPointerStrength: { value: number };
}

export interface LiquidCoreBundle {
  coreMesh: THREE.Mesh;
  glassShell: THREE.Mesh;
  backlightSphere: THREE.Mesh;
  filamentGroup: THREE.Group;
  uniforms: LiquidCoreUniforms;
  updateVisuals: (time: number, orbitalTime: number, pulseStrength: number, pulseProgress: number) => void;
  dispose: () => void;
}

const GLSL_ASHIMA_SIMPLEX = /* glsl */ `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }
`;

// Smooth single-octave low-frequency liquid mercury blob displacement:
// - Spatial frequency strictly < 1.0 (default 0.85) -> 5-8 wide gentle swells
// - Max height strictly <= 0.22
// - Zero abs(), zero sharp pow(), zero high-frequency octaves
const LIQUID_MERCURY_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uSwellAmp;
  uniform float uWaveFreq;
  uniform float uPulse;
  uniform float uPulseProgress;
  uniform vec3 uMouse3D;
  uniform float uPointerStrength;

  ${GLSL_ASHIMA_SIMPLEX}

  vec3 evaluateLiquidMercury(vec3 unitDir, float baseR, out float swellVal, out float rippleBand) {
    float t = uTime;

    float freq = clamp(uWaveFreq, 0.45, 0.96);
    float smoothNoise = snoise(unitDir * freq + vec3(t * 0.24, -t * 0.18, t * 0.16));
    float amp = clamp(uSwellAmp, 0.05, 0.22);

    // Subtle golden-cyan harmonic surge wave sweeping across the liquid chrome
    float waveLat = mix(1.15, -1.15, uPulseProgress);
    float bandDist = unitDir.y - waveLat;
    rippleBand = exp(-bandDist * bandDist * 8.5) * uPulse;
    float rippleDisp = sin(bandDist * 8.0) * rippleBand * 0.035;

    float radius = baseR + smoothNoise * amp + rippleDisp;
    vec3 pos = unitDir * radius;

    // Smooth broad magnetic liquid lean toward uMouse3D
    vec3 toMouse = uMouse3D - pos;
    float distM = length(toMouse);
    vec3 mouseDir = distM > 1e-4 ? toMouse / distM : unitDir;
    float mouseLen = length(uMouse3D);
    vec3 normMouse = mouseLen > 1e-4 ? uMouse3D / mouseLen : vec3(0.0, 0.0, 1.0);
    float alignment = max(0.0, dot(unitDir, normMouse));
    float reachWeight = exp(-distM * distM * 0.18) * smoothstep(0.12, 0.95, alignment) * uPointerStrength;

    pos += mouseDir * (reachWeight * 0.15);
    float maxSafeR = 1.88;
    float finalLen = length(pos);
    if (finalLen > maxSafeR) {
      pos *= maxSafeR / finalLen;
    }

    swellVal = 0.5 + 0.5 * smoothNoise;
    return pos;
  }
`;

export function createLiquidCore(
  scene: THREE.Scene,
  glassMaps: ProceduralGlassMaps,
  isSoftwareGl: boolean
): LiquidCoreBundle {
  const uniforms: LiquidCoreUniforms = {
    uTime: { value: 0 },
    uSwellAmp: { value: 0.20 },
    uWaveFreq: { value: 0.85 },
    uPulse: { value: 0 },
    uPulseProgress: { value: 1.0 },
    uMouse3D: { value: new THREE.Vector3(0, 0, 2.3) },
    uPointerStrength: { value: 0 },
  };

  // 1. Sleek Liquid Mercury Chrome Blob Core: IcosahedronGeometry(1.45, 96)
  // Smooth mathematical normals are computed purely from normalize(position) in
  // the vertex shader so shared vertices match identically with zero seams.
  const coreGeo = new THREE.IcosahedronGeometry(1.45, 96);

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0x5a708c,
    metalness: 0.97,
    roughness: 0.055,
    clearcoat: 1.0,
    clearcoatRoughness: 0.035,
    iridescence: 0.85,
    iridescenceIOR: 1.44,
    reflectivity: 1.0,
  });
  const physExt = coreMat as unknown as {
    iridescenceThicknessMinimum?: number;
    iridescenceThicknessMaximum?: number;
  };
  physExt.iridescenceThicknessMinimum = 180;
  physExt.iridescenceThicknessMaximum = 480;

  coreMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader =
      /* glsl */ `
      varying float vSwell;
      varying float vRippleBand;
      varying vec3 vLocalDir;
      ${LIQUID_MERCURY_GLSL}
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      /* glsl */ `
      vec3 ferroDir = normalize(position);
      float baseRadius = length(position);

      vec3 upRef = abs(ferroDir.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 tan1 = normalize(cross(upRef, ferroDir));
      vec3 tan2 = normalize(cross(ferroDir, tan1));

      float eps = 0.025;
      float s0, s1, s2;
      float rip0, rip1, rip2;
      vec3 d1 = normalize(ferroDir + tan1 * eps);
      vec3 d2 = normalize(ferroDir + tan2 * eps);

      vec3 p0 = evaluateLiquidMercury(ferroDir, baseRadius, s0, rip0);
      vec3 p1 = evaluateLiquidMercury(d1, baseRadius, s1, rip1);
      vec3 p2 = evaluateLiquidMercury(d2, baseRadius, s2, rip2);

      vec3 objectNormal = normalize(cross(p1 - p0, p2 - p0));
      if (dot(objectNormal, ferroDir) < 0.0) {
        objectNormal = -objectNormal;
      }
      objectNormal = normalize(objectNormal);
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      /* glsl */ `
      #include <defaultnormal_vertex>
      transformedNormal = normalize(transformedNormal);
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      vec3 transformed = p0;
      vSwell = s0;
      vRippleBand = rip0;
      vLocalDir = ferroDir;
      `
    );

    shader.fragmentShader =
      /* glsl */ `
      uniform float uTime;
      varying float vSwell;
      varying float vRippleBand;
      varying vec3 vLocalDir;
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      /* glsl */ `
      #include <lights_physical_fragment>
      vec3 fresnelViewDir = normalize(vViewPosition);
      float grazingFresnel = pow(1.0 - clamp(dot(normalize(normal), fresnelViewDir), 0.0, 1.0), 2.8);
      #ifdef USE_IRIDESCENCE
        material.iridescence *= (0.28 + 0.72 * grazingFresnel);
        material.iridescenceThickness = mix(180.0, 480.0, grazingFresnel);
      #endif
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      #include <emissivemap_fragment>
      float bandPhase = 0.5 + 0.5 * sin(vLocalDir.x * 4.2 + vLocalDir.z * 4.2 - uTime * 3.4);
      vec3 goldenGlow = vec3(1.25, 0.88, 0.24);
      vec3 cyanGlow = vec3(0.08, 1.08, 1.28);
      vec3 harmonicRippleColor = mix(goldenGlow, cyanGlow, bandPhase);
      totalEmissiveRadiance += harmonicRippleColor * (vRippleBand * 0.92);
      `
    );
  };

  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  depthMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = LIQUID_MERCURY_GLSL + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      float sDepth, ripDepth;
      vec3 transformed = evaluateLiquidMercury(normalize(position), length(position), sDepth, ripDepth);
      `
    );
  };

  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.customDepthMaterial = depthMat;
  coreMesh.castShadow = !isSoftwareGl;
  coreMesh.receiveShadow = !isSoftwareGl;
  scene.add(coreMesh);

  // 2. Optical Glass Containment Sphere (r = 2.02)
  // Skips extra transmission pass on software WebGL while preserving crystal shell rim
  const glassGeo = new THREE.SphereGeometry(2.02, 72, 72);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6f4ff,
    transmission: isSoftwareGl ? 0 : 0.94,
    ior: 1.48,
    roughness: 0.04,
    thickness: 0.24,
    specularIntensity: 1.0,
    clearcoat: 0.45,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.14 : 1.0,
    depthWrite: false,
    roughnessMap: glassMaps.roughnessMap,
    bumpMap: glassMaps.bumpMap,
    bumpScale: 0.0022,
    envMapIntensity: isSoftwareGl ? 0.85 : 0.22,
  });
  const glassShell = new THREE.Mesh(glassGeo, glassMat);
  glassShell.renderOrder = 2;
  scene.add(glassShell);

  // 3. Volumetric Dark-Indigo Backlight Aura Sphere (separates chrome from void)
  const backlightGeo = new THREE.SphereGeometry(3.45, 48, 48);
  const backlightMat = new THREE.ShaderMaterial({
    uniforms: {
      uPulse: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    vertexShader: /* glsl */ `
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uPulse;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.0, 1.0);
        float aura = pow(ndv, 2.5);
        vec3 darkIndigo = vec3(0.08, 0.14, 0.36) + vec3(0.05, 0.15, 0.22) * uPulse;
        gl_FragColor = vec4(darkIndigo * aura, aura * 0.82);
      }
    `,
  });
  const backlightSphere = new THREE.Mesh(backlightGeo, backlightMat);
  scene.add(backlightSphere);

  // 4. 16 Curved Magnetic Dipole Field Arcs (TubeGeometry outside r = 2.02 glass shell)
  const filamentUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0 },
  };
  const filamentMat = new THREE.ShaderMaterial({
    uniforms: filamentUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        float packet1 = pow(0.5 + 0.5 * sin(vUv.x * 18.8495 - uTime * 3.2), 6.0);
        float packet2 = pow(0.5 + 0.5 * sin(vUv.x * 12.5663 - uTime * 2.0 + 1.5), 4.0);
        float endFade = sin(vUv.x * 3.14159265);

        vec3 cyan = vec3(0.08, 0.90, 1.12);
        vec3 gold = vec3(1.12, 0.84, 0.26);
        vec3 magenta = vec3(0.95, 0.18, 0.58);
        vec3 col = mix(cyan, mix(magenta, gold, uPulse), 0.5 + 0.5 * sin(vUv.x * 6.283 - uTime * 1.1));

        float intensity = (0.05 + packet1 * 0.48 + packet2 * 0.22) * endFade * (1.0 + uPulse * 1.1);
        gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
      }
    `,
  });

  const filamentGroup = new THREE.Group();
  const filamentGeos: THREE.BufferGeometry[] = [];
  const filamentCount = 16;
  for (let i = 0; i < filamentCount; i++) {
    const phi = (i / filamentCount) * Math.PI * 2 + (i % 2) * 0.14;
    const shellR = 2.18 + (i % 3) * 0.22;
    const arcPoints: THREE.Vector3[] = [];
    const steps = 36;
    for (let s = 0; s <= steps; s++) {
      const theta = 0.26 + (s / steps) * (Math.PI - 0.52);
      const r = Math.max(2.06, shellR * Math.pow(Math.sin(theta), 1.42));
      arcPoints.push(
        new THREE.Vector3(
          r * Math.sin(theta) * Math.cos(phi),
          r * Math.cos(theta),
          r * Math.sin(theta) * Math.sin(phi)
        )
      );
    }
    const curve = new THREE.CatmullRomCurve3(arcPoints);
    const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.0055, 6, false);
    filamentGeos.push(tubeGeo);
    filamentGroup.add(new THREE.Mesh(tubeGeo, filamentMat));
  }
  scene.add(filamentGroup);

  const updateVisuals = (
    time: number,
    orbitalTime: number,
    pulseStrength: number,
    pulseProgress: number
  ) => {
    uniforms.uTime.value = time;
    uniforms.uPulse.value = pulseStrength;
    uniforms.uPulseProgress.value = pulseProgress;

    backlightMat.uniforms.uPulse.value = pulseStrength;
    filamentUniforms.uTime.value = time;
    filamentUniforms.uPulse.value = pulseStrength;

    coreMesh.rotation.y = orbitalTime * 0.16;
    coreMesh.rotation.z = orbitalTime * 0.07;
    coreMesh.rotation.x = Math.sin(orbitalTime * 0.22) * 0.09;
    filamentGroup.rotation.y = orbitalTime * 0.14;
  };

  const dispose = () => {
    coreGeo.dispose();
    coreMat.dispose();
    depthMat.dispose();
    glassGeo.dispose();
    glassMat.dispose();
    backlightGeo.dispose();
    backlightMat.dispose();
    filamentMat.dispose();
    for (const g of filamentGeos) g.dispose();
  };

  return {
    coreMesh,
    glassShell,
    backlightSphere,
    filamentGroup,
    uniforms,
    updateVisuals,
    dispose,
  };
}
