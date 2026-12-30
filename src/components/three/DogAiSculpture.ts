import * as THREE from 'three';

export interface DogSculptureState {
  spread: number;
  ringScale: number;
  energy: number;
  introProgress: number;
  tiltX: number;
  tiltY: number;
}

export interface DogSculptureRig {
  root: THREE.Group;
  coreGroup: THREE.Group;
  outerRing: THREE.Mesh;
  middleRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  bladeGroup: THREE.Group;
  blades: THREE.Group[];
  ticksMesh: THREE.InstancedMesh;
  nodesMesh: THREE.InstancedMesh;
  arcsGroup: THREE.Group;
  update: (elapsed: number, delta: number, state: DogSculptureState) => void;
  dispose: () => void;
}

const _dummy = new THREE.Object3D();
const _baseColor = new THREE.Color();

interface NodeOrbit {
  radius: number;
  theta: number;
  phi: number;
  speed: number;
  scale: number;
  phase: number;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBrushedMetalRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const shade = 70 + Math.floor(Math.sin(y * 0.85) * 18 + ((y * 37) % 29));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 64; i++) {
      const y = (i * 19) % size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

export function buildDogAiSculpture(
  maxAnisotropy: number,
  isDark = true
): DogSculptureRig {
  const root = new THREE.Group();
  const coreGroup = new THREE.Group();
  root.add(coreGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const brushedRoughness = createBrushedMetalRoughnessTexture();
  brushedRoughness.anisotropy = Math.max(1, maxAnisotropy);
  textures.push(brushedRoughness);

  const primaryTitanium = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0xd2d5dc : 0x26282e,
    metalness: 0.92,
    roughness: 0.24,
    roughnessMap: brushedRoughness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
  });
  materials.push(primaryTitanium);

  const obsidianCoreMat = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0x16171b : 0x3b3e47,
    metalness: 0.68,
    roughness: 0.14,
    clearcoat: 0.95,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color(isDark ? 0x1e2026 : 0x101114),
    emissiveIntensity: 0.35,
  });
  materials.push(obsidianCoreMat);

  const matteGraphiteMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x353841 : 0x626670,
    metalness: 0.42,
    roughness: 0.68,
  });
  materials.push(matteGraphiteMat);

  const accentWireMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0xf2f3f7 : 0x111216,
    metalness: 0.85,
    roughness: 0.2,
    emissive: new THREE.Color(isDark ? 0xffffff : 0x22242a),
    emissiveIntensity: isDark ? 0.18 : 0.05,
  });
  materials.push(accentWireMat);

  // 1. Primary faceted obsidian core
  const coreGeo = new THREE.IcosahedronGeometry(0.68, 1);
  geometries.push(coreGeo);
  const coreMesh = new THREE.Mesh(coreGeo, obsidianCoreMat);
  coreGroup.add(coreMesh);

  // Precision chamfered wireframe cage around core
  const cageGeo = new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.92, 0));
  geometries.push(cageGeo);
  const cageMat = new THREE.LineBasicMaterial({
    color: isDark ? 0xe5e7ee : 0x2a2d34,
    transparent: true,
    opacity: isDark ? 0.38 : 0.32,
  });
  materials.push(cageMat);
  const cageLines = new THREE.LineSegments(cageGeo, cageMat);
  coreGroup.add(cageLines);

  // Inner bright axis prism
  const innerPrismGeo = new THREE.OctahedronGeometry(0.32, 0);
  geometries.push(innerPrismGeo);
  const innerPrism = new THREE.Mesh(innerPrismGeo, accentWireMat);
  coreGroup.add(innerPrism);

  // 2. Three counter-rotating gimbal rings with distinct silhouette & finish
  const outerRingGeo = new THREE.TorusGeometry(2.15, 0.032, 20, 128);
  geometries.push(outerRingGeo);
  const outerRing = new THREE.Mesh(outerRingGeo, primaryTitanium);
  root.add(outerRing);

  const middleRingGeo = new THREE.TorusGeometry(1.72, 0.052, 24, 112);
  geometries.push(middleRingGeo);
  const middleRing = new THREE.Mesh(middleRingGeo, matteGraphiteMat);
  middleRing.rotation.x = Math.PI * 0.24;
  middleRing.rotation.y = Math.PI * 0.12;
  root.add(middleRing);

  const innerRingGeo = new THREE.TorusGeometry(1.28, 0.022, 16, 96);
  geometries.push(innerRingGeo);
  const innerRing = new THREE.Mesh(innerRingGeo, accentWireMat);
  innerRing.rotation.x = -Math.PI * 0.34;
  innerRing.rotation.z = Math.PI * 0.18;
  root.add(innerRing);

  // 3. Articulated radial aperture blades (8 beveled plates)
  const bladeGroup = new THREE.Group();
  root.add(bladeGroup);
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.18, -0.055);
  bladeShape.lineTo(0.28, -0.09);
  bladeShape.lineTo(0.36, 0.0);
  bladeShape.lineTo(0.26, 0.085);
  bladeShape.lineTo(-0.18, 0.05);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bladeGeo.center();
  geometries.push(bladeGeo);

  const blades: THREE.Group[] = [];
  const bladeCount = 8;
  for (let i = 0; i < bladeCount; i++) {
    const angle = (i / bladeCount) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = angle;

    const plate = new THREE.Mesh(bladeGeo, i % 2 === 0 ? primaryTitanium : matteGraphiteMat);
    plate.position.set(1.48, 0, i % 2 === 0 ? 0.04 : -0.04);
    plate.rotation.y = 0.28;
    pivot.add(plate);

    bladeGroup.add(pivot);
    blades.push(pivot);
  }

  // 4. Instanced radial precision ticks around outer horizon
  const tickCount = 48;
  const tickGeo = new THREE.BoxGeometry(0.11, 0.016, 0.016);
  geometries.push(tickGeo);
  const tickMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0xf0f1f5 : 0x1c1e24,
    metalness: 0.6,
    roughness: 0.35,
  });
  materials.push(tickMat);
  const ticksMesh = new THREE.InstancedMesh(tickGeo, tickMat, tickCount);
  for (let i = 0; i < tickCount; i++) {
    const angle = (i / tickCount) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const radius = isMajor ? 2.42 : 2.38;
    _dummy.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    _dummy.rotation.set(0, 0, angle);
    _dummy.scale.set(isMajor ? 1.8 : 0.78, isMajor ? 1.35 : 0.9, 1);
    _dummy.updateMatrix();
    ticksMesh.setMatrixAt(i, _dummy.matrix);
  }
  ticksMesh.instanceMatrix.needsUpdate = true;
  ticksMesh.computeBoundingSphere();
  root.add(ticksMesh);

  // 5. Filament halo arcs
  const arcsGroup = new THREE.Group();
  root.add(arcsGroup);
  for (let i = 0; i < 3; i++) {
    const start = (i * Math.PI * 2) / 3 + 0.2;
    const radius = 2.75 + i * 0.22;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 24; s++) {
      const a = start + (s / 24) * (Math.PI * 0.55);
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, Math.sin(a * 2) * 0.14));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const arcGeo = new THREE.TubeGeometry(curve, 32, 0.0085, 6, false);
    geometries.push(arcGeo);
    const arcMat = new THREE.MeshBasicMaterial({
      color: isDark ? 0xcfd3dc : 0x3b3e46,
      transparent: true,
      opacity: isDark ? 0.42 : 0.3,
    });
    materials.push(arcMat);
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.rotation.x = i * 0.45 - 0.35;
    arcsGroup.add(arc);
  }

  // 6. Instanced floating precision micro-nodes (monochrome starfield depth)
  const nodeCount = 120;
  const nodeGeo = new THREE.OctahedronGeometry(0.022, 0);
  geometries.push(nodeGeo);
  const nodeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: isDark ? 0.65 : 0.38,
  });
  materials.push(nodeMat);
  const nodesMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
  nodesMesh.frustumCulled = false;

  const orbits: NodeOrbit[] = [];
  for (let i = 0; i < nodeCount; i++) {
    const u = ((i * 73) % 1000) / 1000;
    const v = ((i * 197 + 13) % 1000) / 1000;
    const radius = 2.6 + (i % 17) * 0.24;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const speed = 0.04 + (i % 9) * 0.012;
    const scale = 0.65 + (i % 5) * 0.22;
    orbits.push({ radius, theta, phi, speed, scale, phase: i * 0.37 });

    const shade = isDark ? 0.5 + (i % 6) * 0.09 : 0.14 + (i % 5) * 0.06;
    _baseColor.setRGB(shade, shade, shade * 1.03);
    nodesMesh.setColorAt(i, _baseColor);
  }
  if (nodesMesh.instanceColor) {
    nodesMesh.instanceColor.needsUpdate = true;
  }
  root.add(nodesMesh);

  let currentTiltX = 0;
  let currentTiltY = 0;

  const update = (elapsed: number, delta: number, state: DogSculptureState) => {
    const dt = Math.min(delta, 0.08);
    const speedBoost = 1 + state.energy * 1.9;

    currentTiltX = THREE.MathUtils.damp(currentTiltX, state.tiltX, 4.5, dt);
    currentTiltY = THREE.MathUtils.damp(currentTiltY, state.tiltY, 4.5, dt);

    root.rotation.y = currentTiltY * 0.32 + Math.sin(elapsed * 0.18) * 0.08;
    root.rotation.x = currentTiltX * 0.24 + Math.cos(elapsed * 0.14) * 0.05;

    coreGroup.rotation.y += dt * 0.38 * speedBoost;
    coreGroup.rotation.x += dt * 0.21 * speedBoost;
    const pulse = 1 + Math.sin(elapsed * (1.8 + state.energy * 3.2)) * (0.03 + state.energy * 0.045);
    coreGroup.scale.setScalar(pulse * (0.88 + 0.12 * state.introProgress));

    outerRing.rotation.z += dt * 0.11 * speedBoost;
    outerRing.scale.setScalar(state.ringScale);

    middleRing.rotation.z -= dt * 0.19 * speedBoost;
    middleRing.rotation.y += dt * 0.14 * speedBoost;
    middleRing.scale.setScalar(state.ringScale * (0.94 + state.spread * 0.12));

    innerRing.rotation.x += dt * 0.28 * speedBoost;
    innerRing.rotation.z -= dt * 0.22 * speedBoost;
    innerRing.scale.setScalar(state.ringScale * (0.92 + state.spread * 0.18));

    bladeGroup.rotation.z -= dt * 0.14 * speedBoost;
    for (let i = 0; i < blades.length; i++) {
      const pivot = blades[i];
      const plate = pivot.children[0] as THREE.Mesh;
      const radialOffset = 1.18 + state.spread * 0.62;
      plate.position.x = radialOffset;
      plate.position.z = (i % 2 === 0 ? 1 : -1) * (0.04 + state.spread * 0.14);
      plate.rotation.y = 0.22 + state.spread * 0.48;
    }

    ticksMesh.rotation.z += dt * 0.055 * speedBoost;
    ticksMesh.scale.setScalar(state.ringScale * (0.95 + state.spread * 0.15));

    arcsGroup.rotation.z += dt * 0.09 * speedBoost;
    arcsGroup.rotation.y = Math.sin(elapsed * 0.22) * 0.22;
    arcsGroup.scale.setScalar(state.ringScale * (0.9 + state.spread * 0.25));

    for (let i = 0; i < orbits.length; i++) {
      const o = orbits[i];
      const t = o.theta + elapsed * o.speed * (1 + state.energy * 0.8);
      const r = o.radius * (0.92 + state.spread * 0.26);
      const sinPhi = Math.sin(o.phi + Math.sin(elapsed * 0.2 + o.phase) * 0.06);
      _dummy.position.set(
        r * sinPhi * Math.cos(t),
        r * Math.cos(o.phi),
        r * sinPhi * Math.sin(t)
      );
      _dummy.rotation.set(elapsed * 0.5 + o.phase, elapsed * 0.35, 0);
      _dummy.scale.setScalar(o.scale * (0.85 + Math.sin(elapsed * 1.4 + o.phase) * 0.18));
      _dummy.updateMatrix();
      nodesMesh.setMatrixAt(i, _dummy.matrix);
    }
    nodesMesh.instanceMatrix.needsUpdate = true;
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    root,
    coreGroup,
    outerRing,
    middleRing,
    innerRing,
    bladeGroup,
    blades,
    ticksMesh,
    nodesMesh,
    arcsGroup,
    update,
    dispose,
  };
}
