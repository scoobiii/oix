import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  Mic,
  MicOff,
  Play,
  Radio,
  Send,
  Sparkles,
  Square,
  Users,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';
import type { OixAgentConfig } from '../lib/oixAgents';

interface AgentTeam3DStudioProps {
  spec: GBSInstanceSpec;
  agents: OixAgentConfig[];
  onProposeOixFromDialogue?: (goalSummary: string, agent: OixAgentConfig) => void;
}

interface DialogueEntry {
  id: string;
  speaker: string;
  role: string;
  mitId: string;
  text: string;
  audioWavBase64?: string;
  ts: string;
}

interface HumanoidRig {
  agentId: string;
  root: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  ring: THREE.Mesh;
  jaw: THREE.Mesh;
  baseAngle: number;
}

function makeNameplateSprite(name: string, sub: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 110;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 408, 98, 14);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(name, 22, 46);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px monospace';
  ctx.fillText(sub, 22, 80);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.75, 0.46, 1);
  return sprite;
}

function buildRealisticHumanoid(agent: OixAgentConfig, index: number, total: number): HumanoidRig {
  const angle = (index / total) * Math.PI * 1.45 - Math.PI * 0.72;
  const radius = 3.05;
  const root = new THREE.Group();
  root.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
  root.lookAt(0, 0, 0);
  root.userData = { agentId: agent.agentId };

  const skinMat = new THREE.MeshStandardMaterial({ color: agent.skinHex, roughness: 0.55, metalness: 0.05 });
  const coatMat = new THREE.MeshStandardMaterial({ color: agent.coatHex, roughness: 0.65, metalness: 0.05 });
  const trousersMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.75 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: agent.accentHex,
    roughness: 0.35,
    metalness: 0.25,
    emissive: agent.accentHex,
    emissiveIntensity: 0.15,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: agent.hairHex, roughness: 0.8 });

  // Active floor ring
  const ringGeo = new THREE.RingGeometry(0.46, 0.58, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: agent.accentHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.35,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.015;
  root.add(ring);

  // Legs
  for (const side of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.62, 6, 12), trousersMat);
    leg.position.set(side, 0.42, 0);
    leg.castShadow = true;
    root.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), hairMat);
    shoe.position.set(side, 0.04, 0.05);
    shoe.castShadow = true;
    root.add(shoe);
  }

  // Torso + Lab Coat
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.68, 20), coatMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  root.add(torso);

  // Shirt V-neck / tie accent
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.02), accentMat);
  badge.position.set(0.11, 1.24, 0.22);
  root.add(badge);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 16), accentMat);
  collar.position.y = 1.46;
  root.add(collar);

  // Neck + Articulated Head
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 14), skinMat);
  neck.position.y = -0.11;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 24, 24), skinMat);
  skull.scale.set(0.92, 1.08, 0.98);
  skull.castShadow = true;
  head.add(skull);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.172, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.position.y = 0.025;
  hairCap.rotation.x = -0.18;
  head.add(hairCap);

  // Eyes + Pupils
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  for (const side of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), eyeWhiteMat);
    eye.position.set(side, 0.02, 0.142);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), pupilMat);
    pupil.position.set(side, 0.02, 0.158);
    head.add(pupil);
  }

  // Optical Glasses
  if (agent.glasses) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.2 });
    for (const side of [-0.058, 0.058]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 8, 20), frameMat);
      rim.position.set(side, 0.02, 0.166);
      head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.006), frameMat);
    bridge.position.set(0, 0.025, 0.168);
    head.add(bridge);
  }

  // Mouth / Voice activity indicator
  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.014, 0.02),
    new THREE.MeshBasicMaterial({ color: '#9f1239' }),
  );
  jaw.position.set(0, -0.055, 0.145);
  head.add(jaw);

  root.add(head);

  // Articulated Left & Right Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 1.38, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.42, 6, 12), coatMat);
  lUpper.position.y = -0.22;
  lUpper.castShadow = true;
  leftArm.add(lUpper);
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), skinMat);
  lHand.position.y = -0.47;
  leftArm.add(lHand);
  leftArm.rotation.x = -0.35;
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.29, 1.38, 0);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.42, 6, 12), coatMat);
  rUpper.position.y = -0.22;
  rUpper.castShadow = true;
  rightArm.add(rUpper);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 12), skinMat);
  rHand.position.y = -0.47;
  rightArm.add(rHand);
  rightArm.rotation.x = -0.45;
  root.add(rightArm);

  // Floating Nameplate
  const sprite = makeNameplateSprite(agent.name, `${agent.mitStudentId} · ${agent.mitCourse}`, agent.accentHex);
  sprite.position.set(0, 2.22, 0);
  root.add(sprite);

  return { agentId: agent.agentId, root, head, leftArm, rightArm, ring, jaw, baseAngle: angle };
}

