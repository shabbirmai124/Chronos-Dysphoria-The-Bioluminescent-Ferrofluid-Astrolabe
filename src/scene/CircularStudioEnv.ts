import * as THREE from 'three';

/**
 * Builds a procedural Circular Studio Light-Stage PMREM environment map using
 * strictly CircleGeometry and SphereGeometry emitters (zero rectangular
 * PlaneGeometry softboxes!) so chrome, gold rings, and optical glass never
 * reflect square blocks.
 */
export function buildCircularStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x04070e);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addCircularDome = (
    rgb: [number, number, number],
    pos: [number, number, number],
    radius: number
  ) => {
    const geo = new THREE.CircleGeometry(radius, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]),
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(geo, mat);
    disc.position.set(pos[0], pos[1], pos[2]);
    disc.lookAt(0, 0, 0);
    envScene.add(disc);
    geometries.push(geo);
    materials.push(mat);
  };

  // Overhead soft studio circular canopy
  addCircularDome([3.2, 3.3, 3.5], [0, 12.0, 2.5], 5.6);
  // Warm champagne top-front-left studio dome
  addCircularDome([3.1, 2.65, 2.05], [8.5, 6.5, 8.0], 4.4);
  // Cool cyan-white rim dome from back-left
  addCircularDome([2.1, 2.85, 3.4], [-10.0, 4.2, -7.5], 4.8);
  // Crisp silver fill dome from right-rear
  addCircularDome([2.5, 2.65, 3.0], [10.0, 2.8, -7.0], 4.2);
  // Soft frontal silver catchlight ring for liquid mercury depth
  addCircularDome([1.35, 1.55, 1.85], [-4.5, -2.0, 11.0], 3.8);

  // Subtle warm lower bounce sphere for rich undersides on chrome & brass
  const bounceGeo = new THREE.SphereGeometry(3.6, 32, 32);
  const bounceMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color().setRGB(1.15, 0.88, 0.58),
  });
  const bounceSphere = new THREE.Mesh(bounceGeo, bounceMat);
  bounceSphere.position.set(0, -12.5, 4.0);
  envScene.add(bounceSphere);
  geometries.push(bounceGeo);
  materials.push(bounceMat);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();

  return rt.texture;
}
