import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Send,
  Volume2,
  Users,
  Languages,
  Camera,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';

export type TranslationMode = 'nx1' | 'nxn';
export type AgentPersonaId = 'tutor-mit' | 'vuc-validator' | 'cad-engineer';
type LiveBridgeMode = 'off' | 'tutor' | 'translate';

interface RoomParticipantView {
  participantId: string;
  name: string;
  language: string;
}

interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'human' | 'agent';
  sourceLang: string;
  detectedSourceLang?: string;
  originalText: string;
  translations: Record<string, string>;
  hasImage?: boolean;
  timestamp: string;
}

interface TutorTranslatorPanelProps {
  spec: GBSInstanceSpec;
  captureCadViewport?: (() => string | null) | null;
}

const LANGUAGES = [
  { code: 'pt-BR', label: 'Português (BR)' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
];

const AGENTS: Array<{ id: AgentPersonaId; label: string }> = [
  { id: 'tutor-mit', label: 'Tutor Óptico MIT' },
  { id: 'vuc-validator', label: 'Validador VUC' },
  { id: 'cad-engineer', label: 'Engenheiro CAD/CAM' },
];

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function pcm24kBase64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const out = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    out[i] = pcm16[i] / 0x8000;
  }
  return out;
}

export const TutorTranslatorPanel: React.FC<TutorTranslatorPanelProps> = ({ spec, captureCadViewport }) => {
  const [roomId, setRoomId] = useState('gbs-optics-lab');
  const [participantName, setParticipantName] = useState('Engenheiro');
  const [myLanguage, setMyLanguage] = useState('pt-BR');
  const [translationMode, setTranslationMode] = useState<TranslationMode>('nxn');
  const [nx1TargetLang, setNx1TargetLang] = useState('pt-BR');
  const [targetAgent, setTargetAgent] = useState<AgentPersonaId | 'none'>('tutor-mit');

  const [roomConnected, setRoomConnected] = useState(false);
  const [participants, setParticipants] = useState<RoomParticipantView[]>([]);
  const [messages, setMessages] = useState<RoomChatMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [attachedSnapshot, setAttachedSnapshot] = useState<string | null>(null);
  const [sendingTurn, setSendingTurn] = useState(false);

  // Full-duplex Live Voice & Video state
  const [liveMode, setLiveMode] = useState<LiveBridgeMode>('off');
  const [liveConnected, setLiveConnected] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [liveInputTranscript, setLiveInputTranscript] = useState('');
  const [liveOutputTranscript, setLiveOutputTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playingTtsId, setPlayingTtsId] = useState<string | null>(null);

  const participantIdRef = useRef(`u-${Math.random().toString(36).slice(2, 9)}`);
  const roomWsRef = useRef<WebSocket | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeAudioNodesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const videoIntervalRef = useRef<number | null>(null);

  const wsProto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:';

  // Connect to Multi-user / Multi-agent WebSocket Room
  useEffect(() => {
    const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/room`);
    roomWsRef.current = ws;

    ws.onopen = () => {
      setRoomConnected(true);
      ws.send(
        JSON.stringify({
          type: 'join',
          roomId,
          participantId: participantIdRef.current,
          name: participantName,
          language: myLanguage,
          mode: translationMode,
          nx1TargetLang,
        }),
      );
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as {
          type: string;
          participants?: RoomParticipantView[];
          mode?: TranslationMode;
          nx1TargetLang?: string;
          error?: string;
        } & Partial<RoomChatMessage>;

        if (data.type === 'room_state') {
          setParticipants(data.participants ?? []);
          if (data.mode) setTranslationMode(data.mode);
          if (data.nx1TargetLang) setNx1TargetLang(data.nx1TargetLang);
        } else if (data.type === 'chat_message' && data.id) {
          setMessages((prev) => [...prev.slice(-60), data as RoomChatMessage]);
        } else if (data.type === 'error' && data.error) {
          setErrorMsg(data.error);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      setRoomConnected(false);
    };

    return () => {
      ws.close();
      roomWsRef.current = null;
    };
  }, [roomId, wsProto]);

  // Sync participant language & N×1 / N×N mode changes into room
  useEffect(() => {
    const ws = roomWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'update_prefs',
          language: myLanguage,
          mode: translationMode,
          nx1TargetLang,
        }),
      );
    }
  }, [myLanguage, translationMode, nx1TargetLang]);

  const clearPlaybackQueue = () => {
    for (const node of activeAudioNodesRef.current) {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    }
    activeAudioNodesRef.current.clear();
    nextPlayTimeRef.current = 0;
  };

  const schedulePcm24kChunk = (base64: string) => {
    if (!outputAudioCtxRef.current) {
      outputAudioCtxRef.current = new AudioContext({ sampleRate: 24000 });
    }
    const ctx = outputAudioCtxRef.current;
    const samples = pcm24kBase64ToFloat32(base64);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeAudioNodesRef.current.add(src);
    src.onended = () => {
      activeAudioNodesRef.current.delete(src);
    };
  };

  const stopLiveSession = () => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    processorRef.current?.disconnect();
    processorRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    void inputAudioCtxRef.current?.close();
    inputAudioCtxRef.current = null;
    clearPlaybackQueue();
    void outputAudioCtxRef.current?.close();
    outputAudioCtxRef.current = null;
    liveWsRef.current?.close();
    liveWsRef.current = null;
    setLiveConnected(false);
    setLiveMode('off');
  };

  const startLiveSession = async (nextMode: Exclude<LiveBridgeMode, 'off'>) => {
    stopLiveSession();
    setErrorMsg(null);
    setLiveInputTranscript('');
    setLiveOutputTranscript('');

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = micStream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = new AudioContext({ sampleRate: 24000 });

      const agentParam = targetAgent === 'none' ? 'tutor-mit' : targetAgent;
      const endpoint =
        nextMode === 'tutor'
          ? `/ws/live-tutor?agentId=${encodeURIComponent(agentParam)}&roomId=${encodeURIComponent(roomId)}&lang=${encodeURIComponent(myLanguage)}`
          : `/ws/live-translate?targetLang=${encodeURIComponent(translationMode === 'nx1' ? nx1TargetLang : myLanguage)}`;

      const ws = new WebSocket(`${wsProto}//${window.location.host}${endpoint}`);
      liveWsRef.current = ws;
      setLiveMode(nextMode);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data as string) as {
          connected?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interrupted?: boolean;
          error?: string;
        };
        if (msg.connected) setLiveConnected(true);
        if (msg.error) {
          setErrorMsg(msg.error);
        }
        if (msg.interrupted) {
          clearPlaybackQueue();
        }
        if (msg.audio) {
          schedulePcm24kChunk(msg.audio);
        }
        if (msg.inputTranscript) {
          setLiveInputTranscript((prev) => `${prev} ${msg.inputTranscript}`.trim());
        }
        if (msg.outputTranscript) {
          setLiveOutputTranscript((prev) => `${prev} ${msg.outputTranscript}`.trim());
        }
      };

      ws.onclose = () => {
        setLiveConnected(false);
      };

      const source = inputCtx.createMediaStreamSource(micStream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        const activeWs = liveWsRef.current;
        if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
        const b64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
        activeWs.send(JSON.stringify({ audio: b64 }));
      };

      // 1 FPS synchronized video frame streaming for Live Tutor (webcam or 3D CAD viewport)
      if (nextMode === 'tutor') {
        videoIntervalRef.current = window.setInterval(() => {
          const activeWs = liveWsRef.current;
          if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
          const frameDataUrl = captureVideoOrViewportFrame();
          if (frameDataUrl) {
            activeWs.send(JSON.stringify({ video: frameDataUrl }));
          }
        }, 1000);
      }
    } catch (err) {
      stopLiveSession();
      setErrorMsg(err instanceof Error ? err.message : 'Permissão de microfone ou conexão Live falhou');
    }
  };

  const toggleWebcam = async () => {
    setErrorMsg(null);
    if (webcamActive) {
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
      if (videoElRef.current) videoElRef.current.srcObject = null;
      setWebcamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
      camStreamRef.current = stream;
      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        await videoElRef.current.play();
      }
      setWebcamActive(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Câmera indisponível neste dispositivo');
    }
  };

  const captureVideoOrViewportFrame = (): string | null => {
    if (webcamActive && videoElRef.current && videoElRef.current.readyState >= 2) {
      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoElRef.current, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.78);
      }
    }
    if (captureCadViewport) {
      return captureCadViewport();
    }
    return null;
  };

  const attachFrameSnapshot = () => {
    const snap = captureVideoOrViewportFrame();
    if (!snap) {
      setErrorMsg('Ative a webcam ou abra a aba 2D/3D CAD para capturar um quadro.');
      return;
    }
    setAttachedSnapshot(snap);
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const sendRoomMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draftText.trim();
    if (!text) return;
    setErrorMsg(null);
    setSendingTurn(true);

    const gbsContext = {
      name: spec.name,
      modes: spec.modes,
      detector: spec.detector,
      squeezing: spec.squeezing,
      transmissivity: spec.transmissivity,
    };

    try {
      const ws = roomWsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'chat',
            text,
            targetAgent,
            imageBase64: attachedSnapshot ?? undefined,
            gbsContext,
          }),
        );
        setDraftText('');
        setAttachedSnapshot(null);
      } else {
        // Fallback REST multimodal turn if WebSocket reconnecting
        const targetLangs =
          translationMode === 'nx1' ? [nx1TargetLang] : Array.from(new Set([myLanguage, ...participants.map((p) => p.language)]));
        const res = await fetch('/api/tutor/multimodal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agentId: targetAgent === 'none' ? 'tutor-mit' : targetAgent,
            prompt: text,
            replyLanguage: myLanguage,
            targetLanguages: targetLangs,
            imageBase64: attachedSnapshot ?? undefined,
            gbsContext,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Erro HTTP ${res.status}`);
        setMessages((prev) => [
          ...prev,
          {
            id: `local-${Date.now()}`,
            senderId: participantIdRef.current,
            senderName: participantName,
            senderRole: 'human',
            sourceLang: myLanguage,
            originalText: text,
            translations: { [myLanguage]: text },
            timestamp: new Date().toISOString(),
          },
          {
            id: `agent-${Date.now()}`,
            senderId: data.agentId,
            senderName: AGENTS.find((a) => a.id === data.agentId)?.label ?? 'Tutor MIT',
            senderRole: 'agent',
            sourceLang: data.replyLanguage,
            originalText: data.reply,
            translations: data.translations ?? { [myLanguage]: data.reply },
            timestamp: new Date().toISOString(),
          },
        ]);
        setDraftText('');
        setAttachedSnapshot(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao enviar mensagem');
    } finally {
      setSendingTurn(false);
    }
  };

  const playMessageTts = async (msgId: string, textToSpeak: string) => {
    setErrorMsg(null);
    setPlayingTtsId(msgId);
    try {
      const res = await fetch('/api/tutor/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToSpeak, voiceName: 'Kore' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Erro TTS ${res.status}`);
      const audio = new Audio(`data:audio/wav;base64,${data.wavBase64}`);
      await audio.play();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao reproduzir voz TTS');
    } finally {
      setPlayingTtsId(null);
    }
  };

  const activeTargetLangSummary = useMemo(() => {
    if (translationMode === 'nx1') {
      return `N×1: todos os idiomas → ${nx1TargetLang}`;
    }
    const unique = Array.from(new Set([myLanguage, ...participants.map((p) => p.language)]));
    return `N×N: tradução simultânea para ${unique.join(', ')}`;
  }, [translationMode, nx1TargetLang, myLanguage, participants]);

  return (
    <div className="space-y-5">
      {/* Header & N×1 / N×N Simultaneous Translator Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Languages className="w-4 h-4 text-sky-600" />
              Agente Tutor (Voz Full-Duplex, Vídeo e Texto) &amp; Tradutor Simultâneo N×1 / N×N
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sala WebSocket multiusuário e multiagente ({activeTargetLangSummary}) · Áudio Live 16kHz/24kHz interrompível.
            </p>
          </div>
          <div className="text-xs font-mono text-slate-600 flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-slate-500" />
            <span>
              {roomConnected ? `Sala "${roomId}" · ${participants.length} conectado(s)` : 'Reconectando sala…'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="block">
            <span className="text-slate-600 font-medium">Seu Nome</span>
            <input
              type="text"
              value={participantName}
              onChange={(e) => setParticipantName(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 min-h-[40px] bg-slate-50 border border-slate-200 rounded-md"
            />
          </label>

          <label className="block">
            <span className="text-slate-600 font-medium">Sala Colaborativa</span>
            <input
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value || 'gbs-optics-lab')}
              className="mt-1 w-full px-2.5 py-2 min-h-[40px] font-mono bg-slate-50 border border-slate-200 rounded-md"
            />
          </label>

          <label className="block">
            <span className="text-slate-600 font-medium">Seu Idioma (Origem/Leitura)</span>
            <select
              value={myLanguage}
              onChange={(e) => setMyLanguage(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 min-h-[40px] bg-slate-50 border border-slate-200 rounded-md"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>

          <div>
            <span className="block text-slate-600 font-medium mb-1">Matriz de Tradução</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setTranslationMode('nx1')}
                className={`py-1.5 min-h-[32px] text-xs font-mono font-medium rounded ${
                  translationMode === 'nx1' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                N×1
              </button>
              <button
                type="button"
                onClick={() => setTranslationMode('nxn')}
                className={`py-1.5 min-h-[32px] text-xs font-mono font-medium rounded ${
                  translationMode === 'nxn' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                N×N
              </button>
            </div>
          </div>

          <label className="block">
            <span className="text-slate-600 font-medium">
              {translationMode === 'nx1' ? 'Idioma Único N×1' : 'Agente Alvo'}
            </span>
            {translationMode === 'nx1' ? (
              <select
                value={nx1TargetLang}
                onChange={(e) => setNx1TargetLang(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 min-h-[40px] bg-slate-50 border border-slate-200 rounded-md"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={targetAgent}
                onChange={(e) => setTargetAgent(e.target.value as AgentPersonaId | 'none')}
                className="mt-1 w-full px-2.5 py-2 min-h-[40px] bg-slate-50 border border-slate-200 rounded-md"
              >
                {AGENTS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
                <option value="none">Apenas Participantes</option>
              </select>
            )}
          </label>
        </div>

        {translationMode === 'nx1' && (
          <div className="flex flex-wrap items-center gap-3 text-xs pt-1 border-t border-slate-100">
            <span className="text-slate-600 font-medium">Agente especialista ativo:</span>
            <select
              value={targetAgent}
              onChange={(e) => setTargetAgent(e.target.value as AgentPersonaId | 'none')}
              className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md"
            >
              {AGENTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
              <option value="none">Apenas Participantes</option>
            </select>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main Split: Live Full-Duplex Voice/Video Stage + Multi-Agent / N×N Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Full-Duplex Voice + Video Channel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Radio className="w-4 h-4 text-sky-600" />
              Canal Full-Duplex (Voz + Vídeo 1 FPS)
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              {liveConnected ? `Live ativo (${liveMode})` : 'Em espera'}
            </span>
          </div>

          <div className="relative bg-slate-900 rounded-md overflow-hidden aspect-video flex items-center justify-center">
            <video
              ref={videoElRef}
              muted
              playsInline
              className={`w-full h-full object-cover ${webcamActive ? 'block' : 'hidden'}`}
            />
            {!webcamActive && (
              <div className="text-center px-4 text-xs text-slate-300 space-y-1">
                <p className="font-medium">Câmera desligada</p>
                <p className="text-[11px] text-slate-400">
                  Ative a webcam para bancada física ou capture o Viewport 3D CAD diretamente.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                liveMode === 'tutor' ? stopLiveSession() : void startLiveSession('tutor')
              }
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold rounded-md transition-colors ${
                liveMode === 'tutor'
                  ? 'bg-rose-600 hover:bg-rose-700 text-white'
                  : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
            >
              {liveMode === 'tutor' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {liveMode === 'tutor' ? 'Parar Tutor Voz' : 'Tutor Full-Duplex'}
            </button>

            <button
              type="button"
              onClick={() =>
                liveMode === 'translate' ? stopLiveSession() : void startLiveSession('translate')
              }
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[44px] text-xs font-semibold rounded-md border transition-colors ${
                liveMode === 'translate'
                  ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300'
              }`}
            >
              <Languages className="w-4 h-4" />
              {liveMode === 'translate' ? 'Parar Intérprete' : 'Intérprete Voz Live'}
            </button>

            <button
              type="button"
              onClick={() => void toggleWebcam()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
            >
              {webcamActive ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
              {webcamActive ? 'Desligar Câmera' : 'Webcam Bancada'}
            </button>

            <button
              type="button"
              onClick={attachFrameSnapshot}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
            >
              <Camera className="w-4 h-4" />
              Anexar Quadro/CAD
            </button>
          </div>

          {(liveInputTranscript || liveOutputTranscript) && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1.5">
              {liveInputTranscript && (
                <div>
                  <span className="font-semibold text-slate-700">Você (Live): </span>
                  <span className="text-slate-600">{liveInputTranscript}</span>
                </div>
              )}
              {liveOutputTranscript && (
                <div>
                  <span className="font-semibold text-sky-800">Tutor/Intérprete: </span>
                  <span className="text-slate-700">{liveOutputTranscript}</span>
                </div>
              )}
            </div>
          )}

          {/* Active Room Roster */}
          <div className="pt-2 border-t border-slate-100">
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">
              Participantes Conectados na Sala
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-mono">
              {participants.length === 0 ? (
                <span className="text-slate-400">Aguardando participantes…</span>
              ) : (
                participants.map((p) => (
                  <span key={p.participantId} className="px-2 py-1 bg-slate-100 rounded text-slate-700">
                    {p.name} ({p.language})
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Multi-User / Multi-Agent N×1 & N×N Translated Dialogue Feed */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-4 flex flex-col h-[540px]">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-slate-900">
              Diálogo Multi-Agente &amp; Pessoas (Tradução {translationMode === 'nx1' ? 'N×1' : 'N×N'})
            </h3>
            <span className="text-[11px] font-mono text-slate-500">Exibindo em {myLanguage}</span>
          </div>

          <div className="flex-1 overflow-y-auto py-3 space-y-3">
            {messages.length === 0 && (
              <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 px-6">
                Envie uma pergunta sobre óptica MIT (ABCD, Malus, Michelson), geometria CAD 3D ou validação VUC. Outros participantes conectados recebem a tradução simultânea no idioma deles.
              </div>
            )}

            {messages.map((m) => {
              const viewLang = translationMode === 'nx1' ? nx1TargetLang : myLanguage;
              const translatedText = m.translations?.[viewLang] || m.originalText;
              const isAgent = m.senderRole === 'agent';

              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-md border text-xs space-y-1.5 ${
                    isAgent ? 'bg-sky-50/60 border-sky-200' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {m.senderName}{' '}
                      <span className="font-mono text-[10px] font-normal text-slate-500">
                        ({m.detectedSourceLang || m.sourceLang} → {viewLang})
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={playingTtsId === m.id}
                      onClick={() => void playMessageTts(m.id, translatedText)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-700 hover:bg-sky-100 rounded"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {playingTtsId === m.id ? 'Falando…' : 'Ouvir'}
                    </button>
                  </div>
                  <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">{translatedText}</p>
                  {translatedText !== m.originalText && (
                    <p className="text-[11px] text-slate-500 italic">Original: {m.originalText}</p>
                  )}
                  {translationMode === 'nxn' && Object.keys(m.translations ?? {}).length > 1 && (
                    <div className="pt-1 border-t border-slate-200/70 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                      {Object.entries(m.translations)
                        .filter(([lang]) => lang !== viewLang)
                        .map(([lang, txt]) => (
                          <span key={lang}>
                            <strong className="font-mono">{lang}:</strong> {txt}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {attachedSnapshot && (
            <div className="mb-2 flex items-center justify-between gap-3 p-2 bg-slate-50 border border-slate-200 rounded">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <img src={attachedSnapshot} alt="Quadro anexado" className="w-14 h-9 object-cover rounded border" />
                <span>Quadro visual anexado para análise do Tutor</span>
              </div>
              <button
                type="button"
                onClick={() => setAttachedSnapshot(null)}
                className="text-xs text-rose-700 hover:underline px-2"
              >
                Remover
              </button>
            </div>
          )}

          <form onSubmit={(e) => void sendRoomMessage(e)} className="pt-2 border-t border-slate-100 flex gap-2">
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Pergunte ao Tutor/Validador ou envie mensagem traduzida para a sala…"
              className="flex-1 px-3 py-2 min-h-[44px] text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={sendingTurn || !draftText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-md whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Enviar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
