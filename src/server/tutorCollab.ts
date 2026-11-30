import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import type { Express } from 'express';
import type { Server as HttpServer, IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';

export type TranslationMode = 'nx1' | 'nxn';
export type AgentPersonaId = 'tutor-mit' | 'vuc-validator' | 'cad-engineer';

export const SUPPORTED_LANGUAGES: Array<{ code: string; label: string }> = [
  { code: 'pt-BR', label: 'Português (BR)' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
];

export const AGENT_PERSONAS: Record<
  AgentPersonaId,
  { name: string; voiceName: string; rolePrompt: string }
> = {
  'tutor-mit': {
    name: 'Tutor Óptico MIT',
    voiceName: 'Zephyr',
    rolePrompt:
      'Você é o Tutor Óptico MIT do ParametrIX GBS-ARM64. Explique óptica paraxial ABCD (2.71), polarização Malus (6.161), interferometria Michelson (8.02), propagação Gaussiana q(z) (6.974) e amostragem bosônica Gaussiana clássica com rigor científico e clareza pedagógica.',
  },
  'vuc-validator': {
    name: 'Validador VUC Óptico',
    voiceName: 'Kore',
    rolePrompt:
      'Você é o Validador VUC Óptico-Geométrico. Analise invariantes det(ABCD)=n1/n2, unitariedade ||U†U-I||_F, matriz de covariância Husimi-Q e certificados Ed25519 sem inventar medições nem alegar vantagem quântica.',
  },
  'cad-engineer': {
    name: 'Engenheiro CAD/CAE/CAM',
    voiceName: 'Puck',
    rolePrompt:
      'Você é o Engenheiro CAD/CAE/CAM do ParametrIX. Interprete imagens do viewport 3D ou câmera, comente perfis de lentes biconvexas, espelhos parabólicos, guias S-bend, térmica e G-Code CNC 3 eixos.',
  },
};

function createGenAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('GEMINI_API_KEY não configurada no servidor. Configure em Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function translateSimultaneous(
  text: string,
  targetLanguages: string[],
  sourceHint?: string,
): Promise<{ detectedSourceLang: string; translations: Record<string, string> }> {
  const cleanTargets = Array.from(new Set(targetLanguages.filter(Boolean)));
  if (cleanTargets.length === 0) {
    return { detectedSourceLang: sourceHint ?? 'auto', translations: {} };
  }

  const ai = createGenAiClient();
  const prompt = [
    `Translate the following technical optical/CAD/quantum-simulation message simultaneously into every target language listed.`,
    `Source hint: ${sourceHint ?? 'auto'}.`,
    `Target languages: ${cleanTargets.join(', ')}.`,
    `Preserve mathematical symbols (ABCD, Hafnian, Torontonian, VUC, N-BK7, w(z)) accurately.`,
    `Message: """${text}"""`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedSourceLang: { type: Type.STRING },
          translations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lang: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ['lang', 'text'],
            },
          },
        },
        required: ['detectedSourceLang', 'translations'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    detectedSourceLang?: string;
    translations?: Array<{ lang: string; text: string }>;
  };

  const out: Record<string, string> = {};
  for (const item of parsed.translations ?? []) {
    out[item.lang] = item.text;
  }
  return {
    detectedSourceLang: parsed.detectedSourceLang ?? sourceHint ?? 'auto',
    translations: out,
  };
}

export async function generateTutorTurn(params: {
  agentId: AgentPersonaId;
  prompt: string;
  replyLanguage: string;
  imageBase64?: string;
  imageMimeType?: string;
  gbsContext?: unknown;
}): Promise<string> {
  const ai = createGenAiClient();
  const persona = AGENT_PERSONAS[params.agentId] ?? AGENT_PERSONAS['tutor-mit'];
  const contextText = params.gbsContext ? `\nContexto técnico ativo (GBS/VUC): ${JSON.stringify(params.gbsContext)}` : '';

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.imageBase64) {
    const cleanB64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');
    parts.push({
      inlineData: {
        mimeType: params.imageMimeType ?? 'image/jpeg',
        data: cleanB64,
      },
    });
  }
  parts.push({
    text: `${params.prompt}${contextText}`,
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: `${persona.rolePrompt}\nResponda de forma concisa, técnica e direta no idioma ${params.replyLanguage}. Nunca invente dimensões ou resultados não presentes no contexto.`,
    },
  });

  return (response.text ?? '').trim();
}

