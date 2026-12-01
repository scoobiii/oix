# OIX — inventário fotônico e ecossistema externo

**Revisão:** 1.0 · **Estado:** catálogo de requisitos e pesquisa; não declara dispositivos fabricados.  
**Ownership:** OIX mantém taxonomia fotônica, literatura, claims científicos e trade studies. ParametrIX mantém CAD/CAE/CAM e integração do produto. VUC verifica evidências. HIX orquestra agentes.

## 1. Escopo

O domínio OIX cobre o PIC isolado, dispositivos ópticos discretos, fontes, acoplamento, roteamento, detecção, gates ópticos, instrumentação e acessórios do ecossistema. O produto-alvo é um computador heterogêneo portátil completo; o PIC é um subsistema identificado, não o sistema inteiro.

## 2. Inventário de dispositivos PIC

| ID | Dispositivo | Função | Parâmetros a caracterizar | Estado inicial |
|---|---|---|---|---|
| OP-001 | Laser / optical source | portadora óptica | λ, linewidth, potência, RIN, polarização, wall-plug, estabilidade | UNKNOWN |
| OP-002 | Waveguide | transporte | cross-section, n_eff, dispersão, perda, rugosidade | UNKNOWN |
| OP-003 | Bend / crossing | roteamento | raio, perda, crosstalk, footprint | UNKNOWN |
| OP-004 | Splitter / combiner | dividir/recombinar | razão, excesso de perda, banda, balanceamento | UNKNOWN |
| OP-005 | Directional coupler | acoplamento evanescente | gap, comprimento, razão, tolerância | UNKNOWN |
| OP-006 | Grating / edge coupler | interface chip-fibra | eficiência, banda, alinhamento, repetibilidade | UNKNOWN |
| OP-007 | Phase shifter | controle de fase | Vπ, potência, banda, drift, histerese | UNKNOWN |
| OP-008 | EO modulator | codificação | VπL, banda, insertion loss, chirp, bias | UNKNOWN |
| OP-009 | MZI / MZI mesh | interferência e computação | extinction, balanceamento, fase, crosstalk, calibração | UNKNOWN |
| OP-010 | Microring / resonator | seleção espectral | Q, FSR, linewidth, tuning, thermal sensitivity | UNKNOWN |
| OP-011 | Filter / AWG | seleção de canal | passband, ripple, isolation, insertion loss | UNKNOWN |
| OP-012 | Polarization control | gestão de polarização | extinction, drift, dependência de λ | UNKNOWN |
| OP-013 | Photodetector | conversão O/E | responsivity, bandwidth, dark current, saturation | UNKNOWN |
| OP-014 | Monitor photodiode | monitoramento | responsivity, range, calibration | UNKNOWN |
| OP-015 | Optical switch | seleção de caminho | switching time, loss, crosstalk, power | UNKNOWN |
| OP-016 | Isolator/circulator | direção/reflexões | isolation, insertion loss, wavelength | UNKNOWN |
| OP-017 | Nonlinear element | operações não lineares | threshold, efficiency, noise, stability | UNKNOWN |
| OP-018 | Optical memory/state element | armazenar estado | retention, write/read, endurance, volatility | UNKNOWN |
| OP-019 | Thermal tuner/heater | ajuste térmico | tuning efficiency, power, time constant, crosstalk | UNKNOWN |
| OP-020 | Test/monitor structure | caracterização | geometry, calibration access, repeatability | UNKNOWN |

Checklist de inventário, não BOM selecionada. Elementos podem ser internos ao PIC, híbridos, discretos ou omitidos após trade study.

## 3. Taxonomia de gates ópticos

Catalogar portas lógicas e funções, mas não assumir implementação fotônica prática com fan-out e cascata comparáveis à lógica CMOS.

| Família | Funções para avaliação | Arquiteturas a pesquisar | Métricas |
|---|---|---|---|
| Básica | NOT, buffer, AND, OR | MZI/interferência, não linearidade, detecção | contraste, threshold, ruído, energia |
| Universal | NAND, NOR | redes interferométricas, SOA-MZI, não linearidade | cascateamento, fan-out, margem |
| Combinacional | XOR, XNOR, majority, comparator | interferência coerente, ressonadores | estabilidade de fase, BER |
| Seleção | MUX, DEMUX, encoder, decoder | MZI switch, microring, wavelength routing | crosstalk, perda, latência |
| Aritmética | half/full adder, subtractor, multiplier, accumulator | circuitos fotônicos específicos/híbridos | carry, precisão, conversão |
| Computação numérica | MAC, MVM, matrix multiply, convolution | MZI mesh, difração, arrays moduladores | precisão efetiva, calibração, throughput |
| Estado | latch, flip-flop, register, buffer | bistabilidade e arquiteturas óptico-eletrônicas | retenção, refresh, energia |
| Controle | clock, reset, enable, interlock | normalmente eletrônico ou híbrido | sincronização e fail-safe |

