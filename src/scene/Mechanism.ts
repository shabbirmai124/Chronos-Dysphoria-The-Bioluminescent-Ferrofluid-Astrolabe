import * as THREE from 'three';
import {
  coupledGearAngle,
  crankSliderDisplacement,
  escapementStepState,
} from '../utils/kinematics';
import type { ProceduralMetalMaps } from '../utils/ProceduralMaps';

interface PlanetaryGearStation {
  mainGear: THREE.Group;
  pinionGear: THREE.Group;
  driverTeeth: number;
  pinionTeeth: number;
  dir: number;
  phaseOffset: number;
}

interface CrankPistonAssembly {
  rod: THREE.Mesh;
  tipBeacon: THREE.Mesh;
  phaseOffset: number;
  baseRodY: number;
  baseTipY: number;
}

interface OrbitingLightOrb {
  group: THREE.Group;
  light: THREE.PointLight;
  baseIntensity: number;
}

interface DustParticleMeta {
  r: number;
  angle: number;
  yBase: number;
  speed: number;
  phase: number;
}

export interface MechanismBundle {
  root: THREE.Group;
  shockwaveMesh: THREE.Mesh;
  shockwaveMat: THREE.MeshBasicMaterial;
  dustMat: THREE.ShaderMaterial;
  update: (
    dt: number,
    time: number,
    orbitalTime: number,
    effectiveSpeed: number,
    pulseStrength: number,
    onEscapementTick?: () => void
  ) => void;
  dispose: () => void;
}

/**
 * Builds an involute-style procedural 3D mechanical gear using ExtrudeGeometry
 * with bevels, optional spoked cutout, and central machined titanium axle hub.
 */
function createPrecisionGear(
  radius: number,
  thickness: number,
  teethCount: number,
  toothDepth: number,
  material: THREE.Material,
  hubMaterial: THREE.Material,
  hasSpokes: boolean,
  castShadow: boolean,
  disposables: { geometries: THREE.BufferGeometry[] }
): THREE.Group {
  const gearGroup = new THREE.Group();
  const innerR = radius - toothDepth;

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teethCount;

  for (let i = 0; i < teethCount; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.66;
    const a4 = a0 + step * 0.78;

    if (i === 0) {
      shape.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    } else {
      shape.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    }
    shape.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
    shape.lineTo(Math.cos(a2) * radius, Math.sin(a2) * radius);
    shape.lineTo(Math.cos(a3) * radius, Math.sin(a3) * radius);
    shape.lineTo(Math.cos(a4) * innerR, Math.sin(a4) * innerR);
  }
  shape.closePath();

  if (hasSpokes) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR * 0.72, 0, Math.PI * 2, false);
    shape.holes.push(hole);
  }

  const gearGeo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.16,
    bevelSize: thickness * 0.12,
    bevelSegments: 2,
  });
  gearGeo.center();
  disposables.geometries.push(gearGeo);

  const gearMesh = new THREE.Mesh(gearGeo, material);
  gearMesh.castShadow = castShadow;
  gearMesh.receiveShadow = castShadow;
  gearGroup.add(gearMesh);

  if (hasSpokes) {
    const spokeCount = 6;
    const spokeLen = innerR * 0.74;
    const spokeGeo = new THREE.BoxGeometry(spokeLen, thickness * 0.65, thickness * 0.58);
    disposables.geometries.push(spokeGeo);

    for (let s = 0; s < spokeCount; s++) {
      const angle = (s / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, material);
      spoke.rotation.z = angle;
      spoke.position.set(
        Math.cos(angle) * (spokeLen * 0.5),
        Math.sin(angle) * (spokeLen * 0.5),
        0
      );
      spoke.castShadow = castShadow;
      gearGroup.add(spoke);
    }

    const hubGeo = new THREE.CylinderGeometry(
      innerR * 0.24,
      innerR * 0.24,
      thickness * 1.65,
      20
    );
    disposables.geometries.push(hubGeo);
    const hub = new THREE.Mesh(hubGeo, hubMaterial);
    hub.rotation.x = Math.PI / 2;
    hub.castShadow = castShadow;
    gearGroup.add(hub);
  } else {
    const pinGeo = new THREE.CylinderGeometry(
      innerR * 0.32,
      innerR * 0.32,
      thickness * 1.55,
      16
    );
    disposables.geometries.push(pinGeo);
    const pin = new THREE.Mesh(pinGeo, hubMaterial);
    pin.rotation.x = Math.PI / 2;
    gearGroup.add(pin);
  }

  return gearGroup;
}

