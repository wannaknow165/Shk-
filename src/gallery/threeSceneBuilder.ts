import * as THREE from 'three';
import { GalleryWork, WORK_TYPE_META } from './types';

const _textureLoader = new THREE.TextureLoader();
_textureLoader.setCrossOrigin('anonymous');

export interface GrokbotCoreHandle {
  group: THREE.Group;
  innerRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  visorCore: THREE.Mesh;
  fins: THREE.Mesh[];
}

/**
 * Generates a tileable architectural brushed-floor CanvasTexture (sRGB) with concentric museum calibration rings.
 */
export function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  grad.addColorStop(0, '#181D29');
  grad.addColorStop(0.45, '#10141D');
  grad.addColorStop(1, '#090B10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Fine architectural concentric rings
  const radii = [90, 165, 245, 330, 415, 485];
  radii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(229, 169, 60, 0.22)' : 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = idx === 1 ? 2.2 : 1.2;
    ctx.stroke();
  });

  // Radial architectural sector spokes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 90, cy + Math.sin(angle) * 90);
    ctx.lineTo(cx + Math.cos(angle) * 490, cy + Math.sin(angle) * 490);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a crisp procedural artwork/document preview CanvasTexture used both as immediate fallback
 * and for non-image items (PDFs, 3D CAD schematics, audio tracks, videos without poster frames).
 */
export function createWorkFallbackTexture(work: GalleryWork, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const meta = WORK_TYPE_META[work.type];

  // Obsidian architectural backing
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#141923');
  bg.addColorStop(1, '#0B0E14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural drafting grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 32; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 32; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Accent header line
  ctx.fillStyle = meta.accentHex;
  ctx.fillRect(40, 44, 96, 4);

  // Geometric emblem by type
  ctx.save();
  ctx.translate(w / 2, 235);
  ctx.strokeStyle = meta.accentHex;
  ctx.lineWidth = 2.5;

  if (work.type === 'document') {
    ctx.strokeRect(-58, -74, 116, 148);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.08)';
    ctx.fillRect(-58, -74, 116, 148);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(-36, -38 + i * 24, i === 4 ? 48 : 72, 6);
    }
  } else if (work.type === 'audio') {
    for (let i = -5; i <= 5; i++) {
      const barH = 26 + Math.abs(Math.cos(i * 0.7)) * 78;
      ctx.fillStyle = meta.accentHex;
      ctx.fillRect(i * 15 - 4, -barH / 2, 8, barH);
    }
  } else if (work.type === 'model3d') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = Math.cos(a) * 68;
      const py = Math.sin(a) * 68;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(0, 0);
    ctx.lineTo(59, 34);
    ctx.moveTo(0, 0);
    ctx.lineTo(-59, 34);
    ctx.stroke();
  } else if (work.type === 'video') {
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, -26);
    ctx.lineTo(30, 0);
    ctx.lineTo(-18, 26);
    ctx.closePath();
    ctx.fillStyle = meta.accentHex;
    ctx.fill();
  } else {
    ctx.strokeRect(-68, -52, 136, 104);
    ctx.beginPath();
    ctx.arc(-28, -14, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-58, 42);
    ctx.lineTo(-10, -4);
    ctx.lineTo(22, 26);
    ctx.lineTo(44, 6);
    ctx.lineTo(62, 42);
    ctx.stroke();
  }
  ctx.restore();

  // Type label
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = meta.accentHex;
  ctx.font = '600 20px Heebo, sans-serif';
  ctx.fillText(meta.label, w / 2, 390);

  // Title (wrapped cleanly)
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 30px Heebo, sans-serif';
  const words = work.title.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > w - 84 && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  lines.slice(0, 3).forEach((line, idx) => {
    ctx.fillText(line, w / 2, 452 + idx * 40);
  });

  // Topic footer
  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.font = '500 18px Heebo, sans-serif';
  ctx.fillText(work.topic, w / 2, 590);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a suspended Topic Pavilion plaque texture (sRGB).
 */
