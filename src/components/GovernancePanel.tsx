import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

const CLI_COMMANDS = [
  {
    label: '1. Validar ambiente Node >= 22 (Termux proot / Desktop / VM)',
    cmd: 'export PATH=/usr/local/node22/bin:/usr/bin:/usr/local/bin:$PATH && npm run onboard',
  },
  {
    label: '2. Executar suíte de testes com cobertura 100%',
    cmd: 'npm test -- --run --coverage --coverage.thresholds.lines=100 --coverage.thresholds.functions=100 --coverage.thresholds.branches=100 --coverage.thresholds.statements=100',
  },
  {
    label: '3. Executar instância GBS de referência no CLI ARM64/x64',
    cmd: 'npm run cli:gbs -- projects/gbs-arm64/spec/example-small.json --shots 2000 --seed 42',
  },
  {
    label: '4. Gerar e validar prova formal VUC v2 (proof/vuc-latest.json)',
    cmd: 'npm run vuc:proof && npm run audit:cad',
  },
];

export const GovernancePanel: React.FC = () => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const copyCommand = async (idx: number, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      setCopiedIdx(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Terminologia e Honestidade Científica */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">
          Terminologia, Níveis de Resultado e Limites Científicos
        </h2>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
          O GBS-ARM64 emula matematicamente um circuito fotônico em CPU clássica (ARM64 mobile, Desktop x86_64 ou VM
          Linux). Não gera fótons, não controla hardware quântico físico e não afirma superioridade sobre
          supercomputadores TOP500.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Rótulo</th>
                <th className="py-2 pl-4 font-medium">Significado Verificável</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 pr-4 font-mono font-medium text-sky-700 whitespace-nowrap">SIMULACAO_EXATA</td>
                <td className="py-2.5 pl-4 text-slate-700">
                  Probabilidades exatas calculadas via Hafnian (PNR) ou Torontonian (Limiar) para instâncias tratáveis (M ≤ 6).
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-medium text-amber-700 whitespace-nowrap">SIMULACAO_APROXIMADA</td>
                <td className="py-2.5 pl-4 text-slate-700">
                  Amostragem marginal térmica independente; erro TVD e observáveis comparados contra o exato são declarados.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-medium text-slate-800 whitespace-nowrap">EXPERIMENTO_CLASSICO</td>
                <td className="py-2.5 pl-4 text-slate-700">
                  Bancada opcional de comunicação óptica clássica (ESP32 + LED + fotodetector), não quântica.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-medium text-slate-500 whitespace-nowrap">EXPERIMENTO_QUANTICO</td>
                <td className="py-2.5 pl-4 text-slate-700">
                  Ensaio físico com preparação e detecção de fótons únicos verificáveis — fora do escopo deste MVP.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-4 font-mono font-medium text-slate-500 whitespace-nowrap">NOT_RUN / INCONCLUSIVE</td>
                <td className="py-2.5 pl-4 text-slate-700">
                  Execução ausente ou evidência insuficiente; nunca mascarado como sucesso.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* MIT OCW Optics Integration & VUC Evidence Separation */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Cursos de Óptica MIT OCW &amp; Separação de Evidências VUC
        </h3>
        <p className="text-xs text-slate-600 mt-1 max-w-4xl leading-relaxed">
          Material didático do MIT OCW (CC BY-NC-SA 4.0) entra como <span className="font-mono">MATERIAL_DIDATICO_REFERENCIADO</span> ou{' '}
          <span className="font-mono">EXERCICIO_RESOLVIDO</span> (regressão determinística em <span className="font-mono">tests/optics/</span>).
          Somente <span className="font-mono">EXPERIMENTO_CLASSICO</span> com log físico real e <span className="font-mono">evidence_ref</span> SHA-256 pode receber <span className="font-mono">verified</span>.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Curso MIT OCW</th>
                <th className="py-2 px-3 font-medium">Foco</th>
                <th className="py-2 px-3 font-medium">Artefato no Repositório</th>
                <th className="py-2 pl-3 font-medium">Estado VUC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">2.71 / 2.710</td>
                <td className="py-2 px-3 text-slate-600">Snell, Fresnel, Brewster, difração</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">EXERCICIO_RESOLVIDO (opticsLab.ts)</td>
                <td className="py-2 pl-3 font-mono text-sky-700">regressão PASS</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">6.161</td>
                <td className="py-2 px-3 text-slate-600">Malus 3 polarizadores, fibra, detectores</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">OPT-6.161-POL-01 + regressão</td>
                <td className="py-2 pl-3 font-mono text-slate-500">not_run (sem bancada física)</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">6.637</td>
                <td className="py-2 px-3 text-slate-600">Fontes, moduladores, fotodetectores</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">MATERIAL_DIDATICO_REFERENCIADO</td>
                <td className="py-2 pl-3 font-mono text-slate-500">doc / referência</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">6.974</td>
                <td className="py-2 px-3 text-slate-600">Maxwell, ressonadores, óptica integrada</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">MATERIAL_DIDATICO_REFERENCIADO</td>
                <td className="py-2 pl-3 font-mono text-slate-500">doc / referência</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">6.007</td>
                <td className="py-2 px-3 text-slate-600">Guias de onda, reflexão total interna</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">EXERCICIO_RESOLVIDO (Snell/TIR)</td>
                <td className="py-2 pl-3 font-mono text-sky-700">regressão PASS</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">8.02</td>
                <td className="py-2 px-3 text-slate-600">Michelson, franjas e redes de difração</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">OPT-8.02-INT-01 + regressão</td>
                <td className="py-2 pl-3 font-mono text-slate-500">not_run (sem bancada física)</td>
              </tr>
              <tr>
                <td className="py-2 pr-3 font-mono font-medium text-slate-900 whitespace-nowrap">8.421 / 8.422</td>
                <td className="py-2 px-3 text-slate-600">Física Atômica e Óptica (AMO)</td>
                <td className="py-2 px-3 font-mono text-[11px] text-slate-700">MATERIAL_DIDATICO_REFERENCIADO</td>
                <td className="py-2 pl-3 font-mono text-slate-500">doc / referência</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Execução Mobile Termux ARM64 / Desktop / VM */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h3 className="text-base font-semibold text-slate-900">
          Execução Reproduzível em Mobile (Termux ARM64), Desktop e VM
        </h3>
        <p className="text-xs text-slate-600 mt-1">
          A persistência usa <span className="font-mono">node:sqlite</span> nativo do Node &ge; 22 (sem compilação C++
          nativa), permitindo execução direta no proot-distro Debian ARM64 e em qualquer VM Linux.
        </p>

        <div className="mt-4 space-y-3">
          {CLI_COMMANDS.map((item, idx) => (
            <div key={item.label} className="bg-slate-50 border border-slate-200 rounded-md p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-medium text-slate-800">{item.label}</span>
                <button
                  type="button"
                  onClick={() => void copyCommand(idx, item.cmd)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[32px] text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedIdx === idx ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  {copiedIdx === idx ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <pre className="text-[11px] font-mono text-slate-900 overflow-x-auto whitespace-pre-wrap break-all">
                {item.cmd}
              </pre>
            </div>
          ))}
        </div>
      </div>

      {/* Sprints & CAPEX */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Plano de Sprints (S0–S5)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">Sprint</th>
                  <th className="py-2 px-2 font-medium">Entregáveis</th>
                  <th className="py-2 pl-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S0 · Spec</td>
                  <td className="py-2 px-2 text-slate-600">JSON Schema, README, plano</td>
                  <td className="py-2 pl-2 font-mono text-emerald-700">Implementado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S1 · Math</td>
                  <td className="py-2 px-2 text-slate-600">Hafnian, Torontonian, oráculo</td>
                  <td className="py-2 pl-2 font-mono text-emerald-700">Implementado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S2 · ARM64</td>
                  <td className="py-2 px-2 text-slate-600">CLI, RSS, latência wall-time</td>
                  <td className="py-2 pl-2 font-mono text-emerald-700">Implementado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S3 · VUC v2</td>
                  <td className="py-2 px-2 text-slate-600">SQLite, Journal, Ed25519</td>
                  <td className="py-2 pl-2 font-mono text-emerald-700">Implementado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S4 · Aprox</td>
                  <td className="py-2 px-2 text-slate-600">Térmico vs Exato, TVD, limites</td>
                  <td className="py-2 pl-2 font-mono text-emerald-700">Implementado</td>
                </tr>
                <tr>
                  <td className="py-2 pr-2 font-medium text-slate-900 whitespace-nowrap">S5 · Demo</td>
                  <td className="py-2 px-2 text-slate-600">UI Web + CLI + prova ARM64 física</td>
                  <td className="py-2 pl-2 font-mono text-amber-700">Aguardando celular físico</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">CAPEX &amp; OPEX</h3>
          <p className="text-xs text-slate-500 mb-3">
            Opção A (Emulador Mobile/VM): <span className="font-mono font-semibold text-slate-800">R$ 0</span> hardware
            adicional. Opção B (Bancada Óptica Clássica LED+ESP32): teto <span className="font-mono">R$ 500</span>.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-2 font-medium">Componente (Opção B)</th>
                  <th className="py-2 px-2 font-medium text-right">Faixa (R$)</th>
                  <th className="py-2 pl-2 font-medium">Papel Clássico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                <tr>
                  <td className="py-1.5 pr-2 text-slate-800">ESP32 + USB-OTG</td>
                  <td className="py-1.5 px-2 text-right font-mono">40–125</td>
                  <td className="py-1.5 pl-2 text-slate-600">Codec e link serial celular</td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-2 text-slate-800">LED + Fotodiodo + Protoboard</td>
                  <td className="py-1.5 px-2 text-right font-mono">33–95</td>
                  <td className="py-1.5 pl-2 text-slate-600">Transmissor/receptor clássico</td>
                </tr>
                <tr>
                  <td className="py-1.5 pr-2 text-slate-800">Fibra plástica + Base + Frete</td>
                  <td className="py-1.5 px-2 text-right font-mono">105–230</td>
                  <td className="py-1.5 pl-2 text-slate-600">Alinhamento (remover fibra se &gt;500)</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 mt-3">
            OPEX: registrar consumo (kWh × tarifa), armazenamento SQLite local e horas por sprint sem presumir custo zero.
          </p>
        </div>
      </div>
    </div>
  );
};
