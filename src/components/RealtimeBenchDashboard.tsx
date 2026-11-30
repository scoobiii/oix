import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Power,
  Cpu,
  FlaskConical,
  Activity,
  Usb,
  Copy,
  Check,
  Download,
  Zap,
} from 'lucide-react';
import type { GBSInstanceSpec } from '../gbs/engine';
import {
  computeBenchPowerBudget,
  generateArduinoOpticsSketch,
  type BenchHardwareProfile,
  type BenchPowerBudget,
} from '../gbs/opticsLab';

interface TelemetrySample {
  timestamp: string;
  electricalW: number;
  opticalTxMw: number;
  opticalRxMw: number;
  thermalW: number;
  junctionTempC: number;
  rssMb: number;
  cpuUtilPct: number;
  adc10Bit: number;
  source: string;
}

interface RealtimeBenchDashboardProps {
  spec: GBSInstanceSpec;
  profile: BenchHardwareProfile;
  onProfileChange: (profile: BenchHardwareProfile) => void;
  powerOn: boolean;
  onPowerToggle: () => void;
}

interface SerialPortLike {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
  writable?: WritableStream<Uint8Array> | null;
}

export const RealtimeBenchDashboard: React.FC<RealtimeBenchDashboardProps> = ({
  spec,
  profile,
  onProfileChange,
  powerOn,
  onPowerToggle,
}) => {
  const [ledCurrentMa, setLedCurrentMa] = useState(22);
  const [analyzerDeg, setAnalyzerDeg] = useState(30);
  const [samples, setSamples] = useState<TelemetrySample[]>([]);
  const [hostInfo, setHostInfo] = useState<{
    arch: string;
    platform: string;
    rssMb: number;
    heapUsedMb: number;
    cpuUtilPct: number;
    loadAvg1m: number;
    uptimeS: number;
  } | null>(null);
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialLog, setSerialLog] = useState<string[]>([]);
  const [serialError, setSerialError] = useState<string | null>(null);
  const [copiedSketch, setCopiedSketch] = useState(false);

  const serialPortRef = useRef<SerialPortLike | null>(null);
  const serialReaderAbortRef = useRef<boolean>(false);

  const meanEta = useMemo(
    () => spec.transmissivity.reduce((a, b) => a + b, 0) / Math.max(1, spec.transmissivity.length),
    [spec.transmissivity],
  );
  const meanSqueezing = useMemo(
    () => spec.squeezing.reduce((a, b) => a + b, 0) / Math.max(1, spec.squeezing.length),
    [spec.squeezing],
  );

  const localBudget: BenchPowerBudget = useMemo(
    () =>
      computeBenchPowerBudget({
        profile,
        powerOn,
        ledCurrentMa,
        modes: spec.modes,
        meanEta,
        meanSqueezing,
        analyzerDeg,
      }),
    [profile, powerOn, ledCurrentMa, spec.modes, meanEta, meanSqueezing, analyzerDeg],
  );

  const [liveBudget, setLiveBudget] = useState<BenchPowerBudget>(localBudget);
  const arduinoSketch = useMemo(() => generateArduinoOpticsSketch(115200), []);

  useEffect(() => {
    setLiveBudget(localBudget);
  }, [localBudget]);

  // Send ON/OFF command to physical Arduino if Web Serial is active
  const sendSerialCommand = async (cmd: string) => {
    const port = serialPortRef.current;
    if (!port?.writable) return;
    try {
      const writer = port.writable.getWriter();
      const encoder = new TextEncoder();
      await writer.write(encoder.encode(`${cmd}\n`));
      writer.releaseLock();
    } catch {
      // ignore transient write errors
    }
  };

  useEffect(() => {
    if (serialConnected) {
      void sendSerialCommand(powerOn ? 'ON' : 'OFF');
    }
  }, [powerOn, serialConnected]);

  useEffect(() => {
    if (serialConnected) {
      void sendSerialCommand(`PWM ${localBudget.arduinoPwm8Bit}`);
    }
  }, [localBudget.arduinoPwm8Bit, serialConnected]);

  useEffect(() => {
    if (serialConnected) {
      void sendSerialCommand(`ANGLE ${analyzerDeg}`);
    }
  }, [analyzerDeg, serialConnected]);

  // Real-Time Polling when Bench is ON (1 Hz)
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const qs = new URLSearchParams({
          profile,
          power: powerOn ? 'on' : 'off',
          ledCurrentMa: String(ledCurrentMa),
          modes: String(spec.modes),
          meanEta: meanEta.toFixed(4),
          meanSqueezing: meanSqueezing.toFixed(4),
          analyzerDeg: String(analyzerDeg),
        });
        const res = await fetch(`/api/telemetry/realtime?${qs.toString()}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;

        setLiveBudget(data.powerBudget as BenchPowerBudget);
        setHostInfo(data.host);
        setSamples((prev) => [
          ...prev.slice(-29),
          {
            timestamp: data.timestamp,
            electricalW: data.powerBudget.electricalPowerW,
            opticalTxMw: data.powerBudget.opticalTxPowerMw,
            opticalRxMw: data.powerBudget.opticalRxPowerMw,
            thermalW: data.powerBudget.thermalPowerW,
            junctionTempC: data.junctionTempC,
            rssMb: data.host.rssMb,
            cpuUtilPct: data.host.cpuUtilPct,
            adc10Bit: data.powerBudget.arduinoAdc10Bit,
            source: serialConnected ? 'HARDWARE_SERIAL_REAL' : data.source,
          },
        ]);
      } catch {
        // stay resilient if offline
      }
    };

    void poll();
    if (!powerOn) {
      return () => {
        active = false;
      };
    }

    const timer = window.setInterval(() => {
      void poll();
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [powerOn, profile, ledCurrentMa, spec.modes, meanEta, meanSqueezing, analyzerDeg, serialConnected]);

  const connectArduinoSerial = async () => {
    setSerialError(null);
    const navSerial = (navigator as Navigator & { serial?: { requestPort: () => Promise<SerialPortLike> } }).serial;
    if (!navSerial) {
      setSerialError(
        'Web Serial API indisponível neste navegador. Use Chrome/Edge Desktop ou Android USB-OTG, ou leia /dev/ttyUSB0 no Termux.',
      );
      return;
    }

    try {
      const port = await navSerial.requestPort();
      await port.open({ baudRate: 115200 });
      serialPortRef.current = port;
      serialReaderAbortRef.current = false;
      setSerialConnected(true);
      await sendSerialCommand(powerOn ? 'ON' : 'OFF');

      if (port.readable) {
        const reader = port.readable.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!serialReaderAbortRef.current) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            setSerialLog((prev) => [...prev.slice(-14), trimmed]);
            try {
              const parsed = JSON.parse(trimmed) as { adc?: number; v_pd?: number; pwm?: number };
              if (typeof parsed.adc === 'number') {
                setLiveBudget((prev) => ({
                  ...prev,
                  arduinoAdc10Bit: parsed.adc ?? prev.arduinoAdc10Bit,
                  arduinoPwm8Bit: parsed.pwm ?? prev.arduinoPwm8Bit,
                }));
              }
            } catch {
              // non-JSON line
            }
          }
        }
        reader.releaseLock();
      }
    } catch (err) {
      setSerialError(err instanceof Error ? err.message : 'Conexão Serial USB cancelada ou falhou');
    }
  };

  const disconnectArduinoSerial = async () => {
    serialReaderAbortRef.current = true;
    try {
      await serialPortRef.current?.close();
    } catch {
      // ignore close errors
    }
    serialPortRef.current = null;
    setSerialConnected(false);
  };

  const copySketch = async () => {
    await navigator.clipboard.writeText(arduinoSketch);
    setCopiedSketch(true);
    window.setTimeout(() => setCopiedSketch(false), 1800);
  };

  const downloadSketch = () => {
    const blob = new Blob([arduinoSketch], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'parametrix_gbs_optics.ino';
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartPaths = useMemo(() => {
    if (samples.length === 0) return { rxPath: '', elecPath: '', maxRx: 1, maxElec: 1 };
    const maxRx = Math.max(1, ...samples.map((s) => s.opticalRxMw), liveBudget.opticalTxPowerMw);
    const maxElec = Math.max(0.5, ...samples.map((s) => s.electricalW));
    const mapX = (i: number) => (samples.length === 1 ? 260 : 24 + (i / (samples.length - 1)) * 452);

    const rxPts = samples
      .map((s, i) => `${mapX(i).toFixed(1)},${(116 - (s.opticalRxMw / maxRx) * 94).toFixed(1)}`)
      .join(' L ');
    const elecPts = samples
      .map((s, i) => `${mapX(i).toFixed(1)},${(116 - (s.electricalW / maxElec) * 94).toFixed(1)}`)
      .join(' L ');

    return { rxPath: `M ${rxPts}`, elecPath: `M ${elecPts}`, maxRx, maxElec };
  }, [samples, liveBudget.opticalTxPowerMw]);

  const latestSample = samples[samples.length - 1];

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-4 lg:p-5 space-y-4">
      {/* Top Control Bar: Power ON/OFF + Versão Laboratorial vs Versão Arduino */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPowerToggle}
            aria-pressed={powerOn}
            className={`inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              powerOn
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-800 hover:bg-slate-900 text-white'
            }`}
          >
            <Power className="w-4 h-4" />
            {powerOn ? 'LIGADO · Bancada & Stream Real-Time' : 'DESLIGADO · Ligar Bancada'}
          </button>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => onProfileChange('lab')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                profile === 'lab' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5 text-sky-600" />
              Versão Laboratorial
            </button>
            <button
              type="button"
              onClick={() => onProfileChange('arduino')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] text-xs font-medium rounded transition-colors whitespace-nowrap ${
                profile === 'arduino' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cpu className="w-3.5 h-3.5 text-amber-600" />
              Versão Arduino
            </button>
          </div>
        </div>

        <div className="text-[11px] font-mono text-slate-500">
          Fonte: {serialConnected ? 'HARDWARE_SERIAL_REAL (USB)' : 'SERVIDOR_PROCESSO_REAL + MODELO_OPTICO'}
        </div>
      </div>

      {/* Real-Time Telemetry Metrics Grid (Powers, Voltages, Coupling, Thermal, Host CPU/RSS) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs font-mono tabular-nums">
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Pot. Elétrica</div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">{liveBudget.electricalPowerW.toFixed(3)} W</div>
          <div className="text-[10px] text-slate-400">{liveBudget.supplyVoltageV.toFixed(1)} V DC</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Pot. Óptica TX</div>
          <div className="text-sm font-semibold text-sky-700 mt-0.5">{liveBudget.opticalTxPowerMw.toFixed(2)} mW</div>
          <div className="text-[10px] text-slate-400">I_LED {liveBudget.ledCurrentMa} mA</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Pot. Óptica RX</div>
          <div className="text-sm font-semibold text-emerald-700 mt-0.5">{liveBudget.opticalRxPowerMw.toFixed(2)} mW</div>
          <div className="text-[10px] text-slate-400">
            {liveBudget.opticalPowerDbm !== null ? `${liveBudget.opticalPowerDbm} dBm` : '−∞ dBm'}
          </div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Acoplamento</div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">{liveBudget.couplingEfficiencyPct.toFixed(1)} %</div>
          <div className="text-[10px] text-slate-400">η={(meanEta * 100).toFixed(0)}% · θ={analyzerDeg}°</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Dissip. Térmica</div>
          <div className="text-sm font-semibold text-amber-700 mt-0.5">{liveBudget.thermalPowerW.toFixed(3)} W</div>
          <div className="text-[10px] text-slate-400">T_j {latestSample?.junctionTempC ?? 24}°C</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">CPU Host (Real)</div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">{hostInfo?.cpuUtilPct ?? 0} %</div>
          <div className="text-[10px] text-slate-400">Load {hostInfo?.loadAvg1m ?? 0}</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">Memória RSS</div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">{hostInfo?.rssMb ?? 0} MB</div>
          <div className="text-[10px] text-slate-400">Heap {hostInfo?.heapUsedMb ?? 0} MB</div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
          <div className="text-[10px] text-slate-500">
            {profile === 'arduino' ? 'ADC 10-bit / PWM' : 'Uptime Processo'}
          </div>
          <div className="text-sm font-semibold text-slate-900 mt-0.5">
            {profile === 'arduino'
              ? `${liveBudget.arduinoAdc10Bit} / ${liveBudget.arduinoPwm8Bit}`
              : `${hostInfo?.uptimeS ?? 0} s`}
          </div>
          <div className="text-[10px] text-slate-400">
            {profile === 'arduino' ? 'A0 / D9 (0-255)' : `${hostInfo?.arch ?? 'cpu'}`}
          </div>
        </div>
      </div>

      {/* Sliders + Live Time-Series Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5 space-y-3 bg-slate-50 border border-slate-200 rounded-md p-3 text-xs">
          <div className="font-semibold text-slate-800 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            Atuadores de Potência e Polarização
          </div>
          <label className="block space-y-1">
            <div className="flex justify-between font-mono text-slate-600">
              <span>Corrente Emissor (I_LED)</span>
              <span className="tabular-nums font-semibold text-slate-900">{ledCurrentMa} mA</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={ledCurrentMa}
              onChange={(e) => setLedCurrentMa(Number(e.target.value))}
              className="w-full accent-sky-600"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between font-mono text-slate-600">
              <span>Analisador Polarizador θ (MIT 6.161)</span>
              <span className="tabular-nums font-semibold text-slate-900">{analyzerDeg}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={5}
              value={analyzerDeg}
              onChange={(e) => setAnalyzerDeg(Number(e.target.value))}
              className="w-full accent-amber-600"
            />
          </label>
        </div>

        <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-md p-3">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 mb-1">
            <span className="flex items-center gap-1.5 font-semibold text-slate-800">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              Osciloscópio Real-Time ({samples.length}/30 amostras · 1 Hz)
            </span>
            <span>
              <span className="text-sky-700">── RX (mW)</span> · <span className="text-amber-700">── Elétrica (W)</span>
            </span>
          </div>
          <svg viewBox="0 0 500 130" className="w-full h-28" role="img" aria-label="Gráfico em tempo real de potência óptica e elétrica">
            <line x1={24} y1={22} x2={476} y2={22} stroke="#e2e8f0" strokeWidth={1} />
            <line x1={24} y1={69} x2={476} y2={69} stroke="#e2e8f0" strokeWidth={1} />
            <line x1={24} y1={116} x2={476} y2={116} stroke="#cbd5e1" strokeWidth={1.2} />
            {chartPaths.elecPath && (
              <path d={chartPaths.elecPath} fill="none" stroke="#d97706" strokeWidth={1.8} />
            )}
            {chartPaths.rxPath && (
              <path d={chartPaths.rxPath} fill="none" stroke="#0284c7" strokeWidth={2.2} />
            )}
            <text x={24} y={14} className="fill-slate-500 text-[9px] font-mono">
              Escala RX max={chartPaths.maxRx.toFixed(2)} mW · Elétrica max={chartPaths.maxElec.toFixed(2)} W
            </text>
          </svg>
        </div>
      </div>

      {/* Versão Arduino: Web Serial Hardware Bridge + Firmware .ino */}
      {profile === 'arduino' && (
        <div className="border-t border-slate-200 pt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Usb className="w-4 h-4 text-amber-600" />
                Ponte Hardware Arduino / ESP32 (Web Serial 115200)
              </h3>
              <button
                type="button"
                onClick={() =>
                  serialConnected ? void disconnectArduinoSerial() : void connectArduinoSerial()
                }
                className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded transition-colors ${
                  serialConnected
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }`}
              >
                {serialConnected ? 'Desconectar USB' : 'Conectar Arduino USB'}
              </button>
            </div>

            {serialError && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
                {serialError}
              </div>
            )}

            <div className="bg-slate-900 text-slate-200 rounded p-2.5 font-mono text-[10px] h-28 overflow-y-auto space-y-0.5">
              {serialLog.length === 0 ? (
                <div className="text-slate-400">
                  Aguardando frames JSON da porta serial (ex.: {`{"power":true,"pwm":140,"adc":512,"v_pd":2.502,"angle":30}`})
                </div>
              ) : (
                serialLog.map((l, idx) => <div key={idx}>{l}</div>)
              )}
            </div>
          </div>

          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Sketch Firmware Arduino (parametrix_gbs_optics.ino)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copySketch()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 rounded text-slate-700"
                >
                  {copiedSketch ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedSketch ? 'Copiado' : 'Copiar .ino'}
                </button>
                <button
                  type="button"
                  onClick={downloadSketch}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-900 hover:bg-slate-800 rounded text-white"
                >
                  <Download className="w-3 h-3" />
                  Baixar .ino
                </button>
              </div>
            </div>
            <pre className="h-32 overflow-y-auto bg-slate-900 text-emerald-200 p-2.5 rounded font-mono text-[10px] leading-relaxed">
              {arduinoSketch}
            </pre>
          </div>
        </div>
      )}
    </section>
  );
};