export function createTopicPlaqueTexture(
  topic: string,
  count: number,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1119';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.fillStyle = accentHex;
  ctx.fillRect(24, 24, 8, canvas.height - 48);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 38px Heebo, sans-serif';
  ctx.fillText(topic, canvas.width / 2, 82);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 22px Heebo, sans-serif';
  ctx.fillText(`${count} עבודות מרחפות`, canvas.width / 2, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds the 10-part Central Grokbot Curator Core sculpture at the gallery center.
 */
export function createGrokbotCoreGroup(isSoftwareGl: boolean): GrokbotCoreHandle {
  const group = new THREE.Group();
  group.name = 'GrokbotCuratorCore';

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.58,
    metalness: 0.35,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4b4,
    roughness: 0.24,
    metalness: 0.9,
  });

  const bronzeGoldMat = new THREE.MeshStandardMaterial({
    color: 0xd99b38,
    roughness: 0.18,
    metalness: 0.94,
  });

  const visorCoreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.4,
    roughness: 0.12,
    metalness: 0.2,
  });

  // 1. Stepped architectural plinth base (grounded at y=0)
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.45, 32), obsidianMat);
  baseLower.position.y = 0.225;
  baseLower.receiveShadow = !isSoftwareGl;
  group.add(baseLower);

  const baseUpper = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.9, 0.42, 32), titaniumMat);
  baseUpper.position.y = 0.65;
  group.add(baseUpper);

  // 2. Sculpted central robotic spine
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 2.6, 16), obsidianMat);
  spine.position.y = 2.05;
  group.add(spine);

  // 3. Beveled collar torus
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.12, 16, 36), bronzeGoldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 3.25;
  group.add(collar);

  // 4. Sculpted robotic head silhouette (extruded beveled hex prism)
  const headShape = new THREE.Shape();
  const hr = 0.95;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * hr;
    const y = Math.sin(a) * hr * 1.15;
    if (i === 0) headShape.moveTo(x, y);
    else headShape.lineTo(x, y);
  }
  headShape.closePath();

  const headGeo = new THREE.ExtrudeGeometry(headShape, {
    depth: 0.75,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 3,
  });
  headGeo.center();
  const head = new THREE.Mesh(headGeo, obsidianMat);
  head.position.y = 4.35;
  head.castShadow = !isSoftwareGl;
  group.add(head);

  // 5. Optical visor slit & crystal core
  const visorCore = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.96), visorCoreMat);
  visorCore.position.y = 4.42;
  group.add(visorCore);

  // 6. Dual counter-rotating gyroscopic gimbal rings
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.075, 16, 64), bronzeGoldMat);
  innerRing.position.y = 4.35;
  group.add(innerRing);

  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.06, 16, 64), titaniumMat);
  outerRing.position.y = 4.35;
  outerRing.rotation.x = Math.PI / 3;
  group.add(outerRing);

  // 7-10. Four hovering robotic stabilizer fins around the core
  const fins: THREE.Mesh[] = [];
  const finGeo = new THREE.BoxGeometry(0.18, 1.35, 0.52);
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, i % 2 === 0 ? titaniumMat : bronzeGoldMat);
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 1.65, 3.1, Math.sin(a) * 1.65);
    fin.rotation.y = -a;
    group.add(fin);
    fins.push(fin);
  }

  return { group, innerRing, outerRing, visorCore, fins };
}

/**
 * Builds a 7-part floating robotic exhibition monolith for a GalleryWork.
 */
