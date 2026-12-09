import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BookOpen, Headphones, Layers, MapPin, Pause, Play, RotateCcw, Search } from 'lucide-react';

interface CampusBackpackSceneProps {
  variant?: 'hero' | 'banner' | 'compact';
  className?: string;
  showControls?: boolean;
}

type ArtifactKey = 'backpack' | 'pin' | 'book' | 'headphones' | 'magnifier';

const ARTIFACT_LABELS: Record<ArtifactKey, { title: string; subtitle: string }> = {
  backpack: { title: 'Campus Backpack', subtitle: 'Secured property registry' },
  pin: { title: 'Geo-Tagged Zone', subtitle: 'Library & Academic blocks' },
  book: { title: 'Study Materials', subtitle: 'Notebooks & textbooks' },
  headphones: { title: 'Personal Tech', subtitle: 'Serial-verified electronics' },
  magnifier: { title: 'Smart Discovery', subtitle: 'Attribute-matched search' },
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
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

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.48
    );
    grad.addColorStop(0, 'rgba(3, 5, 10, 0.82)');
    grad.addColorStop(0.55, 'rgba(7, 10, 18, 0.38)');
    grad.addColorStop(1, 'rgba(7, 10, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildCampusSceneObjects(): {
  rootGroup: THREE.Group;
  packGroup: THREE.Group;
  orbitRing: THREE.Mesh;
  pinGroup: THREE.Group;
  bookGroup: THREE.Group;
  headphonesGroup: THREE.Group;
  magnifierGroup: THREE.Group;
  particlesMesh: THREE.InstancedMesh;
  particleSeeds: Array<{ angle: number; radius: number; y: number; speed: number; scale: number }>;
  interactables: Array<{ key: ArtifactKey; group: THREE.Group }>;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const rootGroup = new THREE.Group();

  // Obsidian & Champagne Titanium PBR Material Palette
  const fabricMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a2238,
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0d1220,
      roughness: 0.45,
      metalness: 0.28,
    })
  );
  const champagneGoldMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe8cc94,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.45,
    })
  );
  const indigoAccentMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x6366f1,
      roughness: 0.22,
      metalness: 0.24,
      clearcoat: 0.85,
      emissive: 0x3730a3,
      emissiveIntensity: 0.35,
    })
  );
  const bookCoverMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x312e81,
      roughness: 0.44,
      metalness: 0.16,
    })
  );
  const paperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const charcoalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x161b2a,
      roughness: 0.32,
      metalness: 0.52,
    })
  );
  const orbitMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2c792,
      emissive: 0xd4a95a,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.45,
    })
  );
  const pedestalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x121828,
      roughness: 0.34,
      metalness: 0.62,
    })
  );

  // Ground contact shadow disc
  const shadowTex = track(createContactShadowTexture());
  const shadowGeo = track(new THREE.PlaneGeometry(4.4, 4.4));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -1.33, 0);
  rootGroup.add(shadowPlane);

  // Backpack Group (Composite 9-part procedural model)
  const packGroup = new THREE.Group();
  packGroup.userData.artifactKey = 'backpack';

  const bodyShape = new THREE.Shape();
  const bw = 0.72;
  const bh = 0.95;
  const br = 0.24;
  bodyShape.moveTo(-bw + br, -bh);
  bodyShape.lineTo(bw - br, -bh);
  bodyShape.quadraticCurveTo(bw, -bh, bw, -bh + br);
  bodyShape.lineTo(bw, bh - br * 1.4);
  bodyShape.quadraticCurveTo(bw, bh, 0, bh + 0.08);
  bodyShape.quadraticCurveTo(-bw, bh, -bw, bh - br * 1.4);
  bodyShape.lineTo(-bw, -bh + br);
  bodyShape.quadraticCurveTo(-bw, -bh, -bw + br, -bh);

  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.52,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 5,
    })
  );
  bodyGeo.center();
  const mainBody = new THREE.Mesh(bodyGeo, fabricMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  packGroup.add(mainBody);

  // Front pocket
  const pocketShape = new THREE.Shape();
  const pw = 0.54;
  const ph = 0.42;
  pocketShape.moveTo(-pw + 0.12, -ph);
  pocketShape.lineTo(pw - 0.12, -ph);
  pocketShape.quadraticCurveTo(pw, -ph, pw, -ph + 0.12);
  pocketShape.lineTo(pw, ph - 0.12);
  pocketShape.quadraticCurveTo(pw, ph, pw - 0.12, ph);
  pocketShape.lineTo(-pw + 0.12, ph);
  pocketShape.quadraticCurveTo(-pw, ph, -pw, ph - 0.12);
  pocketShape.lineTo(-pw, -ph + 0.12);
  pocketShape.quadraticCurveTo(-pw, -ph, -pw + 0.12, -ph);

  const pocketGeo = track(
    new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 4,
    })
  );
  pocketGeo.center();
  const frontPocket = new THREE.Mesh(pocketGeo, fabricMat);
  frontPocket.position.set(0, -0.34, 0.4);
  frontPocket.castShadow = true;
  packGroup.add(frontPocket);

  // Top carry handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 0.96, -0.05),
    new THREE.Vector3(-0.16, 1.24, -0.04),
    new THREE.Vector3(0.16, 1.24, -0.04),
    new THREE.Vector3(0.24, 0.96, -0.05),
  ]);
  const handleGeo = track(new THREE.TubeGeometry(handleCurve, 20, 0.055, 10, false));
  packGroup.add(new THREE.Mesh(handleGeo, trimMat));

  // Champagne zipper bar & pull tab
  const zipGeo = track(new THREE.BoxGeometry(0.92, 0.04, 0.05));
  const zipMesh = new THREE.Mesh(zipGeo, champagneGoldMat);
  zipMesh.position.set(0, -0.02, 0.54);
  packGroup.add(zipMesh);

  const pullGeo = track(new THREE.BoxGeometry(0.06, 0.14, 0.04));
  const pullMesh = new THREE.Mesh(pullGeo, champagneGoldMat);
  pullMesh.position.set(0.22, -0.08, 0.57);
  packGroup.add(pullMesh);

  // Champagne campus crest medallion
  const crestGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24));
  const crestMesh = new THREE.Mesh(crestGeo, champagneGoldMat);
  crestMesh.rotation.x = Math.PI / 2;
  crestMesh.position.set(0, 0.42, 0.41);
  packGroup.add(crestMesh);

  // Side bottle pocket
  const sidePocketGeo = track(new THREE.CylinderGeometry(0.2, 0.18, 0.62, 16));
  const sidePocketLeft = new THREE.Mesh(sidePocketGeo, trimMat);
  sidePocketLeft.position.set(-0.84, -0.46, 0);
  packGroup.add(sidePocketLeft);

  // Pedestal base disc + illuminated champagne rim
  const pedestalGeo = track(new THREE.CylinderGeometry(1.45, 1.62, 0.14, 48));
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.set(0, -1.25, 0);
  pedestal.receiveShadow = true;
  rootGroup.add(pedestal);

  const pedestalRimGeo = track(new THREE.TorusGeometry(1.5, 0.022, 12, 64));
  const pedestalRim = new THREE.Mesh(pedestalRimGeo, indigoAccentMat);
  pedestalRim.rotation.x = Math.PI / 2;
  pedestalRim.position.set(0, -1.18, 0);
  rootGroup.add(pedestalRim);

  packGroup.position.set(0, -0.08, 0);
  packGroup.rotation.y = -0.22;
  rootGroup.add(packGroup);

  // Orbital halo ring
  const orbitGeo = track(new THREE.TorusGeometry(1.42, 0.018, 12, 72));
  const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
  orbitRing.rotation.x = Math.PI / 2 - 0.18;
  orbitRing.rotation.y = 0.2;
  orbitRing.position.set(0, -0.05, 0);
  rootGroup.add(orbitRing);

  // Floating Location Pin
  const pinGroup = new THREE.Group();
  pinGroup.userData.artifactKey = 'pin';
  const pinHeadGeo = track(new THREE.SphereGeometry(0.26, 24, 24));
  const pinHead = new THREE.Mesh(pinHeadGeo, indigoAccentMat);
  pinHead.position.y = 0.18;
  pinGroup.add(pinHead);
  const pinTipGeo = track(new THREE.ConeGeometry(0.22, 0.42, 24));
  const pinTip = new THREE.Mesh(pinTipGeo, indigoAccentMat);
  pinTip.rotation.x = Math.PI;
  pinTip.position.y = -0.1;
  pinGroup.add(pinTip);
  const pinHoleGeo = track(new THREE.CylinderGeometry(0.09, 0.09, 0.56, 16));
  const pinHole = new THREE.Mesh(pinHoleGeo, champagneGoldMat);
  pinHole.rotation.x = Math.PI / 2;
  pinHole.position.y = 0.18;
  pinGroup.add(pinHole);
  pinGroup.position.set(1.48, 0.85, 0.25);
  rootGroup.add(pinGroup);

  // Floating Notebook
  const bookGroup = new THREE.Group();
  bookGroup.userData.artifactKey = 'book';
  const coverGeo = track(new THREE.BoxGeometry(0.62, 0.1, 0.82));
  bookGroup.add(new THREE.Mesh(coverGeo, bookCoverMat));
  const pagesGeo = track(new THREE.BoxGeometry(0.56, 0.08, 0.76));
  const pagesMesh = new THREE.Mesh(pagesGeo, paperMat);
  pagesMesh.position.x = 0.02;
  bookGroup.add(pagesMesh);
  const bookmarkGeo = track(new THREE.BoxGeometry(0.08, 0.02, 0.92));
  const bookmarkMesh = new THREE.Mesh(bookmarkGeo, champagneGoldMat);
  bookmarkMesh.position.set(0.14, 0.055, 0.04);
  bookGroup.add(bookmarkMesh);
  bookGroup.position.set(-1.55, -0.45, 0.4);
  bookGroup.rotation.set(0.25, 0.45, -0.15);
  rootGroup.add(bookGroup);

  // Floating Wireless Headphones
  const headphonesGroup = new THREE.Group();
  headphonesGroup.userData.artifactKey = 'headphones';
  const bandGeo = track(new THREE.TorusGeometry(0.26, 0.036, 12, 28, Math.PI));
  headphonesGroup.add(new THREE.Mesh(bandGeo, charcoalMat));
  const cupGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 20));
  const leftCup = new THREE.Mesh(cupGeo, charcoalMat);
  leftCup.rotation.z = Math.PI / 2;
  leftCup.position.set(-0.26, -0.02, 0);
  headphonesGroup.add(leftCup);
  const rightCup = new THREE.Mesh(cupGeo, charcoalMat);
  rightCup.rotation.z = Math.PI / 2;
  rightCup.position.set(0.26, -0.02, 0);
  headphonesGroup.add(rightCup);
  const accentRingGeo = track(new THREE.TorusGeometry(0.08, 0.012, 8, 20));
  const leftAccent = new THREE.Mesh(accentRingGeo, champagneGoldMat);
  leftAccent.rotation.y = Math.PI / 2;
  leftAccent.position.set(-0.3, -0.02, 0);
  headphonesGroup.add(leftAccent);
  const rightAccent = new THREE.Mesh(accentRingGeo, champagneGoldMat);
  rightAccent.rotation.y = Math.PI / 2;
  rightAccent.position.set(0.3, -0.02, 0);
  headphonesGroup.add(rightAccent);
  headphonesGroup.position.set(1.38, -0.68, 0.58);
  headphonesGroup.rotation.set(0.15, -0.45, 0.22);
  rootGroup.add(headphonesGroup);

  // Floating Magnifying Glass
  const magnifierGroup = new THREE.Group();
  magnifierGroup.userData.artifactKey = 'magnifier';
  const magRingGeo = track(new THREE.TorusGeometry(0.24, 0.032, 12, 32));
  magnifierGroup.add(new THREE.Mesh(magRingGeo, trimMat));
  const magGlassGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 24));
  const magGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc7d2fe,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.42,
    })
  );
  const magGlass = new THREE.Mesh(magGlassGeo, magGlassMat);
  magGlass.rotation.x = Math.PI / 2;
  magnifierGroup.add(magGlass);
  const magHandleGeo = track(new THREE.CylinderGeometry(0.03, 0.038, 0.36, 12));
  const magHandle = new THREE.Mesh(magHandleGeo, champagneGoldMat);
  magHandle.position.set(0.26, -0.28, 0);
  magHandle.rotation.z = Math.PI / 4;
  magnifierGroup.add(magHandle);
  magnifierGroup.position.set(-1.32, 0.92, 0.25);
  magnifierGroup.rotation.set(0.1, 0.3, -0.15);
  rootGroup.add(magnifierGroup);

  // 36 Orbiting Constellation Micro-Particles (single InstancedMesh)
  const particleCount = 36;
  const particleGeo = track(new THREE.OctahedronGeometry(0.024, 0));
  const particleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe2c792,
      emissive: 0x6366f1,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.6,
    })
  );
  const particlesMesh = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
  particlesMesh.frustumCulled = false;

  const particleSeeds = Array.from({ length: particleCount }, (_, i) => ({
    angle: (i / particleCount) * Math.PI * 2,
    radius: 1.7 + (i % 5) * 0.22,
    y: ((i % 7) - 3) * 0.34,
    speed: 0.18 + (i % 4) * 0.06,
    scale: 0.65 + (i % 3) * 0.3,
  }));

  rootGroup.add(particlesMesh);

  const interactables: Array<{ key: ArtifactKey; group: THREE.Group }> = [
    { key: 'backpack', group: packGroup },
    { key: 'pin', group: pinGroup },
    { key: 'book', group: bookGroup },
    { key: 'headphones', group: headphonesGroup },
    { key: 'magnifier', group: magnifierGroup },
  ];

  return {
    rootGroup,
    packGroup,
    orbitRing,
    pinGroup,
    bookGroup,
    headphonesGroup,
    magnifierGroup,
    particlesMesh,
    particleSeeds,
    interactables,
    disposables,
  };
}

