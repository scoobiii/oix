import React, { useRef, useState } from 'react';
import { ScanSearch, Upload, Camera, Video, VideoOff, ShieldCheck, AlertTriangle } from 'lucide-react';

interface DetectedObjectMask {
  id: string;
  label: string;
  category: string;
  box2d: [number, number, number, number];
  maskPolygon: Array<{ x: number; y: number }>;
  roleDescription: string;
  confidence: number;
}

interface DetectionResponse {
  detection: {
    sceneSummary: string;
    recommendedAction: string;
    objects: DetectedObjectMask[];
  };
  certificate: {
    vuc_id: string;
    key_id: string;
    status: string;
  };
}

interface ObjectMaskDetectorProps {
  captureCadViewport?: (() => string | null) | null;
  contextHint?: string;
}

const MASK_PALETTE = ['#0284c7', '#059669', '#d97706', '#7c3aed', '#db2777', '#0d9488'];

export const ObjectMaskDetector: React.FC<ObjectMaskDetectorProps> = ({
  captureCadViewport,
  contextHint,
}) => {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [detecting, setDetecting] = useState(false);
  const [result, setResult] = useState<DetectionResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [camActive, setCamActive] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    setImageMimeType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureCad = () => {
    setErrorMsg(null);
    const snap = captureCadViewport?.();
    if (!snap) {
      setErrorMsg('Viewport 3D CAD não está ativo. Abra o modo 3D acima ou carregue uma imagem.');
      return;
    }
    setImageMimeType('image/jpeg');
    setImageDataUrl(snap);
    setResult(null);
  };

  const toggleCamera = async () => {
    setErrorMsg(null);
    if (camActive) {
      camStreamRef.current?.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setCamActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 360 } });
      camStreamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamActive(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Câmera indisponível neste dispositivo');
    }
  };

  const captureCameraAndDetect = async () => {
    if (camActive && videoRef.current && videoRef.current.readyState >= 2) {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setImageMimeType('image/jpeg');
        setImageDataUrl(dataUrl);
        await runObjectMaskDetect(dataUrl, 'image/jpeg');
        return;
      }
    }
    await runObjectMaskDetect();
  };

  const runObjectMaskDetect = async (overrideUrl?: string, overrideMime?: string) => {
    const targetUrl = overrideUrl ?? imageDataUrl ?? captureCadViewport?.() ?? null;
    if (!targetUrl) {
      setErrorMsg('Forneça uma imagem real, ative a webcam ou capture o Viewport 3D antes de detectar máscaras.');
      return;
    }
    if (!imageDataUrl) {
      setImageDataUrl(targetUrl);
    }
    setDetecting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/vision/object-mask-detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: targetUrl,
          mimeType: overrideMime ?? imageMimeType,
          contextHint,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || `Erro HTTP ${res.status} no Object Mask Detect`);
      }
      setResult(payload as DetectionResponse);
      setSelectedObjectId(payload.detection?.objects?.[0]?.id ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Falha na detecção de máscaras de objetos');
    } finally {
      setDetecting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 lg:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <ScanSearch className="w-4 h-4 text-sky-600" />
            Object Mask Detect — Segmentação Óptica, CAD &amp; Hardware com Prova VUC
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Analisa imagem real (arquivo, câmera ou Viewport 3D), extrai máscaras poligonais (0–1000) e assina certificado VUC v2.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
          >
            <Upload className="w-3.5 h-3.5" />
            Carregar Imagem
          </button>

          {captureCadViewport && (
            <button
              type="button"
              onClick={handleCaptureCad}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
            >
              <Camera className="w-3.5 h-3.5" />
              Capturar 3D CAD
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleCamera()}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md"
          >
            {camActive ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
            {camActive ? 'Parar Câmera' : 'Câmera'}
          </button>

          <button
            type="button"
            disabled={detecting}
            onClick={() => void captureCameraAndDetect()}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
          >
            <ScanSearch className="w-4 h-4" />
            {detecting ? 'Detectando Máscaras…' : 'Object Mask Detect'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Image + SVG Segmentation Mask Overlay */}
        <div className="lg:col-span-7 relative bg-slate-900 rounded-md overflow-hidden min-h-[260px] flex items-center justify-center border border-slate-200">
          <video
            ref={videoRef}
            muted
            playsInline
            className={`w-full h-full object-contain max-h-[380px] ${camActive && !imageDataUrl ? 'block' : 'hidden'}`}
          />
          {imageDataUrl ? (
            <div className="relative w-full">
              <img src={imageDataUrl} alt="Imagem analisada para máscara de objetos" className="w-full h-auto block max-h-[380px] object-contain" />
              {result && (
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {result.detection.objects.map((obj, idx) => {
                    const color = MASK_PALETTE[idx % MASK_PALETTE.length];
                    const isSelected = selectedObjectId === obj.id;
                    const polyPts = obj.maskPolygon.map((pt) => `${pt.x},${pt.y}`).join(' ');
                    const [ymin, xmin, ymax, xmax] = obj.box2d;
                    return (
                      <g key={obj.id}>
                        {obj.maskPolygon.length >= 3 && (
                          <polygon
                            points={polyPts}
                            fill={color}
                            fillOpacity={isSelected ? 0.36 : 0.2}
                            stroke={color}
                            strokeWidth={isSelected ? 5 : 2.5}
                          />
                        )}
                        <rect
                          x={xmin}
                          y={ymin}
                          width={Math.max(10, xmax - xmin)}
                          height={Math.max(10, ymax - ymin)}
                          fill="none"
                          stroke={color}
                          strokeDasharray="10 6"
                          strokeWidth={2.5}
                        />
                        <rect x={xmin} y={Math.max(0, ymin - 34)} width={Math.min(420, obj.label.length * 14 + 60)} height={30} fill={color} rx={4} />
                        <text x={xmin + 10} y={Math.max(22, ymin - 12)} fill="#ffffff" fontSize="22" fontWeight="bold" fontFamily="monospace">
                          {obj.label} ({Math.round(obj.confidence * 100)}%)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>
          ) : (
            !camActive && (
              <div className="text-center p-6 text-xs text-slate-300 space-y-1">
                <p className="font-medium">Nenhuma imagem selecionada</p>
                <p className="text-slate-400">
                  Clique em &ldquo;Capturar 3D CAD&rdquo;, &ldquo;Carregar Imagem&rdquo; ou &ldquo;Câmera&rdquo; e acione &ldquo;Object Mask Detect&rdquo;.
                </p>
              </div>
            )
          )}
        </div>

        {/* Detected Mask Objects & VUC Proof */}
        <div className="lg:col-span-5 space-y-3">
          {result ? (
            <>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
                <div className="font-semibold text-slate-900">Contexto Detectado</div>
                <p className="text-slate-700 leading-relaxed">{result.detection.sceneSummary}</p>
                <p className="text-[11px] text-sky-800 font-medium">Próxima ação: {result.detection.recommendedAction}</p>
              </div>

              <div className="max-h-[220px] overflow-y-auto space-y-2">
                {result.detection.objects.map((obj, idx) => {
                  const color = MASK_PALETTE[idx % MASK_PALETTE.length];
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() => setSelectedObjectId(obj.id)}
                      className={`w-full text-left p-2.5 rounded-md border text-xs transition-colors ${
                        selectedObjectId === obj.id
                          ? 'bg-sky-50 border-sky-300'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-xs inline-block" style={{ backgroundColor: color }} />
                          {obj.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                          {Math.round(obj.confidence * 100)}% · {obj.maskPolygon.length} pts
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1">{obj.roleDescription}</p>
                    </button>
                  );
                })}
              </div>

              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-[11px] font-mono text-emerald-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  VUC v2 {result.certificate.vuc_id} · {result.certificate.status}
                </span>
              </div>
            </>
          ) : (
            <div className="p-4 bg-slate-50 border border-dashed border-slate-200 rounded-md text-xs text-slate-500">
              As máscaras poligonais, caixas delimitadoras e classificação óptica/CAD aparecerão aqui após acionar <strong>Object Mask Detect</strong>.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