export function createArtworkMonolithGroup(
  work: GalleryWork,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): { group: THREE.Group; hitMesh: THREE.Mesh; hoverRing: THREE.Mesh; dispose: () => void } {
  const group = new THREE.Group();
  const meta = WORK_TYPE_META[work.type];

  const aspect = THREE.MathUtils.clamp(work.aspectRatio || 1.0, 0.65, 1.75);
  const frameW = aspect >= 1 ? 3.2 : 2.55;
  const frameH = frameW / aspect;
  const clampedH = THREE.MathUtils.clamp(frameH, 2.0, 3.6);

  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Primary dark brushed-titanium chassis frame
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1a202c,
    roughness: 0.28,
    metalness: 0.85,
  });
  disposables.push(chassisMat);

  const chassisGeo = new THREE.BoxGeometry(frameW + 0.34, clampedH + 0.42, 0.22);
  disposables.push(chassisGeo);
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  chassis.castShadow = !isSoftwareGl;
  group.add(chassis);

  // 2. Matte carbon robotic clamp brackets (top & bottom, roughness delta >= 0.4)
  const clampMat = new THREE.MeshStandardMaterial({
    color: 0x0f131b,
    roughness: 0.72,
    metalness: 0.2,
  });
  disposables.push(clampMat);

  const clampGeo = new THREE.BoxGeometry(frameW * 0.56, 0.18, 0.32);
  disposables.push(clampGeo);
  const topClamp = new THREE.Mesh(clampGeo, clampMat);
  topClamp.position.y = clampedH / 2 + 0.24;
  group.add(topClamp);

  const bottomClamp = new THREE.Mesh(clampGeo, clampMat);
  bottomClamp.position.y = -(clampedH / 2 + 0.24);
  group.add(bottomClamp);

  // 3. Type-coded luminous accent bar along lower rail
  const accentMat = new THREE.MeshStandardMaterial({
    color: meta.accentNumber,
    emissive: meta.accentNumber,
    emissiveIntensity: 1.1,
    roughness: 0.2,
    metalness: 0.4,
  });
  disposables.push(accentMat);

  const accentGeo = new THREE.BoxGeometry(frameW * 0.72, 0.06, 0.26);
  disposables.push(accentGeo);
  const accentBar = new THREE.Mesh(accentGeo, accentMat);
  accentBar.position.set(0, -(clampedH / 2 + 0.11), 0.04);
  group.add(accentBar);

  // 4. Recessed high-contrast exhibition art canvas
  const fallbackTexture = createWorkFallbackTexture(work, maxAnisotropy);
  disposables.push(fallbackTexture);

  const artMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: fallbackTexture,
    roughness: 0.42,
    metalness: 0.05,
  });
  disposables.push(artMat);

  if (work.previewUrl) {
    _textureLoader.load(
      work.previewUrl,
      (loadedTex) => {
        loadedTex.colorSpace = THREE.SRGBColorSpace;
        loadedTex.anisotropy = maxAnisotropy;
        loadedTex.needsUpdate = true;
        artMat.map = loadedTex;
        artMat.needsUpdate = true;
        disposables.push(loadedTex);
      },
      undefined,
      () => {
        // Keep crisp procedural fallbackTexture silently on network/CORS error
      }
    );
  }

  const artGeo = new THREE.PlaneGeometry(frameW, clampedH);
  disposables.push(artGeo);
  const frontArt = new THREE.Mesh(artGeo, artMat);
  frontArt.position.z = 0.12;
  group.add(frontArt);

  // Double-sided museum vitrine so orbiting 360° always shows vivid artwork
  const backArt = new THREE.Mesh(artGeo, artMat);
  backArt.position.z = -0.12;
  backArt.rotation.y = Math.PI;
  group.add(backArt);

  // 5. Front & back optical glass panes
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.85,
    transparent: true,
    opacity: isSoftwareGl ? 0.16 : 1,
    ior: 1.5,
    thickness: 0.15,
    depthWrite: false,
  });
  disposables.push(glassMat);
  const glassPane = new THREE.Mesh(artGeo, glassMat);
  glassPane.position.z = 0.145;
  glassPane.renderOrder = 2;
  group.add(glassPane);

  const backGlassPane = new THREE.Mesh(artGeo, glassMat);
  backGlassPane.position.z = -0.145;
  backGlassPane.rotation.y = Math.PI;
  backGlassPane.renderOrder = 2;
  group.add(backGlassPane);

  // 6. Floating hover thruster ring underneath the monolith
  const hoverRingGeo = new THREE.TorusGeometry(frameW * 0.34, 0.038, 12, 32);
  disposables.push(hoverRingGeo);
  const hoverRing = new THREE.Mesh(hoverRingGeo, accentMat);
  hoverRing.rotation.x = Math.PI / 2;
  hoverRing.position.y = -(clampedH / 2 + 0.45);
  group.add(hoverRing);

  // 7. Simplified invisible raycast hit-box on Layer 1
  const hitGeo = new THREE.BoxGeometry(frameW + 0.5, clampedH + 0.65, 0.65);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(hitGeo, hitMat);
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.layers.set(1);
  hitMesh.userData.workId = work.id;
  group.add(hitMesh);

  return {
    group,
    hitMesh,
    hoverRing,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
