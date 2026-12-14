import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Layers, Box, Flame, Cpu, CheckCircle2 } from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';
import {
  computeBenchCadCaeCam,
  computeMalusCascade,
  computeMichelsonIntensity,
  computeSnellFresnel,
} from '../gbs/opticsLab';
import { validateOpticalGeometry } from '../vuc/opticalGeometricValidator';
import { CAD_CAE_CAM_LABELS } from './cadCaeCamLabels';

type EngineeringMode = 'cad' | 'cae' | 'cam' | 'assembled';
type ViewDimension = '3d' | '2d';
type CameraPreset = 'iso' | 'top' | 'front';

interface CadCaeCamViewportProps {
  spec: GBSInstanceSpec;
  onRegisterCapture?: (captureFn: (() => string | null) | null) => void;
}

function createRoundedPlateShape(width: number, depth: number, radius: number): THREE.Shape {
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return shape;
}

function createBreadboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }
  for (let y = 24; y < 320; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = '600 12px monospace';
  ctx.fillText('PARAMETRIX GBS-ARM64 · AL 6061-T6 · ABCD + GAUSSIAN CAD', 18, 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEsp32PcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f3d2e';
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(20 + i * 20, 12);
    ctx.bezierCurveTo(20 + i * 20, 44, 40 + i * 16, 44, 40 + i * 16, 70);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('ESP32-OPTIC-BRIDGE', 14, 144);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildBiconvexLensGeometry(
  profileSamples: Array<{ rMm: number; zFrontMm: number; zBackMm: number }>,
  scalePerMm: number,
): THREE.LatheGeometry {
  // LatheGeometry revolves around +Y axis; rotateZ(PI/2) aligns optical axis to +X
  const pts: THREE.Vector2[] = [];
  for (const s of profileSamples) {
    pts.push(new THREE.Vector2(Math.max(0.0001, s.rMm * scalePerMm), s.zFrontMm * scalePerMm));
  }
  for (let i = profileSamples.length - 1; i >= 0; i--) {
    const s = profileSamples[i];
    pts.push(new THREE.Vector2(Math.max(0.0001, s.rMm * scalePerMm), s.zBackMm * scalePerMm));
  }
  return new THREE.LatheGeometry(pts, 48);
}

function buildParabolicMirrorGeometry(radiusMm: number, focalMm: number, thicknessMm: number, scalePerMm: number): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const r = (i / steps) * radiusMm;
    const zFront = (r * r) / (4 * focalMm);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * scalePerMm), zFront * scalePerMm));
  }
  for (let i = steps; i >= 0; i--) {
    const r = (i / steps) * radiusMm;
    const zBack = -thicknessMm;
    pts.push(new THREE.Vector2(Math.max(0.0001, r * scalePerMm), zBack * scalePerMm));
  }
  return new THREE.LatheGeometry(pts, 44);
}

