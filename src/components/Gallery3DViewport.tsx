import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { computeSpatialPositions, computeTopicAnchors } from '../gallery/layout';
import {
  createArtworkMonolithGroup,
  createFloorTexture,
  createGrokbotCoreGroup,
  createTopicPlaqueTexture,
} from '../gallery/threeSceneBuilder';
import { GalleryWork, SpatialLayoutMode, SpatialPosition } from '../gallery/types';

interface Gallery3DViewportProps {
  works: GalleryWork[];
  layoutMode: SpatialLayoutMode;
  selectedTopic: string;
  selectedWorkId: string | null;
  cameraResetNonce: number;
  onSelectWork: (work: GalleryWork) => void;
  onHoverWork: (work: GalleryWork | null, screenPos?: { x: number; y: number }) => void;
}

// Pre-allocated scratch helpers outside render loop (zero GC)
const _camGoalPos = new THREE.Vector3(0, 13.5, 31.5);
const _camGoalTarget = new THREE.Vector3(0, 3.6, 0);
const _moteDummy = new THREE.Object3D();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function Gallery3DViewport({
  works,
  layoutMode,
  selectedTopic,
  selectedWorkId,
  cameraResetNonce,
  onSelectWork,
  onHoverWork,
}: Gallery3DViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  // Refs so Three.js loop never tears down on React state updates
  const worksRef = useRef(works);
  worksRef.current = works;
  const onSelectWorkRef = useRef(onSelectWork);
  onSelectWorkRef.current = onSelectWork;
  const onHoverWorkRef = useRef(onHoverWork);
  onHoverWorkRef.current = onHoverWork;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090b10);
    scene.fog = new THREE.FogExp2(0x090b10, 0.0115);

    // Studio reflection map
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.2, 220);
    camera.position.set(0, 13.5, 31.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 3.6, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.5;
    controls.maxDistance = 58;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.18;

    let cameraTransitionActive = false;
    controls.addEventListener('start', () => {
      cameraTransitionActive = false;
    });

    // Warm/cool 3-point museum lighting
    const hemiLight = new THREE.HemisphereLight(0x8bb8ea, 0x11151f, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe7c8, 2.2);
    keyLight.position.set(16, 26, 14);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -28;
    keyLight.shadow.camera.right = 28;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b6ff, 0.9);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Architectural Museum Floor Disc
    const floorTex = createFloorTexture(maxAnisotropy);
    const floorGeo = new THREE.CircleGeometry(56, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.62,
      metalness: 0.25,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Central Grokbot Curator Core
    const coreHandle = createGrokbotCoreGroup(isSoftwareGl);
    scene.add(coreHandle.group);

    // Ambient floating dust motes (InstancedMesh)
    const moteCount = 90;
    const moteGeo = new THREE.OctahedronGeometry(0.055, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xe5a93c,
      transparent: true,
      opacity: 0.45,
    });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    moteMesh.frustumCulled = false;
    const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
      angle: (i / moteCount) * Math.PI * 2 + (i % 7) * 0.4,
      radius: 6 + (i % 19) * 1.45,
      baseY: 1.2 + (i % 11) * 1.1,
      speed: 0.08 + (i % 5) * 0.03,
    }));
    scene.add(moteMesh);

    // Dynamic groups for works and topic anchors
    const worksGroup = new THREE.Group();
    const anchorsGroup = new THREE.Group();
    scene.add(worksGroup);
    scene.add(anchorsGroup);

    const monolithEntries = new Map<
      string,
      {
        group: THREE.Group;
        hoverRing: THREE.Mesh;
        targetPos: THREE.Vector3;
        targetRotY: number;
        floatPhase: number;
        floatAmp: number;
        dispose: () => void;
      }
    >();
    let interactableMeshes: THREE.Mesh[] = [];
    const plaqueMeshes: THREE.Mesh[] = [];
    const anchorDisposables: Array<{ dispose: () => void }> = [];

    const clearAnchors = () => {
      plaqueMeshes.length = 0;
      while (anchorsGroup.children.length > 0) {
        anchorsGroup.remove(anchorsGroup.children[0]);
      }
      anchorDisposables.forEach((d) => d.dispose());
      anchorDisposables.length = 0;
    };

    let currentLayoutMode: SpatialLayoutMode = layoutMode;
    let currentPositions = new Map<string, SpatialPosition>();

    const rebuildSceneWorks = (modeToUse: SpatialLayoutMode) => {
      currentLayoutMode = modeToUse;
      const activeWorks = worksRef.current;
      currentPositions = computeSpatialPositions(activeWorks, modeToUse);

      // Dispose removed monoliths
      const activeIds = new Set(activeWorks.map((w) => w.id));
      for (const [id, entry] of monolithEntries.entries()) {
        if (!activeIds.has(id)) {
          worksGroup.remove(entry.group);
          entry.dispose();
          monolithEntries.delete(id);
        }
      }

      interactableMeshes = [];
      for (const w of activeWorks) {
        const sp = currentPositions.get(w.id);
        if (!sp) continue;

        let entry = monolithEntries.get(w.id);
        if (!entry) {
          const built = createArtworkMonolithGroup(w, isSoftwareGl, maxAnisotropy);
          built.group.position.set(sp.x, sp.y, sp.z);
          built.group.rotation.y = sp.rotationY;
          worksGroup.add(built.group);
          entry = {
            group: built.group,
            hoverRing: built.hoverRing,
            targetPos: new THREE.Vector3(sp.x, sp.y, sp.z),
            targetRotY: sp.rotationY,
            floatPhase: sp.floatPhase,
            floatAmp: sp.floatAmplitude,
            dispose: built.dispose,
          };
          monolithEntries.set(w.id, entry);
        } else {
          entry.targetPos.set(sp.x, sp.y, sp.z);
          entry.targetRotY = sp.rotationY;
          entry.floatPhase = sp.floatPhase;
          entry.floatAmp = sp.floatAmplitude;
        }

        const hitMesh = entry.group.children.find((c) => c.userData?.workId === w.id) as
          | THREE.Mesh
          | undefined;
        if (hitMesh) interactableMeshes.push(hitMesh);
      }

      // Rebuild Topic Pavilion Rings in constellation mode
      clearAnchors();
      if (modeToUse === 'constellation') {
        const anchors = computeTopicAnchors(activeWorks);
        for (const a of anchors) {
          const plaqueTex = createTopicPlaqueTexture(a.topic, a.count, a.accentHex, maxAnisotropy);
          const plaqueGeo = new THREE.PlaneGeometry(4.2, 1.05);
          const plaqueMat = new THREE.MeshBasicMaterial({
            map: plaqueTex,
            transparent: true,
            side: THREE.FrontSide,
          });
          const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
          plaque.position.set(a.x, 8.2, a.z);
          plaque.lookAt(camera.position.x, 8.2, camera.position.z);
          anchorsGroup.add(plaque);
          plaqueMeshes.push(plaque);

          const ringGeo = new THREE.TorusGeometry(4.4, 0.045, 12, 48);
          const ringMat = new THREE.MeshStandardMaterial({
            color: a.accentHex,
            emissive: a.accentHex,
            emissiveIntensity: 0.7,
            roughness: 0.3,
            metalness: 0.6,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(a.x, 0.12, a.z);
          anchorsGroup.add(ring);

          // Subtle architectural floor beam connecting center core to topic pavilion
          const lineGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0.08, 0),
            new THREE.Vector3(a.x, 0.08, a.z),
          ]);
          const lineMat = new THREE.LineBasicMaterial({
            color: a.accentHex,
            transparent: true,
            opacity: 0.32,
          });
          const guideLine = new THREE.Line(lineGeo, lineMat);
          anchorsGroup.add(guideLine);

          anchorDisposables.push(plaqueTex, plaqueGeo, plaqueMat, ringGeo, ringMat, lineGeo, lineMat);
        }
      }
    };

    rebuildSceneWorks(layoutMode);

    const handleRebuildEvent = (ev: Event) => {
      const custom = ev as CustomEvent<{ layoutMode: SpatialLayoutMode }>;
      rebuildSceneWorks(custom.detail?.layoutMode || currentLayoutMode);
    };

    const handleFlyEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        selectedTopic: string;
        selectedWorkId: string | null;
        cameraResetNonce: number;
      }>).detail;
      if (!detail) return;

      if (detail.selectedWorkId) {
        const sp = currentPositions.get(detail.selectedWorkId);
        if (sp) {
          const dirLen = Math.hypot(sp.x, sp.z) || 1;
          const nx = sp.x / dirLen;
          const nz = sp.z / dirLen;
          _camGoalTarget.set(sp.x, sp.y, sp.z);
          _camGoalPos.set(sp.x + nx * 6.5, sp.y + 0.9, sp.z + nz * 6.5);
          cameraTransitionActive = true;
          return;
        }
      }

      if (detail.selectedTopic && detail.selectedTopic !== 'ALL') {
        const anchors = computeTopicAnchors(worksRef.current);
        const anchor = anchors.find((a) => a.topic === detail.selectedTopic);
        if (anchor) {
          const len = Math.hypot(anchor.x, anchor.z) || 1;
          const nx = anchor.x / len;
          const nz = anchor.z / len;
          _camGoalTarget.set(anchor.x, 4.4, anchor.z);
          _camGoalPos.set(anchor.x + nx * 12.5, 8.8, anchor.z + nz * 12.5);
          cameraTransitionActive = true;
          return;
        }
      }

      // Overview camera
      _camGoalTarget.set(0, 3.6, 0);
      _camGoalPos.set(0, 13.5, 31.5);
      cameraTransitionActive = true;
    };

    container.addEventListener('gallery:rebuild', handleRebuildEvent);
    container.addEventListener('gallery:fly', handleFlyEvent);

    // Raycasting & Pointer interaction (layer 1 only)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;
    let lastHoveredId: string | null = null;

    const updateNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 45) return;
      lastHoverTime = now;

      updateNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactableMeshes, false);

      if (hits.length > 0) {
        const hitId = hits[0].object.userData.workId as string;
        renderer.domElement.style.cursor = 'pointer';
        if (hitId !== lastHoveredId) {
          lastHoveredId = hitId;
          const found = worksRef.current.find((w) => w.id === hitId) || null;
          onHoverWorkRef.current(found, { x: e.clientX, y: e.clientY });
        }
      } else {
        renderer.domElement.style.cursor = 'grab';
        if (lastHoveredId !== null) {
          lastHoveredId = null;
          onHoverWorkRef.current(null);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Was an orbit drag, not a click

      updateNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactableMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.workId as string;
        const found = worksRef.current.find((w) => w.id === hitId);
        if (found) onSelectWorkRef.current(found);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Keyboard navigation (WASD / Arrow keys orbit/pan)
    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      pressedKeys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop with mandatory Software WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Rotate Grokbot Curator Core
      coreHandle.innerRing.rotation.y = elapsed * 0.45;
      coreHandle.innerRing.rotation.x = Math.sin(elapsed * 0.5) * 0.35;
      coreHandle.outerRing.rotation.z = -elapsed * 0.32;
      coreHandle.outerRing.rotation.y = elapsed * 0.22;
      coreHandle.fins.forEach((fin, idx) => {
        fin.position.y = 3.1 + Math.sin(elapsed * 1.4 + idx * 1.5) * 0.18;
      });

      // Float & smoothly damp monolith positions
      const dampLambda = 1 - Math.exp(-5.5 * delta);
      for (const entry of monolithEntries.values()) {
        const floatY = Math.sin(elapsed * 1.15 + entry.floatPhase) * entry.floatAmp;
        entry.group.position.x = THREE.MathUtils.lerp(entry.group.position.x, entry.targetPos.x, dampLambda);
        entry.group.position.y = THREE.MathUtils.lerp(
          entry.group.position.y,
          entry.targetPos.y + floatY,
          dampLambda
        );
        entry.group.position.z = THREE.MathUtils.lerp(entry.group.position.z, entry.targetPos.z, dampLambda);
        entry.group.rotation.y = THREE.MathUtils.lerp(entry.group.rotation.y, entry.targetRotY, dampLambda);
        entry.hoverRing.rotation.z = elapsed * 0.9;
      }

      // Drift ambient motes
      for (let i = 0; i < moteSeeds.length; i++) {
        const s = moteSeeds[i];
        const a = s.angle + elapsed * s.speed * 0.25;
        _moteDummy.position.set(
          Math.cos(a) * s.radius,
          s.baseY + Math.sin(elapsed * 0.9 + i) * 0.45,
          Math.sin(a) * s.radius
        );
        _moteDummy.rotation.set(elapsed * 0.5 + i, elapsed * 0.3, 0);
        _moteDummy.updateMatrix();
        moteMesh.setMatrixAt(i, _moteDummy.matrix);
      }
      moteMesh.instanceMatrix.needsUpdate = true;

      // Keyboard gentle orbit
      if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) {
        camera.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, delta * 0.75);
        cameraTransitionActive = false;
      }
      if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) {
        camera.position.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -delta * 0.75);
        cameraTransitionActive = false;
      }

      // Scripted camera flight with exponential damping
      if (cameraTransitionActive) {
        const k = 1 - Math.exp(-7.5 * delta);
        camera.position.lerp(_camGoalPos, k);
        controls.target.lerp(_camGoalTarget, k);
        if (camera.position.distanceTo(_camGoalPos) < 0.15 && controls.target.distanceTo(_camGoalTarget) < 0.1) {
          cameraTransitionActive = false;
        }
      }

      controls.update();

      // Keep Topic plaques facing viewer cleanly so Hebrew titles are never mirrored
      for (let i = 0; i < plaqueMeshes.length; i++) {
        const pm = plaqueMeshes[i];
        pm.lookAt(camera.position.x, pm.position.y, camera.position.z);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    // Initialize ambient mote transforms and camera target before first frame
    for (let i = 0; i < moteSeeds.length; i++) {
      const s = moteSeeds[i];
      _moteDummy.position.set(
        Math.cos(s.angle) * s.radius,
        s.baseY,
        Math.sin(s.angle) * s.radius
      );
      _moteDummy.rotation.set(i, 0, 0);
      _moteDummy.updateMatrix();
      moteMesh.setMatrixAt(i, _moteDummy.matrix);
    }
    moteMesh.instanceMatrix.needsUpdate = true;
    controls.update();

    if (isSoftwareGl) {
      // Draw first frame immediately, then pace via afterDraw
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      container.removeEventListener('gallery:rebuild', handleRebuildEvent);
      container.removeEventListener('gallery:fly', handleFlyEvent);
      for (const entry of monolithEntries.values()) {
        entry.dispose();
      }
      monolithEntries.clear();
      clearAnchors();
      floorTex.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      envRT.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    mountRef.current?.dispatchEvent(new CustomEvent('gallery:rebuild', { detail: { layoutMode } }));
  }, [works, layoutMode]);

  // Fly camera when selectedTopic, selectedWorkId, or cameraResetNonce changes
  useEffect(() => {
    const detail = { selectedTopic, selectedWorkId, cameraResetNonce };
    mountRef.current?.dispatchEvent(new CustomEvent('gallery:fly', { detail }));
  }, [selectedTopic, selectedWorkId, cameraResetNonce]);

  if (webglError) {
    return (
      <div
        data-testid="gallery-3d-fallback"
        className="w-full h-full flex flex-col items-center justify-center bg-[#090B10] text-center px-6"
      >
        <h2 className="font-display text-2xl font-semibold text-white mb-2">
          תצוגת תלת-ממד בהמתנה
        </h2>
        <p className="text-slate-400 max-w-md text-sm">
          הדפדפן חסם זמנית את האצת ה-WebGL. ניתן עדיין לגלוש, לסנן ולהעלות עבודות ל-Google Drive דרך הדשבורד.
        </p>
      </div>
    );
  }

  return <div ref={mountRef} data-testid="gallery-3d-canvas" className="w-full h-full select-none" />;
}