### Ficha obrigatória por gate

gate_id, nome, função booleana/numérica, tabela verdade ou contrato matemático, arquitetura física, paper(s), stack de materiais, comprimento de onda, polarização, portas, bias, potência óptica, potência elétrica, latência, taxa, erro/BER, contraste, fan-out, profundidade de cascata, sensibilidade térmica, método de calibração, modelo CAE, layout CAD, processo CAM, medição e evidência VUC.

Sem fonte ou medição, registrar UNKNOWN e explicar como obter o dado. Uma demonstração de paper não é implementação OIX.

## 4. Ecossistema externo

| Família | Itens | Dados de qualificação |
|---|---|---|
| Fontes | laser interno/externo, fonte de bancada, driver, isolador, monitor | λ, potência, RIN, linewidth, estabilidade, segurança |
| Transporte óptico | fibra, patch cord, pigtail, connector, adapter, splitter | tipo, λ, perda, limpeza, raio mínimo |
| Transceptores | módulos ópticos externos e conversores | taxa, alcance, padrão, potência, temperatura |
| Energia | carregadores, fontes, cabos, docks, baterias, BMS | perfis, proteção, ripple, eficiência, compatibilidade |
| Acessórios | dock, display, periféricos, storage externo e rede | protocolo, energia, compatibilidade, drivers |
| Teste | OSA, power meter, VNA, osciloscópio, RF probes, microscope | calibração, faixa, incerteza, serial |
| Montagem | probe cards, fixtures, die attach, fiber alignment stages | repetibilidade, tolerância, processo |
| Serviço | kits de limpeza, conectores substitutos, módulos e peças | manutenção, rastreabilidade, EOL |

## 5. CAD/CAE/CAM: contribuição científica

O catálogo ../research/TFLN-REFERENCE-CATALOG.md permanece a fonte bibliográfica. Referências orientam perguntas e decisões; não fornecem automaticamente PDK, processo, layout, licença de fabricação ou evidência do produto.

- Fabricação de guias e ressonadores: trade study de stack, resist, gravação e caracterização; não copiar parâmetros sem texto completo e aprovação da foundry.
- Integração LN/SiN e transfer printing: interfaces híbridas, perdas de acoplamento, alinhamento, compatibilidade de processo e risco de assembly.
- Microrressonadores: Q, FSR, sensibilidade térmica e trade-offs de filtros/tuning.
- Tensor core, convolução e ray tracing: workloads e computação especializada. GOPS/TOPS/TMAC/s/Gbaud não equivalem a HPL/LINPACK.

## 6. Maturidade e proveniência

| Evidência | Classificação |
|---|---|
| DOI/abstract/paper | PAPER_REPORTED |
| equação/cálculo sem solver numérico | ANALYTICAL |
| solver com parâmetros e convergência | SIMULATED |
| medição com instrumento/calibração/incerteza | MEASURED |
| datasheet/manual do fabricante | MANUFACTURER_SPECIFIED |
| revisão independente de claim e artefato | INDEPENDENTLY_VERIFIED |

Uma medição publicada por terceiros continua PAPER_REPORTED para nosso produto.

## 7. Fronteiras de fabricação

OIX não autoriza CAM nem substitui foundry. PIC só pode entrar em fabricação quando houver PDK e revisão, layer map, DRC/LVS aplicável, design rules, mask data prep, traveler aprovado, process owner, sign-off e metrologia definida. Sem isso: BLOCKED.

## 8. Regra zero-fake

Nenhum gate, componente, carregador, fonte, fibra, dock, instrumento ou fornecedor é contabilizado como implementado por estar nesta lista. Estado inicial UNKNOWN ou NOT_IMPLEMENTED. Não inventar datasheets, MPNs, preços, tolerâncias, resultados, fornecedores ou compatibilidade. Hash comprova integridade do arquivo, não verdade física.

## 9. Integração

- ParametrIX consome o catálogo para requisitos, CAD/CAE/CAM, BOM e package.
- VUC verifica schema, consistência, proveniência e artefatos dentro do escopo implementado.
- HIX orquestra revisão, sessões e ferramentas autorizadas; não fabrica resultados.