export async function synthesizeTutorSpeechWav(text: string, voiceName = 'Kore'): Promise<string> {
  const ai = createGenAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: 'Clear, calm technical engineering tutor',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
    },
  });

  const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!b64) {
    throw new Error('Modelo TTS não retornou áudio WAV.');
  }
  return b64;
}

export interface DetectedObjectMask {
  id: string;
  label: string;
  category: 'optical_element' | 'waveguide_beam' | 'mechanical_cad' | 'electronics_arduino' | 'other';
  box2d: [number, number, number, number];
  maskPolygon: Array<{ x: number; y: number }>;
  roleDescription: string;
  confidence: number;
}

export interface ObjectMaskDetectionResult {
  sceneSummary: string;
  recommendedAction: string;
  objects: DetectedObjectMask[];
}

export async function detectObjectMasks(params: {
  imageBase64: string;
  mimeType?: string;
  contextHint?: string;
}): Promise<ObjectMaskDetectionResult> {
  const ai = createGenAiClient();
  const cleanB64 = params.imageBase64.replace(/^data:[^;]+;base64,/, '');

  const prompt = [
    'Analyze this engineering / optical bench / CAD / Arduino image and detect every relevant physical or CAD object.',
    'For each object, provide:',
    '- id (short slug), label (Portuguese pt-BR), category (optical_element | waveguide_beam | mechanical_cad | electronics_arduino | other),',
    '- box2d as [ymin, xmin, ymax, xmax] on normalized 0..1000 coordinates,',
    '- maskPolygon as 6 to 12 ordered {x, y} vertices on normalized 0..1000 coordinates outlining the object contour mask,',
    '- roleDescription (brief engineering/optical role in pt-BR), confidence (0..1).',
    params.contextHint ? `Active engineering context: ${params.contextHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType ?? 'image/jpeg',
            data: cleanB64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          sceneSummary: { type: Type.STRING },
          recommendedAction: { type: Type.STRING },
          objects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING },
                category: { type: Type.STRING },
                box2d: {
                  type: Type.ARRAY,
                  items: { type: Type.NUMBER },
                },
                maskPolygon: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      x: { type: Type.NUMBER },
                      y: { type: Type.NUMBER },
                    },
                    required: ['x', 'y'],
                  },
                },
                roleDescription: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['id', 'label', 'category', 'box2d', 'maskPolygon', 'roleDescription', 'confidence'],
            },
          },
        },
        required: ['sceneSummary', 'recommendedAction', 'objects'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ObjectMaskDetectionResult>;
  return {
    sceneSummary: parsed.sceneSummary ?? 'Análise concluída.',
    recommendedAction: parsed.recommendedAction ?? 'Validar alinhamento óptico e cotas CAD.',
    objects: Array.isArray(parsed.objects) ? parsed.objects : [],
  };
}

interface RoomParticipant {
  participantId: string;
  name: string;
  language: string;
  ws: WebSocket;
}

interface RoomState {
  roomId: string;
  mode: TranslationMode;
  nx1TargetLang: string;
  participants: Map<string, RoomParticipant>;
}

const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      roomId,
      mode: 'nxn',
      nx1TargetLang: 'pt-BR',
      participants: new Map(),
    };
    rooms.set(roomId, room);
  }
  return room;
}

function broadcastRoomState(room: RoomState) {
  const snapshot = {
    type: 'room_state',
    roomId: room.roomId,
    mode: room.mode,
    nx1TargetLang: room.nx1TargetLang,
    participants: Array.from(room.participants.values()).map((p) => ({
      participantId: p.participantId,
      name: p.name,
      language: p.language,
    })),
    agents: Object.entries(AGENT_PERSONAS).map(([id, p]) => ({
      agentId: id,
      name: p.name,
    })),
  };
  const json = JSON.stringify(snapshot);
  for (const p of room.participants.values()) {
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(json);
    }
  }
}

function getActiveTargetLanguages(room: RoomState, fallbackLang: string): string[] {
  if (room.mode === 'nx1') {
    return [room.nx1TargetLang || fallbackLang];
  }
  const langs = Array.from(room.participants.values()).map((p) => p.language);
  if (!langs.includes(fallbackLang)) langs.push(fallbackLang);
  return Array.from(new Set(langs));
}

async function broadcastTranslatedRoomMessage(
  room: RoomState,
  payload: {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: 'human' | 'agent';
    sourceLang: string;
    originalText: string;
    hasImage?: boolean;
  },
) {
  const targets = getActiveTargetLanguages(room, payload.sourceLang);
  let detectedSourceLang = payload.sourceLang;
  let translations: Record<string, string> = {};

  try {
    const tr = await translateSimultaneous(payload.originalText, targets, payload.sourceLang);
    detectedSourceLang = tr.detectedSourceLang;
    translations = tr.translations;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Falha na tradução simultânea';
    const errPacket = JSON.stringify({ type: 'error', error: errMsg });
    for (const p of room.participants.values()) {
      if (p.ws.readyState === WebSocket.OPEN) p.ws.send(errPacket);
    }
  }

  const msgPacket = JSON.stringify({
    type: 'chat_message',
    ...payload,
    detectedSourceLang,
    translations,
    mode: room.mode,
    nx1TargetLang: room.nx1TargetLang,
    timestamp: new Date().toISOString(),
  });
  for (const p of room.participants.values()) {
    if (p.ws.readyState === WebSocket.OPEN) p.ws.send(msgPacket);
  }
}

export function registerTutorCollabEndpoints(app: Express, httpServer: HttpServer): void {
  // REST Endpoints for Multimodal Tutor, Simultaneous N×1 / N×N Translation, Transcription & TTS
  app.post('/api/tutor/multimodal', async (req, res) => {
    try {
      const body = req.body as {
        agentId?: AgentPersonaId;
        prompt?: string;
        replyLanguage?: string;
        targetLanguages?: string[];
        imageBase64?: string;
        imageMimeType?: string;
        gbsContext?: unknown;
      };
      if (!body?.prompt || typeof body.prompt !== 'string' || body.prompt.trim().length === 0) {
        return res.status(400).json({ error: 'Campo prompt é obrigatório.' });
      }
      const replyLang = body.replyLanguage || 'pt-BR';
      const reply = await generateTutorTurn({
        agentId: body.agentId ?? 'tutor-mit',
        prompt: body.prompt,
        replyLanguage: replyLang,
        imageBase64: body.imageBase64,
        imageMimeType: body.imageMimeType,
        gbsContext: body.gbsContext,
      });

      const targets = Array.isArray(body.targetLanguages) && body.targetLanguages.length > 0 ? body.targetLanguages : [replyLang];
      const translated = await translateSimultaneous(reply, targets, replyLang);

      return res.json({
        agentId: body.agentId ?? 'tutor-mit',
        reply,
        replyLanguage: replyLang,
        translations: translated.translations,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao consultar tutor multimodal';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/tutor/translate', async (req, res) => {
    try {
      const body = req.body as { text?: string; targetLanguages?: string[]; sourceHint?: string };
      if (!body?.text || !Array.isArray(body.targetLanguages) || body.targetLanguages.length === 0) {
        return res.status(400).json({ error: 'text e targetLanguages são obrigatórios.' });
      }
      const out = await translateSimultaneous(body.text, body.targetLanguages, body.sourceHint);
      return res.json(out);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro na tradução simultânea';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/tutor/tts', async (req, res) => {
    try {
      const body = req.body as { text?: string; voiceName?: string };
      if (!body?.text || typeof body.text !== 'string') {
        return res.status(400).json({ error: 'text é obrigatório para TTS.' });
      }
      const wavBase64 = await synthesizeTutorSpeechWav(body.text, body.voiceName || 'Kore');
      return res.json({ wavBase64, mimeType: 'audio/wav' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro na síntese de voz TTS';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/tutor/transcribe', async (req, res) => {
    try {
      const body = req.body as { audioBase64?: string; mimeType?: string };
      if (!body?.audioBase64) {
        return res.status(400).json({ error: 'audioBase64 é obrigatório.' });
      }
      const ai = createGenAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: body.mimeType ?? 'audio/webm',
                data: body.audioBase64.replace(/^data:[^;]+;base64,/, ''),
              },
            },
            { text: 'Transcribe this audio accurately.' },
          ],
        },
      });
      return res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao transcrever áudio';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      return res.status(status).json({ error: message });
    }
  });

  // WebSocket Servers (noServer: true -> clean upgrade routing alongside Vite)
  const roomWss = new WebSocketServer({ noServer: true });
  const liveTutorWss = new WebSocketServer({ noServer: true });
  const liveTranslateWss = new WebSocketServer({ noServer: true });

  // 1. Multi-user + Multi-agent Room with N×1 & N×N Simultaneous Translation
  roomWss.on('connection', (ws) => {
    let joinedRoomId: string | null = null;
    let joinedParticipantId: string | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          roomId?: string;
          participantId?: string;
          name?: string;
          language?: string;
          mode?: TranslationMode;
          nx1TargetLang?: string;
          text?: string;
          targetAgent?: AgentPersonaId | 'none';
          imageBase64?: string;
          gbsContext?: unknown;
          messageId?: string;
        };

        if (msg.type === 'join') {
          const roomId = (msg.roomId || 'gbs-optics-lab').trim();
          const participantId = (msg.participantId || `user-${Date.now()}`).trim();
          const room = getOrCreateRoom(roomId);
          if (msg.mode) room.mode = msg.mode;
          if (msg.nx1TargetLang) room.nx1TargetLang = msg.nx1TargetLang;

          joinedRoomId = roomId;
          joinedParticipantId = participantId;
          room.participants.set(participantId, {
            participantId,
            name: (msg.name || 'Engenheiro').trim(),
            language: msg.language || 'pt-BR',
            ws,
          });
          broadcastRoomState(room);
          return;
        }

        if (!joinedRoomId || !joinedParticipantId) return;
        const room = getOrCreateRoom(joinedRoomId);
        const sender = room.participants.get(joinedParticipantId);
        if (!sender) return;

        if (msg.type === 'update_prefs') {
          if (msg.language) sender.language = msg.language;
          if (msg.mode) room.mode = msg.mode;
          if (msg.nx1TargetLang) room.nx1TargetLang = msg.nx1TargetLang;
          broadcastRoomState(room);
          return;
        }

        if (msg.type === 'chat' && msg.text && msg.text.trim().length > 0) {
          const msgId = msg.messageId || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          await broadcastTranslatedRoomMessage(room, {
            id: msgId,
            senderId: sender.participantId,
            senderName: sender.name,
            senderRole: 'human',
            sourceLang: sender.language,
            originalText: msg.text.trim(),
            hasImage: Boolean(msg.imageBase64),
          });

          if (msg.targetAgent && msg.targetAgent !== 'none') {
            const agentId = msg.targetAgent;
            const persona = AGENT_PERSONAS[agentId] ?? AGENT_PERSONAS['tutor-mit'];
            const replyLang = room.mode === 'nx1' ? room.nx1TargetLang : sender.language;
            try {
              const replyText = await generateTutorTurn({
                agentId,
                prompt: msg.text.trim(),
                replyLanguage: replyLang,
                imageBase64: msg.imageBase64,
                gbsContext: msg.gbsContext,
              });
              if (replyText) {
                await broadcastTranslatedRoomMessage(room, {
                  id: `agent-${Date.now()}`,
                  senderId: agentId,
                  senderName: persona.name,
                  senderRole: 'agent',
                  sourceLang: replyLang,
                  originalText: replyText,
                });
              }
            } catch (err) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  error: err instanceof Error ? err.message : 'Erro no agente tutor',
                }),
              );
            }
          }
        }
      } catch (err) {
        ws.send(JSON.stringify({ type: 'error', error: err instanceof Error ? err.message : 'Mensagem inválida' }));
      }
    });

    ws.on('close', () => {
      if (joinedRoomId && joinedParticipantId) {
        const room = rooms.get(joinedRoomId);
        if (room) {
          room.participants.delete(joinedParticipantId);
          if (room.participants.size === 0) {
            rooms.delete(joinedRoomId);
          } else {
            broadcastRoomState(room);
          }
        }
      }
    });
  });

  // 2. Full-Duplex Voice + Video Live API Bridge (gemini-3.8-live)
  liveTutorWss.on('connection', async (clientWs, req) => {
    const url = new URL(req.url || '/ws/live-tutor', 'http://localhost');
    const agentId = (url.searchParams.get('agentId') as AgentPersonaId) || 'tutor-mit';
    const roomId = url.searchParams.get('roomId');
    const lang = url.searchParams.get('lang') || 'pt-BR';
    const persona = AGENT_PERSONAS[agentId] ?? AGENT_PERSONAS['tutor-mit'];

    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;

    try {
      const ai = createGenAiClient();
      session = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: persona.voiceName } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: `${persona.rolePrompt} Você está em sessão de voz e vídeo full-duplex; responda no idioma ${lang} de forma objetiva e interrompível.`,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: sc.inputTranscription.text }));
            }
            if (sc?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: sc.outputTranscription.text }));
              if (roomId && rooms.has(roomId)) {
                const room = rooms.get(roomId)!;
                void broadcastTranslatedRoomMessage(room, {
                  id: `live-${Date.now()}`,
                  senderId: agentId,
                  senderName: `${persona.name} (Voz Live)`,
                  senderRole: 'agent',
                  sourceLang: lang,
                  originalText: sc.outputTranscription.text,
                });
              }
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (sc?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (sc?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: String(err) }));
            }
          },
        },
      });
      clientWs.send(JSON.stringify({ connected: true, model: 'gemini-3.8-live', agentId }));
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Falha ao conectar Gemini Live API',
          }),
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (data) => {
      if (!session) return;
      try {
        const msg = JSON.parse(data.toString()) as {
          audio?: string;
          video?: string;
          text?: string;
        };
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
        if (msg.video) {
          session.sendRealtimeInput({
            video: { data: msg.video.replace(/^data:[^;]+;base64,/, ''), mimeType: 'image/jpeg' },
          });
        }
        if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch (err) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ error: err instanceof Error ? err.message : 'Payload Live inválido' }));
        }
      }
    });

    clientWs.on('close', () => {
      session?.close();
    });
  });

  // 3. Real-Time Speech-to-Speech Translation (gemini-3.5-live-translate-preview)
  liveTranslateWss.on('connection', async (clientWs, req) => {
    const url = new URL(req.url || '/ws/live-translate', 'http://localhost');
    const targetLanguageCode = url.searchParams.get('targetLang') || 'en';
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;

    try {
      const ai = createGenAiClient();
      session = await ai.live.connect({
        model: 'gemini-3.5-live-translate-preview',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (clientWs.readyState !== WebSocket.OPEN) return;
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: sc.inputTranscription.text }));
            }
            if (sc?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: sc.outputTranscription.text }));
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
          },
          onerror: (err) => {
            if (clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ error: String(err) }));
            }
          },
        },
      });
      clientWs.send(JSON.stringify({ connected: true, model: 'gemini-3.5-live-translate-preview', targetLanguageCode }));
    } catch (err) {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error: err instanceof Error ? err.message : 'Falha ao iniciar tradutor de voz simultâneo',
          }),
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (data) => {
      if (!session) return;
      try {
        const { audio } = JSON.parse(data.toString()) as { audio?: string };
        if (audio) {
          session.sendRealtimeInput({
            audio: { data: audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ error: err instanceof Error ? err.message : 'Áudio inválido' }));
        }
      }
    });

    clientWs.on('close', () => {
      session?.close();
    });
  });

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/room') {
      roomWss.handleUpgrade(req, socket, head, (ws) => roomWss.emit('connection', ws, req));
    } else if (pathname === '/ws/live-tutor') {
      liveTutorWss.handleUpgrade(req, socket, head, (ws) => liveTutorWss.emit('connection', ws, req));
    } else if (pathname === '/ws/live-translate') {
      liveTranslateWss.handleUpgrade(req, socket, head, (ws) => liveTranslateWss.emit('connection', ws, req));
    }
  });
}