export const CadCaeCamViewport: React.FC<CadCaeCamViewportProps> = ({ spec, onRegisterCapture }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [viewDim, setViewDim] = useState<ViewDimension>('3d');
  const [mode, setMode] = useState<EngineeringMode>('assembled');
  const [exploded, setExploded] = useState<number>(0);
  const [camPreset, setCamPreset] = useState<CameraPreset>('iso');
  const [dockVisible, setDockVisible] = useState<boolean>(true);
  const [ledCurrentMa, setLedCurrentMa] = useState<number>(22);
  const [analyzerDeg, setAnalyzerDeg] = useState<number>(30);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  const modeRef = useRef<EngineeringMode>(mode);
  const explodedTargetRef = useRef<number>(exploded);
  const camTargetPresetRef = useRef<{ preset: CameraPreset; dirty: boolean }>({ preset: 'iso', dirty: false });
  const requestRenderRef = useRef<(() => void) | null>(null);

  const meanTransmissivity = useMemo(
    () => spec.transmissivity.reduce((a, b) => a + b, 0) / Math.max(1, spec.transmissivity.length),
    [spec.transmissivity],
  );
  const benchMetrics = useMemo(() => computeBenchCadCaeCam(ledCurrentMa, 24), [ledCurrentMa]);
  const snellData = useMemo(() => computeSnellFresnel(1.0, 1.517, 45), []);
  const malusOut = useMemo(() => computeMalusCascade(1.0, [0, analyzerDeg]), [analyzerDeg]);
  const michelsonOut = useMemo(() => computeMichelsonIntensity(1.0, analyzerDeg * 3.5, 632.8, 0.92), [analyzerDeg]);
  const opticalReport = useMemo(() => validateOpticalGeometry(spec), [spec]);

  useEffect(() => {
    modeRef.current = mode;
    if (mode === 'assembled') {
      setExploded(0);
      explodedTargetRef.current = 0;
    } else if (mode === 'cad' && explodedTargetRef.current === 0) {
      setExploded(0.45);
      explodedTargetRef.current = 0.45;
    }
    requestRenderRef.current?.();
  }, [mode]);

  useEffect(() => {
    explodedTargetRef.current = exploded;
    requestRenderRef.current?.();
  }, [exploded]);

  const handleCameraPreset = (preset: CameraPreset) => {
    setCamPreset(preset);
    camTargetPresetRef.current = { preset, dirty: true };
    requestRenderRef.current?.();
  };

  useEffect(() => {
    if (viewDim !== '3d') {
      onRegisterCapture?.(null);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      onRegisterCapture?.(null);
      return;
    }

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(360, container.clientHeight);
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.Fog(0xf1f5f9, 14, 34);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(5.4, 4.1, 5.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(0, 0.45, 0);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 0.8);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.9);
    keyLight.position.set(5.5, 8.5, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.02 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 32, 0xcbd5e1, 0xe2e8f0);
    grid.position.y = 0.005;
    scene.add(grid);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const breadboardTex = createBreadboardTexture();
    breadboardTex.anisotropy = maxAniso;
    const pcbTex = createEsp32PcbTexture();
    pcbTex.anisotropy = maxAniso;

    const matAlBase = new THREE.MeshStandardMaterial({
      map: breadboardTex,
      roughness: 0.38,
      metalness: 0.82,
    });
    const matHousingAl = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.32,
      metalness: 0.86,
    });
    const matBrass = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.24,
      metalness: 0.92,
    });
    const matGlass = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.04,
      metalness: 0.0,
      transmission: isSoftwareGl ? 0 : 0.92,
      transparent: true,
      opacity: isSoftwareGl ? 0.52 : 1.0,
      ior: 1.517,
      thickness: 0.55,
      clearcoat: 1.0,
    });
    const matMirrorCoat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.06,
      metalness: 0.98,
    });
    const matPcb = new THREE.MeshStandardMaterial({
      map: pcbTex,
      roughness: 0.52,
      metalness: 0.22,
    });
    const matCoverLid = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const matLedGlow = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0284c7,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const matGaussianBeam = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.36,
      roughness: 0.1,
      depthWrite: false,
    });
    const matWaveguideCore = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0369a1,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.15,
    });

    // Scale: 1 scene unit = 50 mm -> 240x140 mm = 4.8 x 2.8 units
    const scalePerMm = 1 / 50;
    const assembly = new THREE.Group();
    scene.add(assembly);

    // 1. Machined Rounded-Corner Beveled Breadboard (ExtrudeGeometry, NO BoxGeometry)
    const baseGroup = new THREE.Group();
    const plateShape = createRoundedPlateShape(4.8, 2.8, 0.24);
    const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 4,
      curveSegments: 18,
    });
    plateGeo.rotateX(Math.PI / 2);
    const plate = new THREE.Mesh(plateGeo, matAlBase);
    plate.position.y = 0.3;
    plate.castShadow = true;
    plate.receiveShadow = true;
    baseGroup.add(plate);

    // Vibration-damping cylindrical rubber feet
    const footGeo = new THREE.CylinderGeometry(0.16, 0.19, 0.08, 24);
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88, metalness: 0.05 });
    for (const [fx, fz] of [
      [-2.05, -1.05],
      [2.05, -1.05],
      [-2.05, 1.05],
      [2.05, 1.05],
    ]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(fx, 0.04, fz);
      foot.castShadow = true;
      baseGroup.add(foot);
    }

    // M6 tapped grid holes
    const boreGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.02, 16);
    const boreMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.2 });
    const bores = new THREE.InstancedMesh(boreGeo, boreMat, 24);
    const dummy = new THREE.Object3D();
    let bIdx = 0;
    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        dummy.position.set(-2.0 + ix * 0.8, 0.326, -1.0 + iz * 0.66);
        dummy.updateMatrix();
        bores.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    bores.computeBoundingSphere();
    baseGroup.add(bores);
    assembly.add(baseGroup);

    // 2. Cylindrical Precision Source + Kinematic Ring Mount + Exact Biconvex N-BK7 Lens (LatheGeometry)
    const sourceGroup = new THREE.Group();
    const srcPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 32), matHousingAl);
    srcPedestal.position.set(-1.72, 0.43, 0);
    srcPedestal.castShadow = true;
    sourceGroup.add(srcPedestal);

    const srcBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.62, 32), matHousingAl);
    srcBarrel.rotation.z = Math.PI / 2;
    srcBarrel.position.set(-1.62, 0.72, 0);
    srcBarrel.castShadow = true;
    sourceGroup.add(srcBarrel);

    const srcBrassCollar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 16, 36), matBrass);
    srcBrassCollar.rotation.y = Math.PI / 2;
    srcBrassCollar.position.set(-1.32, 0.72, 0);
    sourceGroup.add(srcBrassCollar);

    const ledEmitter = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), matLedGlow);
    ledEmitter.position.set(-1.34, 0.72, 0);
    sourceGroup.add(ledEmitter);

    // Biconvex Collimating Lens built from real opticalReport.lens_profile sagitta curve
    const biconvexGeo = buildBiconvexLensGeometry(opticalReport.lens_profile.profileSamples, scalePerMm * 1.15);
    const lensMountRing = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.036, 16, 40), matHousingAl);
    lensMountRing.rotation.y = Math.PI / 2;
    lensMountRing.position.set(-0.92, 0.72, 0);
    sourceGroup.add(lensMountRing);

    const lensPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.32, 20), matBrass);
    lensPost.position.set(-0.92, 0.45, 0);
    sourceGroup.add(lensPost);

    const collimatingLens = new THREE.Mesh(biconvexGeo, matGlass);
    collimatingLens.rotation.z = -Math.PI / 2;
    collimatingLens.position.set(-0.92, 0.72, 0);
    collimatingLens.renderOrder = 2;
    sourceGroup.add(collimatingLens);
    assembly.add(sourceGroup);

    // 3. Curved Photonic Chip (Mach-Zehnder Clements S-Bend Waveguides from GBS couplings) + Cylindrical Rotary Stage
    const bsGroup = new THREE.Group();
    const stageBase = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.64, 0.14, 40), matHousingAl);
    stageBase.position.set(0.05, 0.39, 0.0);
    stageBase.castShadow = true;
    bsGroup.add(stageBase);

    const stageRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.025, 16, 48), matBrass);
    stageRing.rotation.x = Math.PI / 2;
    stageRing.position.set(0.05, 0.46, 0.0);
    bsGroup.add(stageRing);

    // Rounded SiN photonic substrate wafer disc
    const waferShape = createRoundedPlateShape(1.55, 0.92, 0.16);
    const waferGeo = new THREE.ExtrudeGeometry(waferShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 16,
    });
    waferGeo.rotateX(Math.PI / 2);
    const waferMesh = new THREE.Mesh(waferGeo, matGlass);
    waferMesh.position.set(0.05, 0.56, 0.0);
    bsGroup.add(waferMesh);

    // Render curved S-bend directional couplers directly from VUC opticalReport.waveguide_segments
    for (const wg of opticalReport.waveguide_segments) {
      const pts = wg.controlPointsMm.map(
        (p) => new THREE.Vector3(0.05 + p.xMm * (scalePerMm * 0.6), 0.585 + p.zMm * 0.02, p.yMm * (scalePerMm * 1.15)),
      );
      const curve = new THREE.CatmullRomCurve3(pts);
      const wgMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.016, 10, false), matWaveguideCore);
      bsGroup.add(wgMesh);
    }

    // Dielectric 45-degree splitter dome ring
    const splitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 14, 36), matBrass);
    splitterRing.position.set(0.05, 0.74, 0);
    splitterRing.rotation.y = Math.PI / 4;
    bsGroup.add(splitterRing);

    const splitterFilm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.016, 32), matGlass);
    splitterFilm.rotation.x = Math.PI / 2;
    splitterFilm.rotation.z = Math.PI / 4;
    splitterFilm.position.set(0.05, 0.74, 0);
    bsGroup.add(splitterFilm);
    assembly.add(bsGroup);

    // 4. Parabolic Concave Mirror + Curved Fiber Coupler + Photodiode Receiver (LatheGeometry + Torus)
    const detectorGroup = new THREE.Group();
    const mirrorPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.36, 20), matHousingAl);
    mirrorPost.position.set(1.22, 0.49, 0.0);
    detectorGroup.add(mirrorPost);

    const mirrorGeo = buildParabolicMirrorGeometry(14, 68, 3.2, scalePerMm * 1.0);
    const parabolicMirror = new THREE.Mesh(mirrorGeo, matMirrorCoat);
    parabolicMirror.rotation.z = Math.PI / 2;
    parabolicMirror.position.set(1.24, 0.72, 0.0);
    parabolicMirror.castShadow = true;
    detectorGroup.add(parabolicMirror);

    const mirrorBezel = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.028, 16, 40), matHousingAl);
    mirrorBezel.rotation.y = Math.PI / 2;
    mirrorBezel.position.set(1.24, 0.72, 0.0);
    detectorGroup.add(mirrorBezel);

    const detMountCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.29, 0.42, 32), matHousingAl);
    detMountCyl.position.set(1.78, 0.54, 0.0);
    detMountCyl.castShadow = true;
    detectorGroup.add(detMountCyl);

    const detBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.3, 24), matBrass);
    detBarrel.rotation.z = Math.PI / 2;
    detBarrel.position.set(1.52, 0.72, 0.0);
    detectorGroup.add(detBarrel);

    // Smooth Fiber Return Loop (Arm 2 -> Aux Photodiode)
    const fiberCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.72, 0.24),
      new THREE.Vector3(0.18, 0.7, 0.86),
      new THREE.Vector3(0.95, 0.52, 0.94),
      new THREE.Vector3(1.58, 0.54, 0.26),
    ]);
    const fiberMesh = new THREE.Mesh(new THREE.TubeGeometry(fiberCurve, 36, 0.028, 12, false), matLedGlow);
    detectorGroup.add(fiberMesh);
    assembly.add(detectorGroup);

    // 5. Rounded-Corner ESP32 Controller PCB + Cylindrical Coax SMA Connector
    const pcbGroup = new THREE.Group();
    const pcbShape = createRoundedPlateShape(1.12, 0.7, 0.09);
    const pcbGeo = new THREE.ExtrudeGeometry(pcbShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
      curveSegments: 12,
    });
    pcbGeo.rotateX(Math.PI / 2);
    const pcbBoard = new THREE.Mesh(pcbGeo, matPcb);
    pcbBoard.position.set(-1.35, 0.4, -0.88);
    pcbBoard.castShadow = true;
    pcbGroup.add(pcbBoard);

    const smaConnector = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 18), matBrass);
    smaConnector.rotation.z = Math.PI / 2;
    smaConnector.position.set(-1.92, 0.44, -0.88);
    pcbGroup.add(smaConnector);
    assembly.add(pcbGroup);

    // 6. Machined Arched Polycarbonate Enclosure Cover (Peça Final Montada - ExtrudeGeometry, NO Cube)
    const lidGroup = new THREE.Group();
    const lidShape = createRoundedPlateShape(4.72, 2.72, 0.24);
    const lidGeo = new THREE.ExtrudeGeometry(lidShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 4,
      curveSegments: 18,
    });
    lidGeo.rotateX(Math.PI / 2);
    const lidMesh = new THREE.Mesh(lidGeo, matCoverLid);
    lidMesh.position.set(0, 1.24, 0);
    lidMesh.renderOrder = 3;
    lidGroup.add(lidMesh);

    // Curved arched aluminum stiffener ribs across cover
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.15, 1.24, 0),
      new THREE.Vector3(-1.05, 1.38, 0),
      new THREE.Vector3(0, 1.42, 0),
      new THREE.Vector3(1.05, 1.38, 0),
      new THREE.Vector3(2.15, 1.24, 0),
    ]);
    const archRib = new THREE.Mesh(
      new THREE.TubeGeometry(archCurve, 32, 0.035, 12, false),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.86 }),
    );
    lidGroup.add(archRib);
    assembly.add(lidGroup);

    // 7. Hyperboloid Gaussian Beam Envelope (LatheGeometry from real q-parameter w(z) profile!)
    const beamGroup = new THREE.Group();
    const envPts = opticalReport.gaussian_envelope.map((s) => {
      const xPos = -1.32 + (s.zMm / 210) * 2.55;
      const rScaled = Math.max(0.018, Math.min(0.16, s.waistRadiusMm * 0.095));
      return new THREE.Vector2(rScaled, xPos);
    });
    const gaussianGeo = new THREE.LatheGeometry(envPts, 32);
    const gaussianBeamMesh = new THREE.Mesh(gaussianGeo, matGaussianBeam);
    gaussianBeamMesh.rotation.z = -Math.PI / 2;
    gaussianBeamMesh.position.set(0, 0.72, 0);
    beamGroup.add(gaussianBeamMesh);

    // Central chief optical axis ray
    const chiefRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-1.32, 0.72, 0),
        new THREE.Vector3(1.52, 0.72, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0x0284c7 }),
    );
    beamGroup.add(chiefRay);
    assembly.add(beamGroup);

    // 8. CAM CNC Rounded Toolpath Contour + 24 M6 Helical Peck Drills
    const camGroup = new THREE.Group();
    const contourPts = plateShape.getPoints(36).map((p) => new THREE.Vector3(p.x * 1.02, 0.36, p.y * 1.02));
    contourPts.push(contourPts[0].clone());
    const cutLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(contourPts),
      new THREE.LineBasicMaterial({ color: 0x0284c7 }),
    );
    camGroup.add(cutLine);

    const rapidPoints: THREE.Vector3[] = [];
    for (let ix = 0; ix < 6; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        const px = -2.0 + ix * 0.8;
        const pz = -1.0 + iz * 0.66;
        rapidPoints.push(new THREE.Vector3(px, 0.62, pz));
        rapidPoints.push(new THREE.Vector3(px, 0.22, pz));
        rapidPoints.push(new THREE.Vector3(px, 0.62, pz));
      }
    }
    camGroup.add(
      new THREE.Line(new THREE.BufferGeometry().setFromPoints(rapidPoints), new THREE.LineBasicMaterial({ color: 0xd97706 })),
    );
    camGroup.visible = false;
    assembly.add(camGroup);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let currentExploded = 0;
    let lastTime = performance.now();

    const _targetPos = new THREE.Vector3();
    const _targetLook = new THREE.Vector3(0, 0.45, 0);

    function applyVisualMode() {
      const m = modeRef.current;
      camGroup.visible = m === 'cam';
      beamGroup.visible = m !== 'cam';

      if (m === 'cae') {
        matAlBase.color.setHex(0x60a5fa);
        matHousingAl.color.setHex(0xf97316);
        matPcb.color.setHex(0xef4444);
        matLedGlow.emissive.setHex(0xf59e0b);
      } else {
        matAlBase.color.setHex(0xffffff);
        matHousingAl.color.setHex(0x334155);
        matPcb.color.setHex(0xffffff);
        matLedGlow.emissive.setHex(0x0284c7);
      }
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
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

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        applyVisualMode();

        const targetEx = explodedTargetRef.current;
        currentExploded = THREE.MathUtils.damp(currentExploded, targetEx, 7, dt);

        lidGroup.position.y = currentExploded * 1.45;
        sourceGroup.position.set(-currentExploded * 0.45, currentExploded * 0.35, 0);
        bsGroup.position.y = currentExploded * 0.55;
        detectorGroup.position.set(currentExploded * 0.45, currentExploded * 0.35, 0);
        pcbGroup.position.set(0, currentExploded * 0.42, -currentExploded * 0.35);

        let needsMore = Math.abs(currentExploded - targetEx) > 0.002;

        if (camTargetPresetRef.current.dirty) {
          const p = camTargetPresetRef.current.preset;
          if (p === 'iso') _targetPos.set(5.4, 4.1, 5.6);
          else if (p === 'top') _targetPos.set(0.01, 7.6, 0.01);
          else _targetPos.set(0, 1.6, 7.2);

          camera.position.lerp(_targetPos, 1 - Math.exp(-8 * dt));
          controls.target.lerp(_targetLook, 1 - Math.exp(-8 * dt));
          if (camera.position.distanceTo(_targetPos) < 0.03) {
            camera.position.copy(_targetPos);
            camTargetPresetRef.current.dirty = false;
          } else {
            needsMore = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    requestRenderRef.current = requestRender;
    onRegisterCapture?.(() => {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/jpeg', 0.8);
    });

    controls.addEventListener('change', requestRender);
    controls.addEventListener('start', () => {
      camTargetPresetRef.current.dirty = false;
    });

    const onResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(360, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      onRegisterCapture?.(null);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      breadboardTex.dispose();
      pcbTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, [viewDim, opticalReport, onRegisterCapture]);

  // Precompute 2D SVG Gaussian beam polygon & biconvex lens path directly from VUC opticalReport
  const gaussianSvgPath = useMemo(() => {
    const pts = opticalReport.gaussian_envelope;
    const upper = pts
      .map((s) => {
        const x = 148 + (s.zMm / 210) * 260;
        const y = 184 - Math.min(24, s.waistRadiusMm * 9);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' L ');
    const lower = [...pts]
      .reverse()
      .map((s) => {
        const x = 148 + (s.zMm / 210) * 260;
        const y = 184 + Math.min(24, s.waistRadiusMm * 9);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' L ');
    return `M ${upper} L ${lower} Z`;
  }, [opticalReport.gaussian_envelope]);

  return (
    <div className="space-y-4">
      {/* Mode / Dimension Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Arquitetura 2D / 3D — Óptica Curva Paraxial (MIT ABCD + Feixe Gaussiano + CAD/CAE/CAM)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Lente N-BK7 f={opticalReport.lens_profile.focalLengthMm} mm · R_min guia={opticalReport.metrics.min_waveguide_bend_radius_mm} mm ·{' '}
            {spec.modes} modos · η médio {(meanTransmissivity * 100).toFixed(0)}%
          </p>
          <p role="note" className="text-[11px] text-amber-800 mt-1">
            {CAD_CAE_CAM_LABELS.geometry}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          <button
            type="button"
            onClick={() => setViewDim('3d')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors ${
              viewDim === '3d' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Viewport 3D WebGL
          </button>
          <button
            type="button"
            onClick={() => setViewDim('2d')}
            className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors ${
              viewDim === '2d' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Desenho Técnico 2D CAD
          </button>
        </div>
      </div>

      {/* 3D Viewport Stage (Unobstructed Center + Bottom Collapsible Dock) */}
      {viewDim === '3d' ? (
        <div className="relative w-full h-[500px] sm:h-[560px] bg-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {webglUnavailable ? (
            <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-slate-600">
              WebGL indisponível neste dispositivo. Alterne para &ldquo;Desenho Técnico 2D CAD&rdquo; acima.
            </div>
          ) : (
            <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
          )}

          {/* Minimal Top-Left Spec Label */}
          <div className="pointer-events-none absolute top-3 left-3 bg-white/95 border border-slate-200 rounded-md px-3 py-1.5 text-[11px] font-mono text-slate-800">
            {mode === 'assembled' &&
              `PEÇA FINAL MONTADA · Lente Biconvexa f=${opticalReport.lens_profile.focalLengthMm} mm + Espelho Parabólico`}
            {mode === 'cad' && `CAD 3D PARAMÉTRICO · Vista Explodida ${Math.round(exploded * 100)}%`}
            {mode === 'cae' &&
              `CAE Térmico/Óptico · T_j=${benchMetrics.estimatedJunctionTempC}°C · w_max=${opticalReport.metrics.max_beam_waist_mm} mm`}
            {mode === 'cam' && `CAM CNC 3-Eixos · Contorno arredondado R12 + 24 furos M6 (L=${benchMetrics.toolpathLengthMm} mm)`}
          </div>

          {/* Unified Collapsible Bottom Control Dock */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[94%] max-w-[820px] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockVisible((v) => !v)}
              className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 min-h-[32px] text-[11px] font-medium bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
            >
              {dockVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {dockVisible ? 'Ocultar Controles' : 'Mostrar Controles'}
            </button>

            {dockVisible && (
              <div className="w-full bg-white/95 border border-slate-200 rounded-lg p-3 shadow-sm space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                    <button
                      type="button"
                      onClick={() => setMode('assembled')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded ${
                        mode === 'assembled' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Montada
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('cad')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded ${
                        mode === 'cad' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                      CAD
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('cae')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded ${
                        mode === 'cae' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      CAE
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('cam')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded ${
                        mode === 'cam' ? 'bg-white text-sky-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Cpu className="w-3.5 h-3.5" />
                      CAM
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {(['iso', 'top', 'front'] as CameraPreset[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleCameraPreset(p)}
                        className={`px-2.5 py-1.5 text-[11px] font-mono rounded border ${
                          camPreset === p
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {p === 'iso' ? 'ISO' : p === 'top' ? 'TOPO' : 'FRONTAL'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100 text-xs">
                  <label className="flex items-center gap-3">
                    <span className="text-slate-600 font-medium whitespace-nowrap flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5" />
                      Explosão
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={exploded}
                      onChange={(e) => setExploded(Number(e.target.value))}
                      className="flex-1 accent-sky-600"
                    />
                    <span className="font-mono tabular-nums w-10 text-right text-slate-800">
                      {Math.round(exploded * 100)}%
                    </span>
                  </label>

                  <label className="flex items-center gap-3">
                    <span className="text-slate-600 font-medium whitespace-nowrap">Analisador θ (6.161)</span>
                    <input
                      type="range"
                      min={0}
                      max={90}
                      step={5}
                      value={analyzerDeg}
                      onChange={(e) => setAnalyzerDeg(Number(e.target.value))}
                      className="flex-1 accent-amber-600"
                    />
                    <span className="font-mono tabular-nums w-10 text-right text-slate-800">{analyzerDeg}°</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* 2D Technical Orthographic CAD Blueprint SVG with Curved Optics & Gaussian Envelope */
        <div className="bg-white border border-slate-200 rounded-lg p-4 overflow-x-auto">
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="font-semibold text-slate-900">
              Desenho Técnico Ortográfico 2D (Lente Biconvexa · Envoltória Gaussiana w(z) · Guias S-Bend)
            </span>
            <span className="font-mono text-slate-500">ISO 2768-m · det(ABCD)={opticalReport.metrics.abcd_det.toFixed(6)}</span>
          </div>
          <svg viewBox="0 0 820 420" className="w-full h-auto min-w-[640px]" role="img" aria-label="Desenho 2D CAD óptico-geométrico">
            {/* Top View with rounded corners R12 */}
            <text x={30} y={28} className="fill-slate-800 text-[12px] font-mono font-semibold">
              VISTA SUPERIOR (PLANO XY · 240 × 140 mm · FILLET R12)
            </text>
            <rect x={40} y={44} width={480} height={280} rx={24} ry={24} fill="#f8fafc" stroke="#0f172a" strokeWidth={2} />

            {/* M6 Holes Grid */}
            {Array.from({ length: 6 }).map((_, ix) =>
              Array.from({ length: 4 }).map((__, iz) => (
                <circle
                  key={`h-${ix}-${iz}`}
                  cx={80 + ix * 80}
                  cy={84 + iz * 66}
                  r={5}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth={1.2}
                />
              )),
            )}

            {/* Gaussian beam envelope polygon */}
            <path d={gaussianSvgPath} fill="#38bdf8" fillOpacity={0.22} stroke="#0284c7" strokeWidth={1.2} />

            {/* Cylindrical emitter housing */}
            <rect x={78} y={162} width={54} height={44} rx={10} fill="#e2e8f0" stroke="#0f172a" strokeWidth={1.5} />
            <text x={105} y={188} textAnchor="middle" className="fill-slate-900 text-[10px] font-mono">TX</text>

            {/* Curved biconvex lens */}
            <path d="M 164 156 Q 178 184 164 212 Q 150 184 164 156 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth={1.6} />
            <text x={164} y={148} textAnchor="middle" className="fill-sky-900 text-[9px] font-mono">
              f={opticalReport.lens_profile.focalLengthMm}mm
            </text>

            {/* Rotary wafer & curved S-bend waveguides */}
            <circle cx={280} cy={184} r={54} fill="#e0f2fe" fillOpacity={0.55} stroke="#0284c7" strokeWidth={1.4} />
            {opticalReport.waveguide_segments.map((wg) => {
              const p = wg.controlPointsMm;
              const sx = (v: number) => 280 + v * 0.72;
              const sy = (v: number) => 184 + v * 1.4;
              return (
                <path
                  key={`wg2d-${wg.couplingIndex}`}
                  d={`M ${sx(p[0].xMm)} ${sy(p[0].yMm)} C ${sx(p[1].xMm)} ${sy(p[1].yMm)}, ${sx(p[2].xMm)} ${sy(p[2].yMm)}, ${sx(p[3].xMm)} ${sy(p[3].yMm)}`}
                  fill="none"
                  stroke="#0369a1"
                  strokeWidth={1.8}
                />
              );
            })}

            {/* Parabolic Mirror Arc + Photodiode */}
            <path d="M 402 154 Q 418 184 402 214" fill="none" stroke="#0f172a" strokeWidth={2.6} />
            <circle cx={454} cy={184} r={24} fill="#e2e8f0" stroke="#0284c7" strokeWidth={1.5} />
            <text x={454} y={188} textAnchor="middle" className="fill-slate-900 text-[10px] font-mono">PD</text>

            {/* Rounded ESP32 PCB */}
            <rect x={88} y={62} width={112} height={68} rx={10} fill="#dcfce7" stroke="#15803d" strokeWidth={1.5} />
            <text x={144} y={100} textAnchor="middle" className="fill-emerald-950 text-[10px] font-mono">ESP32 USB-OTG</text>

            {/* Curved fiber return path */}
            <path d="M 280 238 C 290 296, 390 302, 444 206" fill="none" stroke="#d97706" strokeWidth={2} strokeDasharray="5 3" />

            <line x1={40} y1={345} x2={520} y2={345} stroke="#475569" strokeWidth={1} />
            <text x={280} y={362} textAnchor="middle" className="fill-slate-800 text-[11px] font-mono">240.00 ± 0.10 mm (R12)</text>
            <line x1={542} y1={44} x2={542} y2={324} stroke="#475569" strokeWidth={1} />
            <text x={552} y={188} className="fill-slate-800 text-[11px] font-mono">140.00 mm</text>

            {/* Side Section View with arched cover & biconvex lens */}
            <text x={590} y={28} className="fill-slate-800 text-[12px] font-mono font-semibold">
              CORTE LATERAL (XZ)
            </text>
            <rect x={590} y={260} width={200} height={24} rx={5} fill="#cbd5e1" stroke="#0f172a" strokeWidth={1.8} />
            <rect x={605} y={214} width={42} height={42} rx={12} fill="#e2e8f0" stroke="#0f172a" strokeWidth={1.4} />
            <path d="M 672 208 Q 684 234 672 260 Q 660 234 672 208 Z" fill="#bae6fd" stroke="#0284c7" strokeWidth={1.4} />
            <path d="M 744 208 Q 756 234 744 260" fill="none" stroke="#0f172a" strokeWidth={2.4} />
            <path d="M 592 162 Q 690 132 788 162" fill="none" stroke="#334155" strokeWidth={2.2} />
            <text x={690} y={308} textAnchor="middle" className="fill-slate-700 text-[11px] font-mono">Tampa Arqueada · Lente N-BK7</text>
          </svg>
        </div>
      )}

      {/* Deterministic CAD / CAE / CAM + MIT OCW Optical Coupling Readouts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <p role="note" className="lg:col-span-3 text-[11px] text-amber-800">
          {CAD_CAE_CAM_LABELS.estimates}
        </p>
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">CAD &amp; CAE Estrutural / Térmico</h3>
            <label className="text-[11px] font-mono text-slate-600 flex items-center gap-1.5">
              I_LED:
              <input
                type="number"
                min={5}
                max={40}
                value={ledCurrentMa}
                onChange={(e) => setLedCurrentMa(Math.max(5, Math.min(40, Number(e.target.value))))}
                className="w-14 px-1.5 py-0.5 bg-slate-50 border border-slate-200 rounded tabular-nums"
              />
              mA
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1">
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">Massa Al 6061-T6</div>
              <div className="text-slate-900 font-semibold">{benchMetrics.massAluminumKg} kg</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">Temp. Junção Est.</div>
              <div className="text-amber-700 font-semibold">{benchMetrics.estimatedJunctionTempC} °C</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">Folga Gaussiana 3σ</div>
              <div className="text-sky-700 font-semibold">{opticalReport.metrics.min_aperture_clearance}×</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">Deflexão Máxima</div>
              <div className="text-slate-900 font-semibold">{benchMetrics.maxDeflectionMm} mm</div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <h3 className="text-xs font-semibold text-slate-900">
            Regressão Óptica MIT OCW (EXERCICIO_RESOLVIDO)
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums pt-1">
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">2.71 Brewster (N-BK7)</div>
              <div className="text-slate-900 font-semibold">{snellData.brewsterAngleDeg.toFixed(2)}°</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">2.71 ABCD det(M)</div>
              <div className="text-sky-700 font-semibold">{opticalReport.metrics.abcd_det.toFixed(6)}</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">6.161 Malus ({analyzerDeg}°)</div>
              <div className="text-slate-900 font-semibold">{(malusOut * 100).toFixed(2)}% I₀</div>
            </div>
            <div className="p-2 bg-slate-50 rounded">
              <div className="text-[10px] text-slate-500">8.02 Michelson</div>
              <div className="text-slate-900 font-semibold">{(michelsonOut * 100).toFixed(2)}% I₀</div>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-900">CAM CNC 3-Eixos (G-Code)</h3>
            <span className="text-[11px] font-mono text-sky-700 tabular-nums">
              L={benchMetrics.toolpathLengthMm} mm
            </span>
          </div>
          <p role="note" className="text-[11px] text-amber-800">
            {CAD_CAE_CAM_LABELS.gcode}
          </p>
          <pre className="h-[104px] overflow-y-auto bg-slate-900 text-slate-100 p-2.5 rounded font-mono text-[10px] leading-relaxed">
            {benchMetrics.gcodeLines.slice(0, 18).join('\n')}
          </pre>
        </div>
      </div>
    </div>
  );
};