export const AgentTeam3DStudio: React.FC<AgentTeam3DStudioProps> = ({
  spec,
  agents,
  onProposeOixFromDialogue,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rigsRef = useRef<HumanoidRig[]>([]);
  const activeSpeakerRef = useRef<string>(agents[0]?.agentId ?? 'dra-clara');

  const [selectedAgentId, setSelectedAgentId] = useState<string>(agents[0]?.agentId ?? 'dra-clara');
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>(agents[0]?.agentId ?? 'dra-clara');
  const [promptInput, setPromptInput] = useState('');
  const [dialogue, setDialogue] = useState<DialogueEntry[]>([]);
  const [autoRoundtable, setAutoRoundtable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voiceOutputOn, setVoiceOutputOn] = useState(true);

  // Full-duplex live mic + video stream refs
  const [liveConnected, setLiveConnected] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const liveWsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const roundIdxRef = useRef(0);

  activeSpeakerRef.current = activeSpeakerId;

  const selectedAgent = agents.find((a) => a.agentId === selectedAgentId) ?? agents[0];

  // Build 3D Studio Scene with 5 Realistic Humanized Agents + OIX Optical Wafer Prototype
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 860;
    const height = 430;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b1120');
    scene.fog = new THREE.Fog('#0b1120', 10, 24);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    rendererRef.current = renderer;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 3.6, 7.1);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.15, 0);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 3.2;
    controls.maxDistance = 13;

    // Studio Lighting
    scene.add(new THREE.AmbientLight('#cbd5e1', 0.55));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
    keyLight.position.set(4, 7, 5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const cyanRim = new THREE.PointLight('#38bdf8', 3.5, 14);
    cyanRim.position.set(0, 2.4, 0);
    scene.add(cyanRim);

    // Floor Grid
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9, 48),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75, metalness: 0.2 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    scene.add(new THREE.GridHelper(16, 24, '#334155', '#1e293b'));

    // Central Optical OIX Workbench & Photonic Interconnect Die
    const tableGroup = new THREE.Group();
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.75, 0.84, 24),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.3 }),
    );
    pedestal.position.y = 0.42;
    pedestal.castShadow = true;
    tableGroup.add(pedestal);

    const tableTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 0.08, 48),
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        transmission: 0.45,
        transparent: true,
        opacity: 0.85,
        roughness: 0.15,
        metalness: 0.1,
      }),
    );
    tableTop.position.y = 0.88;
    tableTop.receiveShadow = true;
    tableGroup.add(tableTop);

    // Central OIX Photonic Wafer Prototype (Silicon Nitride Curved Waveguides)
    const oixChip = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.05, 0.62),
      new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.85, roughness: 0.18 }),
    );
    oixChip.position.y = 0.95;
    tableGroup.add(oixChip);

    const waveguidePulses: THREE.Mesh[] = [];
    for (let m = 0; m < Math.min(4, spec.modes); m++) {
      const zOff = (m - 1.5) * 0.12;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.38, 0.99, zOff),
        new THREE.Vector3(-0.12, 1.02, zOff * 0.5),
        new THREE.Vector3(0.14, 1.02, -zOff * 0.4),
        new THREE.Vector3(0.38, 0.99, zOff),
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.008, 8, false),
        new THREE.MeshBasicMaterial({ color: '#22d3ee' }),
      );
      tableGroup.add(tube);
      const pulse = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
      );
      pulse.userData = { curve, offset: m * 0.25 };
      tableGroup.add(pulse);
      waveguidePulses.push(pulse);
    }

    scene.add(tableGroup);

    // 5 Realistic Humanized 3D Agents
    const rigs = agents.map((ag, i) => buildRealisticHumanoid(ag, i, agents.length));
    rigsRef.current = rigs;
    rigs.forEach((rig) => scene.add(rig.root));

    // Raycaster to click any 3D agent
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rigs.map((r) => r.root), true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.agentId) obj = obj.parent;
        if (obj?.userData?.agentId) {
          setSelectedAgentId(String(obj.userData.agentId));
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 860;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      for (const pulse of waveguidePulses) {
        const { curve, offset } = pulse.userData as { curve: THREE.CatmullRomCurve3; offset: number };
        const u = (t * 0.45 + offset) % 1;
        pulse.position.copy(curve.getPointAt(u));
      }

      for (let idx = 0; idx < rigs.length; idx++) {
        const rig = rigs[idx];
        const isSpeaking = rig.agentId === activeSpeakerRef.current;
        // Breathing + slight head scanning
        rig.root.position.y = Math.sin(t * 1.8 + idx) * 0.012;
        rig.head.rotation.y = Math.sin(t * 0.8 + idx * 1.4) * 0.14;
        rig.head.rotation.x = isSpeaking ? Math.sin(t * 6.5) * 0.06 : Math.sin(t * 1.1 + idx) * 0.03;

        // Gesture animation when speaking
        rig.rightArm.rotation.x = isSpeaking ? -0.95 + Math.sin(t * 4.5) * 0.25 : -0.45 + Math.sin(t + idx) * 0.05;
        rig.leftArm.rotation.x = isSpeaking ? -0.75 + Math.cos(t * 3.8) * 0.18 : -0.35;
        rig.jaw.scale.y = isSpeaking ? 1 + Math.abs(Math.sin(t * 12)) * 2.1 : 1;

        const ringMat = rig.ring.material as THREE.MeshBasicMaterial;
        ringMat.opacity = isSpeaking ? 0.72 + 0.25 * Math.sin(t * 6) : 0.24;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      controls.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [agents, spec.modes]);

  const playWavBase64 = (wavBase64: string) => {
    if (!voiceOutputOn || !wavBase64) return;
    try {
      const audio = new Audio(`data:audio/wav;base64,${wavBase64}`);
      void audio.play();
    } catch {
      // Ignore autoplay blocks
    }
  };

  const captureStudioFrameBase64 = (): string | undefined => {
    try {
      if (cameraOn && videoRef.current && videoRef.current.readyState >= 2) {
        const c = document.createElement('canvas');
        c.width = 480;
        c.height = 360;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
          return c.toDataURL('image/jpeg', 0.72);
        }
      }
      return rendererRef.current?.domElement?.toDataURL('image/jpeg', 0.72);
    } catch {
      return undefined;
    }
  };

  const runAgentTurn = async (agent: OixAgentConfig, customPrompt?: string) => {
    setBusy(true);
    setActiveSpeakerId(agent.agentId);
    try {
      const recentContext = dialogue
        .slice(-3)
        .map((d) => `${d.speaker}: ${d.text}`)
        .join('\n');

      const prompt =
        customPrompt ||
        [
          `Você é ${agent.name} (${agent.role}, estudante MIT ${agent.mitStudentId} em ${agent.mitCourse}).`,
          `Analise a bancada óptica 3D OIX atual (instância ${spec.name}, ${spec.modes} modos) e responda aos colegas propondo uma melhoria incremental concreta para o repositório github.com/scoobiii/oix (Samsung/Apple/ParametrIX target OIX).`,
          recentContext ? `Últimas falas da equipe:\n${recentContext}` : '',
        ]
          .filter(Boolean)
          .join('\n');

      const frame = captureStudioFrameBase64();
      const res = await fetch('/api/tutor/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: agent.personaId,
          prompt,
          replyLanguage: 'pt-BR',
          imageBase64: frame,
          imageMimeType: 'image/jpeg',
          gbsContext: {
            instance: spec.name,
            modes: spec.modes,
            detector: spec.detector,
            gpuProfile: agent.gpuProfile,
          },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      let audioWavBase64: string | undefined;
      if (voiceOutputOn) {
        const ttsRes = await fetch('/api/tutor/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: data.reply.slice(0, 420), voiceName: agent.voiceName }),
        }).catch(() => null);
        if (ttsRes?.ok) {
          const ttsJson = (await ttsRes.json()) as { wavBase64?: string };
          audioWavBase64 = ttsJson.wavBase64;
          if (audioWavBase64) playWavBase64(audioWavBase64);
        }
      }

      setDialogue((prev) => [
        ...prev.slice(-18),
        {
          id: `${Date.now()}-${agent.agentId}`,
          speaker: agent.name,
          role: agent.role,
          mitId: agent.mitStudentId,
          text: data.reply!,
          audioWavBase64,
          ts: new Date().toLocaleTimeString(),
        },
      ]);
    } catch (err) {
      setDialogue((prev) => [
        ...prev.slice(-18),
        {
          id: `${Date.now()}-err`,
          speaker: agent.name,
          role: 'Diagnóstico',
          mitId: agent.mitStudentId,
          text: `Aviso: ${err instanceof Error ? err.message : 'Falha na chamada Gemini'}`,
          ts: new Date().toLocaleTimeString(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  // Continuous Autonomous Mesa Redonda Loop
  useEffect(() => {
    if (!autoRoundtable) return;
    let cancelled = false;
    const step = async () => {
      if (cancelled) return;
      const ag = agents[roundIdxRef.current % agents.length];
      roundIdxRef.current += 1;
      await runAgentTurn(ag);
    };
    void step();
    const timer = window.setInterval(() => {
      if (!busy) void step();
    }, 11000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [autoRoundtable]);

  // Toggle Full-Duplex Gemini Live Audio WebSocket (/ws/live-tutor)
  const toggleLiveVoice = async () => {
    if (liveConnected) {
      liveWsRef.current?.close();
      liveWsRef.current = null;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      await audioCtxRef.current?.close();
      audioCtxRef.current = null;
      setLiveConnected(false);
      return;
    }

    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live-tutor`);
      liveWsRef.current = ws;

      const audioCtx = new AudioContext({ sampleRate: 16000 });
      audioCtxRef.current = audioCtx;
      let nextPlayAt = audioCtx.currentTime;

      ws.onopen = async () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            agentId: selectedAgent.personaId,
            voiceName: selectedAgent.voiceName,
            replyLanguage: 'pt-BR',
          }),
        );
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        const src = audioCtx.createMediaStreamSource(stream);
        const proc = audioCtx.createScriptProcessor(2048, 1, 1);
        src.connect(proc);
        proc.connect(audioCtx.destination);
        proc.onaudioprocess = (ev) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const float32 = ev.inputBuffer.getChannelData(0);
          const int16 = new Int16Array(float32.length);
          for (let i = 0; i < float32.length; i++) {
            const s = Math.max(-1, Math.min(1, float32[i]));
            int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          const bytes = new Uint8Array(int16.buffer);
          let bin = '';
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          ws.send(JSON.stringify({ type: 'audio', pcmBase64: btoa(bin) }));
        };
        setLiveConnected(true);
      };

      ws.onmessage = (ev) => {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          pcmBase64?: string;
          text?: string;
          error?: string;
        };
        if (msg.type === 'audio' && msg.pcmBase64 && voiceOutputOn) {
          const raw = atob(msg.pcmBase64);
          const buf = new Int16Array(raw.length / 2);
          for (let i = 0; i < buf.length; i++) {
            buf[i] = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
          }
          const audioBuf = audioCtx.createBuffer(1, buf.length, 24000);
          const ch = audioBuf.getChannelData(0);
          for (let i = 0; i < buf.length; i++) ch[i] = buf[i] / 32768;
          const srcNode = audioCtx.createBufferSource();
          srcNode.buffer = audioBuf;
          srcNode.connect(audioCtx.destination);
          nextPlayAt = Math.max(audioCtx.currentTime, nextPlayAt);
          srcNode.start(nextPlayAt);
          nextPlayAt += audioBuf.duration;
        } else if (msg.type === 'transcript' && msg.text) {
          setDialogue((prev) => [
            ...prev.slice(-18),
            {
              id: `${Date.now()}-live`,
              speaker: `${selectedAgent.name} (Voz Live)`,
              role: selectedAgent.role,
              mitId: selectedAgent.mitStudentId,
              text: msg.text!,
              ts: new Date().toLocaleTimeString(),
            },
          ]);
        }
      };

      ws.onclose = () => setLiveConnected(false);
    } catch (err) {
      setLiveConnected(false);
      setDialogue((prev) => [
        ...prev,
        {
          id: `${Date.now()}-micerr`,
          speaker: 'Áudio Live',
          role: 'Sistema',
          mitId: '-',
          text: `Microfone/WebSocket indisponível: ${err instanceof Error ? err.message : 'erro'}`,
          ts: new Date().toLocaleTimeString(),
        },
      ]);
    }
  };

  const toggleCamera = async () => {
    if (cameraOn) {
      if (videoTimerRef.current) window.clearInterval(videoTimerRef.current);
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCameraOn(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 360 } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      videoTimerRef.current = window.setInterval(() => {
        if (liveWsRef.current?.readyState === WebSocket.OPEN) {
          const frame = captureStudioFrameBase64();
          if (frame) {
            liveWsRef.current.send(
              JSON.stringify({ type: 'video_frame', jpegBase64: frame.replace(/^data:[^;]+;base64,/, '') }),
            );
          }
        }
      }, 2500);
    } catch {
      setCameraOn(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Control Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-600" />
            Estúdio 3D Multi-Agente OIX (Alunos MIT &amp; Engenharia Óptica)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Clique em qualquer avatar 3D para interagir por voz full-duplex, vídeo ou texto e enviar propostas incrementais para <span className="font-mono">scoobiii/oix</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRoundtable((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md transition-colors ${
              autoRoundtable ? 'bg-rose-600 text-white hover:bg-rose-700' : 'bg-sky-600 text-white hover:bg-sky-700'
            }`}
          >
            {autoRoundtable ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {autoRoundtable ? 'Parar Mesa Redonda' : 'Mesa Redonda Contínua'}
          </button>

          <button
            type="button"
            onClick={() => void toggleLiveVoice()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md border transition-colors ${
              liveConnected
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {liveConnected ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            {liveConnected ? 'Voz Full-Duplex Ativa' : 'Voz Live (Gemini)'}
          </button>

          <button
            type="button"
            onClick={() => void toggleCamera()}
            className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-md border transition-colors ${
              cameraOn ? 'bg-amber-600 text-white border-amber-600' : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {cameraOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
            {cameraOn ? 'Câmera Ativa' : 'Vídeo Webcam'}
          </button>

          <button
            type="button"
            onClick={() => setVoiceOutputOn((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[38px] text-xs font-medium rounded-md border ${
              voiceOutputOn ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            TTS
          </button>
        </div>
      </div>

      {/* 3D Viewport + Live Dialogue Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden relative">
          <div ref={mountRef} className="w-full h-[430px]" />
          <div className="absolute top-3 left-3 bg-slate-900/85 border border-slate-700 text-slate-100 px-3 py-1.5 rounded text-[11px] font-mono flex items-center gap-2">
            <Radio className={`w-3.5 h-3.5 ${autoRoundtable || busy ? 'text-emerald-400 animate-pulse' : 'text-sky-400'}`} />
            <span>
              Orador ativo: {agents.find((a) => a.agentId === activeSpeakerId)?.name ?? selectedAgent.name}
            </span>
          </div>
          {cameraOn && (
            <video
              ref={videoRef}
              muted
              playsInline
              className="absolute bottom-3 right-3 w-32 h-24 object-cover rounded border border-amber-400 shadow-lg"
            />
          )}
        </div>

        {/* Agent Roster + Full-Duplex Dialogue Feed */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {agents.map((ag) => (
              <button
                key={ag.agentId}
                type="button"
                onClick={() => setSelectedAgentId(ag.agentId)}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors ${
                  selectedAgentId === ag.agentId
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {ag.name}
              </button>
            ))}
          </div>

          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded text-xs space-y-0.5">
            <div className="font-semibold text-slate-900">
              {selectedAgent.name} · <span className="font-mono text-sky-700">{selectedAgent.mitStudentId}</span>
            </div>
            <div className="text-slate-600">{selectedAgent.role}</div>
            <div className="font-mono text-[11px] text-slate-500">
              {selectedAgent.mitCourse} · GPU: {selectedAgent.gpuProfile} · {selectedAgent.googleEmail}
            </div>
          </div>

          <div className="h-56 overflow-y-auto space-y-2 pr-1 border border-slate-100 rounded p-2 bg-slate-50/60">
            {dialogue.length === 0 ? (
              <div className="text-xs text-slate-500 p-4 text-center">
                Inicie a Mesa Redonda Contínua ou envie uma pergunta técnica com captura 3D/vídeo.
              </div>
            ) : (
              dialogue.map((d) => (
                <div key={d.id} className="bg-white border border-slate-200 rounded p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {d.speaker} <span className="font-mono text-[10px] text-sky-700">({d.mitId})</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{d.ts}</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{d.text}</p>
                  {onProposeOixFromDialogue && (
                    <button
                      type="button"
                      onClick={() => onProposeOixFromDialogue(d.text.slice(0, 260), selectedAgent)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      Converter fala em proposta PR no Harness OIX
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!promptInput.trim() || busy) return;
              const q = promptInput.trim();
              setPromptInput('');
              void runAgentTurn(selectedAgent, q);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={`Perguntar a ${selectedAgent.name} (c/ frame 3D)…`}
              className="flex-1 px-3 py-2 min-h-[40px] text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md"
            >
              <Camera className="w-3.5 h-3.5" />
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
