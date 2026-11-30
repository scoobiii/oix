import React from 'react';
import type { GBSInstanceSpec } from '../gbs/engine';

interface OpticalCircuitSvgProps {
  spec: GBSInstanceSpec;
  meanPhotonsPerMode: number[];
}

export const OpticalCircuitSvg: React.FC<OpticalCircuitSvgProps> = ({ spec, meanPhotonsPerMode }) => {
  const M = spec.modes;
  const couplings = spec.interferometer.type === 'beamsplitter_mesh' ? (spec.interferometer.couplings ?? []) : [];

  const padTop = 36;
  const railGap = 52;
  const height = padTop + Math.max(1, M - 1) * railGap + 44;
  const xStart = 96;
  const meshWidth = Math.max(220, couplings.length * 76 + 60);
  const xEnd = xStart + meshWidth;
  const xLoss = xEnd + 58;
  const xDet = xLoss + 72;
  const width = xDet + 92;

  return (
    <div className="w-full overflow-x-auto bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex items-center justify-between gap-4 mb-3">
        <h3 className="text-sm font-semibold text-slate-900">Esquemático do Circuito Fotônico</h3>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {M} modos · {spec.detector === 'pnr' ? 'Detectores PNR' : 'Detectores Limiar'} · {couplings.length} acopladores
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto min-w-[540px]"
        role="img"
        aria-label={`Diagrama do circuito fotônico GBS com ${M} modos`}
      >
        <defs>
          <marker id="arrow-cyan" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#0284c7" />
          </marker>
        </defs>

        {/* Waveguide rails */}
        {Array.from({ length: M }).map((_, m) => {
          const y = padTop + m * railGap;
          const r = spec.squeezing[m] ?? 0;
          const eta = spec.transmissivity[m] ?? 1;
          const meanN = meanPhotonsPerMode[m] ?? 0;

          return (
            <g key={`mode-${m}`}>
              {/* Squeezer input label */}
              <rect x={8} y={y - 16} width={76} height={32} rx={4} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={1} />
              <text x={14} y={y - 2} className="fill-slate-500 text-[10px] font-mono">
                M{m} r={r.toFixed(2)}
              </text>
              <text x={14} y={y + 10} className="fill-sky-700 text-[10px] font-mono font-medium">
                ⟨n⟩={meanN.toFixed(3)}
              </text>

              {/* Optical waveguide */}
              <line
                x1={84}
                y1={y}
                x2={xDet - 10}
                y2={y}
                stroke={r > 0 ? '#0284c7' : '#94a3b8'}
                strokeWidth={r > 0 ? 2 : 1.25}
                strokeDasharray={r > 0 ? undefined : '4 3'}
                markerEnd="url(#arrow-cyan)"
              />

              {/* Loss attenuator block */}
              <rect x={xLoss - 22} y={y - 13} width={44} height={26} rx={3} fill="#fffbeb" stroke="#d97706" strokeWidth={1} />
              <text x={xLoss} y={y + 3} textAnchor="middle" className="fill-amber-800 text-[10px] font-mono">
                η={eta.toFixed(2)}
              </text>

              {/* Detector block */}
              <path
                d={`M ${xDet} ${y - 14} L ${xDet + 20} ${y - 14} A 14 14 0 0 1 ${xDet + 20} ${y + 14} L ${xDet} ${y + 14} Z`}
                fill="#0f172a"
              />
              <text x={xDet + 46} y={y + 3} className="fill-slate-700 text-[10px] font-mono">
                {spec.detector === 'pnr' ? 'PNR' : 'CLICK'}
              </text>
            </g>
          );
        })}

        {/* Mach-Zehnder Couplers */}
        {couplings.map((bs, idx) => {
          const x = xStart + 42 + idx * 74;
          const yA = padTop + bs.modeA * railGap;
          const yB = padTop + bs.modeB * railGap;
          const yMid = (yA + yB) / 2;

          return (
            <g key={`bs-${idx}`}>
              <line x1={x} y1={yA} x2={x} y2={yB} stroke="#0f172a" strokeWidth={2} />
              <circle cx={x} cy={yA} r={4} fill="#0284c7" stroke="#ffffff" strokeWidth={1.5} />
              <circle cx={x} cy={yB} r={4} fill="#0284c7" stroke="#ffffff" strokeWidth={1.5} />
              <rect x={x - 24} y={yMid - 11} width={48} height={22} rx={3} fill="#ffffff" stroke="#94a3b8" strokeWidth={1} />
              <text x={x} y={yMid + 3} textAnchor="middle" className="fill-slate-800 text-[9px] font-mono">
                θ={bs.theta.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* Unitary / Identity indicator when not mesh */}
        {spec.interferometer.type !== 'beamsplitter_mesh' && (
          <g>
            <rect
              x={xStart + 30}
              y={padTop - 16}
              width={meshWidth - 60}
              height={Math.max(36, (M - 1) * railGap + 32)}
              rx={6}
              fill="#f1f5f9"
              stroke="#64748b"
              strokeWidth={1.25}
            />
            <text
              x={xStart + meshWidth / 2}
              y={padTop + ((M - 1) * railGap) / 2 + 4}
              textAnchor="middle"
              className="fill-slate-800 text-xs font-mono font-semibold"
            >
              {spec.interferometer.type === 'identity' ? 'Identidade (I_M)' : 'Matriz Unitária U'}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