export function createClockworkMechanism(
  scene: THREE.Scene,
  metalMaps: ProceduralMetalMaps,
  dustTexture: THREE.CanvasTexture,
  pixelRatio: number,
  isSoftwareGl: boolean
): MechanismBundle {
  const disposables = {
    geometries: [] as THREE.BufferGeometry[],
    materials: [] as THREE.Material[],
  };
  const castShadow = !isSoftwareGl;

  // Shared Satin Champagne-Gold, Dark Titanium & Brushed Copper PBR Materials
  const champagneGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd27d,
    metalness: 0.85,
    roughness: 0.20,
    clearcoat: 0.55,
    clearcoatRoughness: 0.14,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.018,
    roughnessMap: metalMaps.roughnessMap,
  });

  const gearBrassMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4c66a,
    metalness: 0.88,
    roughness: 0.22,
    clearcoat: 0.4,
    clearcoatRoughness: 0.16,
    roughnessMap: metalMaps.radialRoughnessMap,
  });

  const darkTitaniumMat = new THREE.MeshPhysicalMaterial({
    color: 0x222c3d,
    metalness: 0.90,
    roughness: 0.28,
    clearcoat: 0.5,
    clearcoatRoughness: 0.15,
    bumpMap: metalMaps.bumpMap,
    bumpScale: 0.014,
    roughnessMap: metalMaps.roughnessMap,
  });

  const copperMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4794d,
    metalness: 0.91,
    roughness: 0.24,
    clearcoat: 0.35,
    roughnessMap: metalMaps.radialRoughnessMap,
  });

  const cyanBeaconMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
  const magentaBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff2a92 });
  const amberBeaconMat = new THREE.MeshBasicMaterial({ color: 0xffc045 });

  disposables.materials.push(
    champagneGoldMat,
    gearBrassMat,
    darkTitaniumMat,
    copperMat,
    cyanBeaconMat,
    magentaBeaconMat,
    amberBeaconMat
  );

  const root = new THREE.Group();
  scene.add(root);

  // =========================================================================
  // 1. OUTER ARCHITECTURAL CHAMPAGNE-GOLD GIMBAL RING (tube radius = 0.075)
  // =========================================================================
  const outerGimbal = new THREE.Group();
  const outerRadius = 3.75;

  const outerBandGeo = new THREE.TorusGeometry(outerRadius, 0.075, 32, 180);
  const outerTrackGeo = new THREE.TorusGeometry(outerRadius - 0.155, 0.032, 20, 160);
  const outerGlowFilGeo = new THREE.TorusGeometry(outerRadius - 0.21, 0.009, 12, 160);
  disposables.geometries.push(outerBandGeo, outerTrackGeo, outerGlowFilGeo);

  const outerBand = new THREE.Mesh(outerBandGeo, champagneGoldMat);
  outerBand.castShadow = castShadow;
  outerBand.receiveShadow = castShadow;

  const outerTrack = new THREE.Mesh(outerTrackGeo, darkTitaniumMat);
  outerTrack.castShadow = castShadow;
  outerTrack.receiveShadow = castShadow;

  const outerGlowFil = new THREE.Mesh(outerGlowFilGeo, amberBeaconMat);
  outerGimbal.add(outerBand, outerTrack, outerGlowFil);

  // 36 Instanced Copper Rivets/Pins + 24 Machined Titanium Bezel Clamps
  const dummy = new THREE.Object3D();

  const rivetGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.21, 12);
  disposables.geometries.push(rivetGeo);
  const rivetInst = new THREE.InstancedMesh(rivetGeo, copperMat, 36);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * (outerRadius - 0.07), Math.sin(a) * (outerRadius - 0.07), 0);
    dummy.rotation.set(0, 0, a + Math.PI / 2);
    dummy.updateMatrix();
    rivetInst.setMatrixAt(i, dummy.matrix);
  }
  rivetInst.instanceMatrix.needsUpdate = true;
  rivetInst.computeBoundingSphere();
  outerGimbal.add(rivetInst);

  const clampGeo = new THREE.BoxGeometry(0.195, 0.055, 0.185);
  disposables.geometries.push(clampGeo);
  const clampInst = new THREE.InstancedMesh(clampGeo, darkTitaniumMat, 24);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * outerRadius, Math.sin(a) * outerRadius, 0);
    dummy.rotation.set(0, 0, a);
    dummy.updateMatrix();
    clampInst.setMatrixAt(i, dummy.matrix);
  }
  clampInst.instanceMatrix.needsUpdate = true;
  clampInst.computeBoundingSphere();
  outerGimbal.add(clampInst);

  // 4 Cardinal 3D Sphere Beacons on Outer Gimbal (zero sprites!)
  const nodeGeo = new THREE.SphereGeometry(0.08, 32, 32);
  disposables.geometries.push(nodeGeo);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const beacon = new THREE.Mesh(nodeGeo, amberBeaconMat);
    beacon.position.set(Math.cos(a) * (outerRadius + 0.115), Math.sin(a) * (outerRadius + 0.115), 0);
    outerGimbal.add(beacon);
  }

  outerGimbal.rotation.set(0.32, -0.25, 0.18);
  root.add(outerGimbal);

  // =========================================================================
  // 2. MIDDLE ARCHITECTURAL CLOCKWORK GIMBAL (tube radius = 0.055)
  //    Carries 4 Meshed Planetary Gear + Pinion Stations (18:10 exact ratio)
  // =========================================================================
  const midGimbal = new THREE.Group();
  const midRadius = 2.92;

  const midBandGeo = new THREE.TorusGeometry(midRadius, 0.055, 28, 160);
  const midGoldTrimGeo = new THREE.TorusGeometry(midRadius - 0.115, 0.024, 18, 160);
  disposables.geometries.push(midBandGeo, midGoldTrimGeo);

  const midBand = new THREE.Mesh(midBandGeo, darkTitaniumMat);
  midBand.castShadow = castShadow;
  midBand.receiveShadow = castShadow;

  const midGoldTrim = new THREE.Mesh(midGoldTrimGeo, champagneGoldMat);
  midGoldTrim.castShadow = castShadow;
  midGimbal.add(midBand, midGoldTrim);

  // Gimbal pivot axles connecting middle ring toward outer gimbal plane
  const axleGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.56, 20);
  disposables.geometries.push(axleGeo);
  for (const side of [-1, 1]) {
    const axle = new THREE.Mesh(axleGeo, champagneGoldMat);
    axle.position.set(side * (midRadius + 0.24), 0, 0);
    axle.rotation.z = Math.PI / 2;
    axle.castShadow = castShadow;
    midGimbal.add(axle);
  }

  // 4 Meshing Planetary Gear Stations mounted cleanly on the Middle Gimbal
  const planetaryGears: PlanetaryGearStation[] = [];
  const microBeaconGeo = new THREE.SphereGeometry(0.058, 24, 24);
  disposables.geometries.push(microBeaconGeo);

  for (let idx = 0; idx < 4; idx++) {
    const angle = (idx / 4) * Math.PI * 2 + Math.PI / 4;
    const mount = new THREE.Group();
    mount.position.set(Math.cos(angle) * midRadius, Math.sin(angle) * midRadius, 0);
    mount.rotation.z = angle;

    // 18-tooth spoked brass/copper primary gear + 10-tooth dark titanium pinion
    const mainR = 0.44;
    const pinionR = 0.245;
    const toothDepthMain = 0.055;
    const toothDepthPinion = 0.045;
    // Exact center-to-center pitch distance so gear teeth mesh cleanly without clipping
    const pitchDist = (mainR - toothDepthMain * 0.45) + (pinionR - toothDepthPinion * 0.45);

    const mainGear = createPrecisionGear(
      mainR,
      0.068,
      18,
      toothDepthMain,
      idx % 2 === 0 ? gearBrassMat : copperMat,
      darkTitaniumMat,
      true,
      castShadow,
      disposables
    );

    const pinionGear = createPrecisionGear(
      pinionR,
      0.074,
      10,
      toothDepthPinion,
      darkTitaniumMat,
      champagneGoldMat,
      false,
      castShadow,
      disposables
    );
    // Offset pinion tangentially along the ring curvature at exact pitch distance
    const meshAngle = 0.48;
    pinionGear.position.set(
      Math.cos(meshAngle) * pitchDist,
      Math.sin(meshAngle) * pitchDist,
      0.0
    );

    // Pure 3D SphereGeometry micro-beacon on gear axle (zero sprites!)
    const beacon = new THREE.Mesh(
      microBeaconGeo,
      idx % 2 === 0 ? cyanBeaconMat : magentaBeaconMat
    );
    beacon.position.set(0, 0, 0.105);

    mount.add(mainGear, pinionGear, beacon);
    midGimbal.add(mount);

    planetaryGears.push({
      mainGear,
      pinionGear,
      driverTeeth: 18,
      pinionTeeth: 10,
      dir: idx % 2 === 0 ? 1 : -1,
      phaseOffset: Math.PI / 10,
    });
  }

  midGimbal.rotation.set(-0.42, 0.62, 0.24);
  root.add(midGimbal);

  // =========================================================================
  // 3. INNER SWISS ESCAPEMENT SKELETON RING WHEEL & 4 CRANK-SLIDER PISTONS
  // =========================================================================
  const innerGimbal = new THREE.Group();
  const innerRadius = 2.38;

  const innerFrameGeo = new THREE.TorusGeometry(innerRadius, 0.042, 24, 148);
  const innerSubTrackGeo = new THREE.TorusGeometry(innerRadius - 0.11, 0.018, 16, 140);
  disposables.geometries.push(innerFrameGeo, innerSubTrackGeo);

  const innerFrame = new THREE.Mesh(innerFrameGeo, champagneGoldMat);
  innerFrame.castShadow = castShadow;
  const innerSubTrack = new THREE.Mesh(innerSubTrackGeo, darkTitaniumMat);
  innerGimbal.add(innerFrame, innerSubTrack);

  // 48-tooth skeletonized Swiss escapement ring gear (open inner hole r=2.09
  // so it orbits cleanly outside the r=2.02 glass containment sphere)
  const balanceWheel = (() => {
    const outerR = 2.26;
    const toothDepth = 0.055;
    const rootR = outerR - toothDepth;
    const cutoutR = 2.09;
    const teethCount = 48;
    const step = (Math.PI * 2) / teethCount;
    const shape = new THREE.Shape();

    for (let i = 0; i < teethCount; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.22;
      const a2 = a0 + step * 0.35;
      const a3 = a0 + step * 0.65;
      const a4 = a0 + step * 0.78;
      if (i === 0) shape.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else shape.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    shape.closePath();

    const openHole = new THREE.Path();
    openHole.absarc(0, 0, cutoutR, 0, Math.PI * 2, true);
    shape.holes.push(openHole);

    const ringGearGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.042,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    ringGearGeo.center();
    disposables.geometries.push(ringGearGeo);

    const group = new THREE.Group();
    const mesh = new THREE.Mesh(ringGearGeo, gearBrassMat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = castShadow;
    group.add(mesh);

    // 12 machined copper escapement stud pins on the narrow ring web
    const studGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.072, 10);
    disposables.geometries.push(studGeo);
    const studInst = new THREE.InstancedMesh(studGeo, copperMat, 12);
    const studDummy = new THREE.Object3D();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      studDummy.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
      studDummy.rotation.set(Math.PI / 2, 0, 0);
      studDummy.updateMatrix();
      studInst.setMatrixAt(i, studDummy.matrix);
    }
    studInst.instanceMatrix.needsUpdate = true;
    studInst.computeBoundingSphere();
    group.add(studInst);
    return group;
  })();
  innerGimbal.add(balanceWheel);

  // 4 Telescoping Mechanical Piston Arms mounted cleanly on innerFrame brackets
  // pointing radially inward toward the glass shell (flush seated tips!)
  const pistons: CrankPistonAssembly[] = [];
  const bracketGeo = new THREE.BoxGeometry(0.15, 0.11, 0.13);
  const sleeveGeo = new THREE.CylinderGeometry(0.048, 0.054, 0.20, 16);
  const collarGeo = new THREE.TorusGeometry(0.054, 0.013, 12, 24);
  const rodGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.22, 16);
  const tipGeo = new THREE.SphereGeometry(0.036, 20, 20);
  disposables.geometries.push(bracketGeo, sleeveGeo, collarGeo, rodGeo, tipGeo);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const pistonGroup = new THREE.Group();
    pistonGroup.position.set(Math.cos(angle) * innerRadius, Math.sin(angle) * innerRadius, 0);
    pistonGroup.rotation.z = angle + Math.PI / 2;

    const bracket = new THREE.Mesh(bracketGeo, champagneGoldMat);
    bracket.position.y = 0.01;
    bracket.castShadow = castShadow;

    const sleeve = new THREE.Mesh(sleeveGeo, darkTitaniumMat);
    sleeve.position.y = 0.11;
    sleeve.castShadow = castShadow;

    const collar = new THREE.Mesh(collarGeo, champagneGoldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.20;

    // Rod centered at 0.215, length 0.22 -> tip seated flush at 0.325
    const baseRodY = 0.215;
    const rod = new THREE.Mesh(rodGeo, copperMat);
    rod.position.y = baseRodY;
    rod.castShadow = castShadow;

    const baseTipY = 0.33;
    const tipBeacon = new THREE.Mesh(tipGeo, amberBeaconMat);
    tipBeacon.position.y = baseTipY;

    pistonGroup.add(bracket, sleeve, collar, rod, tipBeacon);
    innerGimbal.add(pistonGroup);

    pistons.push({
      rod,
      tipBeacon,
      phaseOffset: i * (Math.PI / 2),
      baseRodY,
      baseTipY,
    });
  }

  innerGimbal.rotation.set(0.58, -0.35, -0.22);
  root.add(innerGimbal);

  // =========================================================================
  // 4. ORBITING 3D SPHERE LIGHT ORBS (PointLight + SphereGeometry ONLY)
  // =========================================================================
  const orbSphereGeo = new THREE.SphereGeometry(0.08, 32, 32);
  disposables.geometries.push(orbSphereGeo);

  const createOrbLight = (hexColor: number, intensity: number): OrbitingLightOrb => {
    const group = new THREE.Group();
    const light = new THREE.PointLight(hexColor, intensity, 16, 1.5);
    const orbMat = new THREE.MeshBasicMaterial({ color: hexColor });
    disposables.materials.push(orbMat);
    const orbMesh = new THREE.Mesh(orbSphereGeo, orbMat);
    group.add(light, orbMesh);
    scene.add(group);
    return { group, light, baseIntensity: intensity };
  };

  const cyanOrb = createOrbLight(0x00f0ff, 6.4);
  const magentaOrb = createOrbLight(0xff228c, 5.8);
  const amberOrb = createOrbLight(0xffb84d, 4.8);

  // =========================================================================
  // 5. EXPANDING VOLUMETRIC SHOCKWAVE TORUS (razor-crisp luminous energy ring)
  // =========================================================================
  const shockwaveGeo = new THREE.TorusGeometry(1.0, 0.0085, 16, 128);
  const shockwaveMat = new THREE.MeshBasicMaterial({
    color: 0x5ceeff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.geometries.push(shockwaveGeo);
  disposables.materials.push(shockwaveMat);
  const shockwaveMesh = new THREE.Mesh(shockwaveGeo, shockwaveMat);
  scene.add(shockwaveMesh);

  // =========================================================================
  // 6. CIRCULAR MICRO-DUST FIELD (strict radial disc discard — zero squares!)
  // =========================================================================
  const dustCount = 780;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const dustMeta = new Float32Array(dustCount * 2);
  const dustData: DustParticleMeta[] = [];

  const dustCyan = new THREE.Color(0x5fa8c8);
  const dustAmber = new THREE.Color(0xd2a868);

  for (let i = 0; i < dustCount; i++) {
    const r = 4.2 + Math.pow(Math.random(), 0.85) * 13.5;
    const angle = Math.random() * Math.PI * 2;
    const yBase = (Math.random() - 0.5) * (3.6 + r * 0.45);
    const speed = (0.035 + Math.random() * 0.085) * (4.2 / Math.pow(r, 0.9));

    dustData.push({ r, angle, yBase, speed, phase: Math.random() * Math.PI * 2 });
    dustPos[i * 3] = Math.cos(angle) * r;
    dustPos[i * 3 + 1] = yBase;
    dustPos[i * 3 + 2] = Math.sin(angle) * r;

    dustMeta[i * 2] = 0.08 + Math.random() * 0.12;
    dustMeta[i * 2 + 1] = Math.random() * Math.PI * 2;

    const c = Math.random() < 0.58 ? dustCyan : dustAmber;
    dustCol[i * 3] = c.r;
    dustCol[i * 3 + 1] = c.g;
    dustCol[i * 3 + 2] = c.b;
  }

  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aColor', new THREE.BufferAttribute(dustCol, 3));
  dustGeo.setAttribute('aMeta', new THREE.BufferAttribute(dustMeta, 2));
  disposables.geometries.push(dustGeo);

  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uFogDensity: { value: 0.026 },
      uMap: { value: dustTexture },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute vec2 aMeta;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uFogDensity;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float dist = length(mvPosition.xyz);
        float fogFactor = exp(-pow(uFogDensity * dist, 2.0));
        float shimmer = 0.55 + 0.45 * sin(uTime * 1.4 + aMeta.y * 3.0);
        vColor = aColor;
        vAlpha = fogFactor * shimmer * 0.42;
        gl_PointSize = aMeta.x * (210.0 * uPixelRatio / max(1.0, -mvPosition.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        if (
          gl_PointCoord.x < 0.06 || gl_PointCoord.x > 0.94 ||
          gl_PointCoord.y < 0.06 || gl_PointCoord.y > 0.94 ||
          length(gl_PointCoord - 0.5) > 0.44
        ) discard;

        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a < 0.015) discard;
        gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
      }
    `,
  });
  disposables.materials.push(dustMat);

  const dustField = new THREE.Points(dustGeo, dustMat);
  scene.add(dustField);

  // Coupled Kinematic State
  let masterGearAngle = 0;
  let escapementTickPhase = 0;
  let lastTickIndex = 0;

  const update = (
    dt: number,
    time: number,
    orbitalTime: number,
    effectiveSpeed: number,
    pulseStrength: number,
    onEscapementTick?: () => void
  ) => {
    // Master angular integration for coupled gear train
    masterGearAngle += dt * 1.35 * effectiveSpeed;
    escapementTickPhase += dt * 2.6 * effectiveSpeed;

    // 1. Counter-rotating architectural gimbals
    outerGimbal.rotation.x = 0.32 + orbitalTime * 0.16;
    outerGimbal.rotation.y = -0.25 + orbitalTime * 0.12;
    outerGimbal.rotation.z = 0.18 - orbitalTime * 0.08;

    midGimbal.rotation.y = 0.62 - orbitalTime * 0.28;
    midGimbal.rotation.z = 0.24 + orbitalTime * 0.20;

    innerGimbal.rotation.x = 0.58 - orbitalTime * 0.24;
    innerGimbal.rotation.y = -0.35 + orbitalTime * 0.18;

    // 2. Swiss-watch stepped escapement wheel + exact discrete tick audio trigger
    const esc = escapementStepState(escapementTickPhase, 48);
    balanceWheel.rotation.z = esc.angle;
    if (esc.tickIndex > lastTickIndex) {
      lastTickIndex = esc.tickIndex;
      onEscapementTick?.();
    }

    // 3. Exact coupled planetary gears & pinions (18:10 tooth ratio, zero slip!)
    for (const station of planetaryGears) {
      const driverAngle = masterGearAngle * station.dir;
      station.mainGear.rotation.z = driverAngle;
      station.pinionGear.rotation.z = coupledGearAngle(
        driverAngle,
        station.driverTeeth,
        station.pinionTeeth,
        station.phaseOffset
      );
    }

    // 4. Exact crank-slider kinematics for the 4 radial pistons tied to escapement phase
    const crankTheta = esc.angle * 12.0;
    for (const p of pistons) {
      const stroke = crankSliderDisplacement(crankTheta + p.phaseOffset, 0.055, 0.28);
      p.rod.position.y = p.baseRodY + stroke;
      p.tipBeacon.position.y = p.baseTipY + stroke;
    }

    // 5. Orbiting 3D sphere light orbs
    cyanOrb.group.position.set(
      Math.cos(orbitalTime * 0.82) * 3.18,
      Math.sin(orbitalTime * 1.18) * 1.72,
      Math.sin(orbitalTime * 0.82) * 3.18
    );
    magentaOrb.group.position.set(
      Math.cos(-orbitalTime * 0.66) * 3.68,
      Math.cos(orbitalTime * 1.02) * 2.02,
      Math.sin(-orbitalTime * 0.66) * 3.68
    );
    amberOrb.group.position.set(
      Math.sin(orbitalTime * 0.46) * 4.35,
      Math.sin(orbitalTime * 0.74) * -2.05,
      Math.cos(orbitalTime * 0.46) * 4.35
    );

    const pulseBoost = 1.0 + pulseStrength * 1.25;
    cyanOrb.light.intensity = cyanOrb.baseIntensity * pulseBoost;
    magentaOrb.light.intensity = magentaOrb.baseIntensity * pulseBoost;
    amberOrb.light.intensity = amberOrb.baseIntensity * pulseBoost;

    // 6. Gentle circular dust orbital drift
    dustMat.uniforms.uTime.value = time;
    const dustAttr = dustGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const d = dustData[i];
      const a = d.angle + orbitalTime * d.speed;
      dustAttr.setXYZ(
        i,
        Math.cos(a) * d.r,
        d.yBase + Math.sin(time * 0.62 + d.phase) * 0.22,
        Math.sin(a) * d.r
      );
    }
    dustAttr.needsUpdate = true;
  };

  const dispose = () => {
    for (const g of disposables.geometries) g.dispose();
    for (const m of disposables.materials) m.dispose();
  };

  return {
    root,
    shockwaveMesh,
    shockwaveMat,
    dustMat,
    update,
    dispose,
  };
}
