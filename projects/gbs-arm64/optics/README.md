# Óptica MIT OCW — Índice, Licença CC BY-NC-SA 4.0 e Estrutura (GBS-ARM64)

Este diretório documenta a integração de referências abertas do **MIT OpenCourseWare (OCW)** ao projeto **ParametrIX GBS-ARM64**, separando estritamente material didático, testes numéricos de regressão (incluindo o **Validador Óptico-Geométrico VUC**) e experimentos físicos em bancada óptica clássica.

## Diretrizes de Licença — CC BY-NC-SA 4.0

Todo conteúdo originado do MIT OpenCourseWare é regido pela licença **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)**:

1. **Atribuição obrigatória (BY)**: citar explicitamente o curso, número da disciplina, docentes/autores originais e a URL pública do MIT OCW em cada arquivo `sources.md`.
2. **Uso não comercial (NC)**: o material referenciado do OCW destina-se exclusivamente a pesquisa, estudo, ensino e validação acadêmica dentro do ParametrIX, sem comercialização direta de apostilas, listas ou vídeos do MIT.
3. **Compartilha-Igual (SA)**: adaptações diretas de textos ou protocolos baseados em conteúdo do OCW devem manter licença compatível CC BY-NC-SA 4.0.
4. **Sem redistribuição de PDFs originais**: este repositório **não** hospeda nem copia PDFs ou vídeos do MIT OCW; mantém apenas links oficiais, resumos autorais e implementações matemáticas independentes em TypeScript.

## Taxonomia de Evidências (VUC vs. MIT OCW)

| Rótulo | Natureza | Pode receber `verified` no VUC? | Localização |
|---|---|---|---|
| `MATERIAL_DIDATICO_REFERENCIADO` | Notas, ementas e listas do MIT OCW | **Não** (`not_run` / documentação) | `projects/gbs-arm64/optics/mit-*/sources.md` |
| `EXERCICIO_RESOLVIDO` | Equações paraxiais ABCD, Snell/Fresnel, Malus, Michelson e feixe Gaussiano conferidas contra solução analítica | **Não** como experimento físico (regressão determinística / validador óptico-geométrico) | `src/gbs/opticsLab.ts`, `src/vuc/opticalGeometricValidator.ts`, `tests/optics/mit_optics.test.ts` |
| `EXPERIMENTO_CLASSICO` | Execução física na bancada óptica clássica (ESP32 + LED + lente + fotodiodo) com log real e hash SHA-256 | **Sim**, somente com `evidence_ref` SHA-256 de medição real | `projects/gbs-arm64/evidence/optics/` |

## Índice de Cursos MIT OCW Integrados

| Curso | Título / Foco | Papel no GBS-ARM64 & VUC Óptico-Geométrico | Estado |
|---|---|---|---|
| `2.71 / 2.710` | **Optics** (Mechanical Engineering) — óptica geométrica, matrizes paraxiais ABCD, equação dos fabricantes de lentes, Snell/Fresnel, Brewster, difração | Base para perfil de lentes biconvexas (`LatheGeometry`), invariante simplético $\det(M_{\text{ABCD}})=n_1/n_2$ e validação Fresnel/Brewster | `MATERIAL_DIDATICO_REFERENCIADO` + `EXERCICIO_RESOLVIDO` |
| `6.161` | **Modern Optics Project Laboratory** (EECS) — polarização (Malus), interferometria, moduladores, detectores, fibras ópticas | Protocolo clássico `OPT-6.161-POL-01` e regressão de cascata de Malus | `MATERIAL_DIDATICO_REFERENCIADO` + `EXERCICIO_RESOLVIDO` + protocolo `not_run` |
| `6.637` | **Optical Signals, Devices, and Systems** (EECS) — fontes, moduladores, acoplamento em guias, fotodetectores | Dimensionamento clássico transmissor/receptor e acoplamento feixe-fibra | `MATERIAL_DIDATICO_REFERENCIADO` |
| `6.974` | **Fundamentals of Photonics: Quantum Electronics** (EECS) — equações de Maxwell, propagação do parâmetro complexo $q(z)$ de feixes Gaussianos, ressonadores e óptica integrada | Base para propagação Gaussiana $w(z)$, fase de Gouy $\zeta(z)$ e verificação de recorte por abertura no VUC | `MATERIAL_DIDATICO_REFERENCIADO` + `EXERCICIO_RESOLVIDO` |
| `6.007` | **Electromagnetic Energy: From Motors to Lasers** (EECS) — guias de onda ópticos, reflexão total interna, raio de curvatura em fibras | Validação de reflexão interna total (TIR) e raio mínimo de curvatura em guias S-bend | `MATERIAL_DIDATICO_REFERENCIADO` + `EXERCICIO_RESOLVIDO` |
| `8.02` | **Electricity & Magnetism** (Physics) — ondas EM, interferômetro de Michelson, redes de difração, poder de resolução | Protocolo clássico `OPT-8.02-INT-01` e regressão de franjas/redes | `MATERIAL_DIDATICO_REFERENCIADO` + `EXERCICIO_RESOLVIDO` + protocolo `not_run` |
| `8.421 / 8.422` | **Atomic and Optical Physics I / II** (Physics) — interação átomo-luz, coerência e estados quânticos da luz (referência teórica) | Referência conceitual para limites entre óptica clássica e estados comprimidos (squeezed) | `MATERIAL_DIDATICO_REFERENCIADO` |

## Estrutura de Pastas Proposta

```text
projects/gbs-arm64/
├── optics/
│   ├── README.md                                  # Este índice, licença CC BY-NC-SA 4.0 e taxonomia
│   ├── mit-2.71/
│   │   └── sources.md                             # Fontes OCW 2.71/2.710 (ABCD, Fresnel, lentes)
│   ├── mit-6.161/
│   │   ├── sources.md                             # Fontes OCW 6.161 (polarização, fibra, detectores)
│   │   └── protocols/
│   │       └── lab-01-polarization-interferometry.md
│   ├── mit-6.637/
│   │   └── sources.md                             # Fontes OCW 6.637 (dispositivos e sinais ópticos)
│   ├── mit-8.02/
│   │   └── sources.md                             # Fontes OCW 8.02 (Michelson e redes de difração)
│   └── mit-8.421-8.422/
│       └── sources.md                             # Fontes OCW 8.421/8.422 (AMO teórico)
├── evidence/
│   └── optics/
│       └── README.md                              # Logs físicos reais com evidence_ref SHA-256
└── ...
src/
├── gbs/
│   └── opticsLab.ts                               # Equações determinísticas MIT OCW (Snell, Malus, Michelson, CAD/CAE/CAM)
└── vuc/
    └── opticalGeometricValidator.ts               # Validador Óptico-Geométrico VUC (ABCD, feixe Gaussiano, Heisenberg, guias curvos)
tests/
└── optics/
    └── mit_optics.test.ts                         # Suíte de regressão determinística 100% cobertura
```
