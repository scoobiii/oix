import React from 'react';
import type { GBSPatternOutcome } from '../gbs/engine';

interface DistributionChartSvgProps {
  outcomes: GBSPatternOutcome[];
  capturedMass: number;
  method: string;
}

export const DistributionChartSvg: React.FC<DistributionChartSvgProps> = ({ outcomes, capturedMass, method }) => {
  const maxVal = Math.max(
    0.05,
    ...outcomes.map((o) => Math.max(o.exactProbability, o.sampledFrequency)),
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Distribuição de Contagens (Exato Hafnian/Torontonian vs. Amostrado)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Método ativo: <span className="font-mono text-slate-700">{method}</span> · Massa Fock capturada:{' '}
            <span className="font-mono tabular-nums text-slate-700">{(capturedMass * 100).toFixed(2)}%</span>
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-sky-600 inline-block rounded-xs" />
            P exato
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-2.5 bg-slate-800 inline-block rounded-xs" />
            Frequência amostrada
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {outcomes.slice(0, 10).map((row) => {
          const exactPct = (row.exactProbability / maxVal) * 100;
          const sampPct = (row.sampledFrequency / maxVal) * 100;
          const delta = row.sampledFrequency - row.exactProbability;

          return (
            <div key={row.patternKey} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-3 sm:col-span-2 font-mono text-slate-800 truncate" title={row.patternKey}>
                {row.patternKey}
              </div>
              <div className="col-span-5 sm:col-span-7 space-y-1">
                <div className="h-2 bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-sky-600 transition-all duration-200"
                    style={{ width: `${Math.min(100, exactPct)}%` }}
                  />
                </div>
                <div className="h-2 bg-slate-100 rounded-xs overflow-hidden">
                  <div
                    className="h-full bg-slate-800 transition-all duration-200"
                    style={{ width: `${Math.min(100, sampPct)}%` }}
                  />
                </div>
              </div>
              <div className="col-span-4 sm:col-span-3 text-right font-mono tabular-nums text-[11px] text-slate-700">
                <div>
                  {row.exactProbability.toFixed(4)} / {row.sampledFrequency.toFixed(4)}
                </div>
                <div className="text-[10px] text-slate-400">
                  n={row.sampledCount} ({delta >= 0 ? '+' : ''}
                  {(delta * 100).toFixed(2)}%)
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MatrixHeatmapProps {
  title: string;
  subtitle: string;
  matrix: number[][];
}

export const MatrixHeatmap: React.FC<MatrixHeatmapProps> = ({ title, subtitle, matrix }) => {
  const maxAbs = Math.max(
    1e-6,
    ...matrix.flat().map((v) => Math.abs(v)),
  );

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="mb-3">
        <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      <div className="overflow-x-auto">
        <div
          className="inline-grid gap-px bg-slate-200 border border-slate-200 p-px"
          style={{ gridTemplateColumns: `repeat(${matrix[0]?.length ?? 1}, minmax(44px, 1fr))` }}
        >
          {matrix.map((row, r) =>
            row.map((val, c) => {
              const intensity = Math.min(1, Math.abs(val) / maxAbs);
              const bg =
                val >= 0
                  ? `rgba(2, 132, 199, ${0.06 + intensity * 0.65})`
                  : `rgba(217, 119, 6, ${0.06 + intensity * 0.65})`;
              const textLight = intensity > 0.62;
              return (
                <div
                  key={`${r}-${c}`}
                  className={`px-1.5 py-2 text-center font-mono text-[11px] tabular-nums ${
                    textLight ? 'text-white font-medium' : 'text-slate-800'
                  }`}
                  style={{ backgroundColor: bg }}
                  title={`[${r},${c}] = ${val.toFixed(5)}`}
                >
                  {val.toFixed(3)}
                </div>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
};