export const CampusBackpackScene: React.FC<CampusBackpackSceneProps> = ({
  variant = 'hero',
  className = '',
  showControls = variant === 'hero',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [hoveredArtifact, setHoveredArtifact] = useState<ArtifactKey | null>(null);

  const modeRef = useRef({
    autoOrbit: true,
    exploded: false,
    resetRequested: false,
  });

  useEffect(() => {
    modeRef.current.autoOrbit = autoOrbit;
  }, [autoOrbit]);

  useEffect(() => {
    modeRef.current.exploded = exploded;
  }, [exploded]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = Math.max(container.clientWidth || 420, 220);
    const height = Math.max(container.clientHeight || 340, 200);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(0, 0.45, variant === 'banner' ? 5.15 : 5.6);
    camera.lookAt(0, -0.05, 0);

    // 3-point obsidian studio lighting rig (warm champagne key + cool indigo rim)
    const hemiLight = new THREE.HemisphereLight(0xc7d2fe, 0x090d16, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(4, 6, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x6366f1, 1.55);
    rimLight.position.set(-4, 2.5, -3.5);
    scene.add(rimLight);

    const {
      rootGroup,
      packGroup,
      orbitRing,
      pinGroup,
      bookGroup,
      headphonesGroup,
      magnifierGroup,
      particlesMesh,
      particleSeeds,
      interactables,
      disposables,
    } = buildCampusSceneObjects();
    scene.add(rootGroup);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2(99, 99);
    const dummy = new THREE.Object3D();

    let targetRotX = 0;
    let targetRotY = 0;
    let activeKey: ArtifactKey | null = null;
    let lastRaycastMs = 0;

    const findArtifactKey = (obj: THREE.Object3D | null): ArtifactKey | null => {
      let curr: THREE.Object3D | null = obj;
      while (curr) {
        if (curr.userData?.artifactKey) {
          return curr.userData.artifactKey as ArtifactKey;
        }
        curr = curr.parent;
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
      targetRotY = nx * 0.28;
      targetRotX = ny * 0.12;

      pointerNdc.set(nx, -ny);

      const now = performance.now();
      if (variant === 'hero' && now - lastRaycastMs > 60) {
        lastRaycastMs = now;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(
          interactables.map((item) => item.group),
          true
        );
        const nextKey = hits.length > 0 ? findArtifactKey(hits[0].object) : null;
        if (nextKey !== activeKey) {
          activeKey = nextKey;
          setHoveredArtifact(nextKey);
        }
      }
    };

    const handlePointerLeave = () => {
      targetRotX = 0;
      targetRotY = 0;
      if (activeKey !== null) {
        activeKey = null;
        setHoveredArtifact(null);
      }
    };

    container.addEventListener('pointermove', handlePointerMove, { passive: true });
    container.addEventListener('pointerleave', handlePointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 200);
      const h = Math.max(container.clientHeight, 180);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let disposed = false;
    let frameId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    }

    function renderFrame() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (modeRef.current.resetRequested) {
        targetRotX = 0;
        targetRotY = 0;
        rootGroup.rotation.set(0, 0, 0);
        modeRef.current.resetRequested = false;
      }

      if (modeRef.current.autoOrbit && !prefersReducedMotion) {
        elapsed += delta;
      }

      const spread = modeRef.current.exploded ? 1.24 : 1.0;

      if (!prefersReducedMotion) {
        const autoYaw = modeRef.current.autoOrbit ? Math.sin(elapsed * 0.45) * 0.16 : 0;
        rootGroup.rotation.y = THREE.MathUtils.damp(
          rootGroup.rotation.y,
          autoYaw + targetRotY,
          4.5,
          delta
        );
        rootGroup.rotation.x = THREE.MathUtils.damp(
          rootGroup.rotation.x,
          targetRotX,
          4.5,
          delta
        );

        orbitRing.rotation.z = elapsed * 0.32;
        const targetRingScale = modeRef.current.exploded ? 1.15 : 1.0;
        orbitRing.scale.setScalar(THREE.MathUtils.damp(orbitRing.scale.x, targetRingScale, 5, delta));

        // Smooth artifact float + explode offsets
        pinGroup.position.x = THREE.MathUtils.damp(pinGroup.position.x, 1.48 * spread, 5, delta);
        pinGroup.position.y = THREE.MathUtils.damp(
          pinGroup.position.y,
          0.85 * spread + Math.sin(elapsed * 1.4) * 0.08,
          6,
          delta
        );

        bookGroup.position.x = THREE.MathUtils.damp(bookGroup.position.x, -1.55 * spread, 5, delta);
        bookGroup.position.y = THREE.MathUtils.damp(
          bookGroup.position.y,
          -0.45 * spread + Math.sin(elapsed * 1.2 + 1) * 0.07,
          6,
          delta
        );

        headphonesGroup.position.x = THREE.MathUtils.damp(
          headphonesGroup.position.x,
          1.38 * spread,
          5,
          delta
        );
        headphonesGroup.position.y = THREE.MathUtils.damp(
          headphonesGroup.position.y,
          -0.68 * spread + Math.cos(elapsed * 1.3) * 0.07,
          6,
          delta
        );

        magnifierGroup.position.x = THREE.MathUtils.damp(
          magnifierGroup.position.x,
          -1.32 * spread,
          5,
          delta
        );
        magnifierGroup.position.y = THREE.MathUtils.damp(
          magnifierGroup.position.y,
          0.92 * spread + Math.sin(elapsed * 1.1 + 2) * 0.08,
          6,
          delta
        );

        // Hover scale emphasis
        for (const item of interactables) {
          const targetScale = activeKey === item.key ? 1.12 : 1.0;
          const next = THREE.MathUtils.damp(item.group.scale.x, targetScale, 8, delta);
          item.group.scale.setScalar(next);
        }

        // Update instanced orbital particles with zero allocations
        for (let i = 0; i < particleSeeds.length; i++) {
          const seed = particleSeeds[i];
          const a = seed.angle + elapsed * seed.speed;
          const r = seed.radius * (modeRef.current.exploded ? 1.12 : 1);
          dummy.position.set(
            Math.cos(a) * r,
            seed.y + Math.sin(elapsed * 0.9 + i) * 0.08,
            Math.sin(a) * r * 0.65
          );
          dummy.rotation.set(elapsed * 0.8 + i, elapsed * 0.5, 0);
          dummy.scale.setScalar(seed.scale);
          dummy.updateMatrix();
          particlesMesh.setMatrixAt(i, dummy.matrix);
        }
        particlesMesh.instanceMatrix.needsUpdate = true;
      } else {
        for (let i = 0; i < particleSeeds.length; i++) {
          const seed = particleSeeds[i];
          dummy.position.set(
            Math.cos(seed.angle) * seed.radius,
            seed.y,
            Math.sin(seed.angle) * seed.radius * 0.65
          );
          dummy.scale.setScalar(seed.scale);
          dummy.updateMatrix();
          particlesMesh.setMatrixAt(i, dummy.matrix);
        }
        particlesMesh.instanceMatrix.needsUpdate = true;
      }

      // Subtle backpack breathing float
      if (!prefersReducedMotion) {
        packGroup.position.y = -0.08 + Math.sin(elapsed * 0.9) * 0.025;
      }

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        if (isSoftwareGl) {
          afterDraw(renderFrame);
        } else {
          frameId = requestAnimationFrame(renderFrame);
        }
      }
    }

    renderFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      envTarget.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [variant]);

  if (webglFailed) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#0B101C] via-[#141C31] to-[#1E1B4B] border border-white/10 p-6 text-white ${className}`}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex items-center gap-3">
            <BookOpen className="h-8 w-8 text-[#E2C792]" />
            <Search className="h-9 w-9 text-indigo-300" />
            <Headphones className="h-8 w-8 text-[#E2C792]" />
            <MapPin className="h-8 w-8 text-indigo-300" />
          </div>
          <p className="text-sm font-medium text-slate-200">
            Campus Lost &amp; Found Recovery Hub
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full select-none ${className}`}>
      <div
        ref={containerRef}
        data-testid="campus-3d-scene"
        aria-label="Interactive 3D Campus Backpack and Lost & Found Items Showcase"
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {hoveredArtifact && (
        <div className="pointer-events-none absolute top-3 left-3 surface-no-blur px-3 py-2 rounded-xl text-left">
          <div className="text-xs font-display font-semibold text-[#E2C792]">
            {ARTIFACT_LABELS[hoveredArtifact].title}
          </div>
          <div className="text-[11px] text-slate-300">
            {ARTIFACT_LABELS[hoveredArtifact].subtitle}
          </div>
        </div>
      )}

      {showControls && (
        <div className="absolute bottom-3 right-3 flex items-center gap-1.5 surface-no-blur px-2 py-1.5 rounded-xl">
          <button
            type="button"
            onClick={() => setAutoOrbit((prev) => !prev)}
            title={autoOrbit ? 'Pause 3D orbit' : 'Resume 3D orbit'}
            aria-label={autoOrbit ? 'Pause 3D orbit' : 'Resume 3D orbit'}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            {autoOrbit ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setExploded((prev) => !prev)}
            title={exploded ? 'Compact layout' : 'Expand 3D artifacts'}
            aria-label={exploded ? 'Compact layout' : 'Expand 3D artifacts'}
            className={`p-1.5 rounded-lg transition-colors ${
              exploded
                ? 'bg-indigo-500/25 text-[#E2C792]'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setExploded(false);
              setAutoOrbit(true);
              modeRef.current.resetRequested = true;
            }}
            title="Reset 3D view"
            aria-label="Reset 3D view"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
