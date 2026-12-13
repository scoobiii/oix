# OIX — Linha paralela de computador óptico móvel até TOP500 / Green500

**Data-base:** 13/12/2026. **Tipo:** roadmap de pesquisa e engenharia; datas são janelas de planejamento, não promessas. **Estado inicial:** software, simulação e pesquisa documental; nenhum processador óptico físico OIX foi demonstrado.

## 1. Decisão de arquitetura

OIX manterá duas linhas paralelas e interoperáveis:

| Linha | Objetivo | Primeira entrega |
|---|---|---|
| A — Mobile Classical/Heterogeneous | Computador móvel ARM64 com software, controle, modelos e aceleradores digitais | OIX Mobile Workstation: HMI, runtime, CLI, jobs, storage e APIs |
| B — Optical Compute | Acelerador fotônico integrado e sistema óptico heterogêneo | OIX Photonic Compute Module: demonstrador externo/tethered |

A linha A entrega valor antes e fornece controle, software, benchmark e mercado à linha B. A linha B começa em simulação e instrumentação, evolui para PIC/placa externa e só depois considera integração portátil.

O celular será inicialmente host/controlador, não um processador óptico interno. O primeiro módulo físico será externo, conectado por USB-C, Ethernet ou instrumentação de laboratório. Integração ao chassi só após orçamento de potência, térmica, volume, alinhamento, segurança laser, BOM e confiabilidade.

## 2. Diagnóstico do OIX atual

### Base existente
- Projeto GBS-ARM64: MVP de simulador clássico de pequenas instâncias de Gaussian Boson Sampling, com execução ARM64/Android e registro de resultados. Não é hardware quântico e não demonstra vantagem quântica.
- Catálogo TFLN/LNOI: referências de fotônica integrada e aceleradores fotônicos.
- Workbench de pesquisa óptica/quântica: comparação bibliográfica, VUC, Lean4/Z3 e fluxo CAD/CAE/CAM.
- Taxonomia de dispositivos: guias de onda, MZI, moduladores, acopladores, detectores, materiais e interfaces.
- Código de simulação, VUC e interface web no workspace OIX.

### Lacunas que impedem chamar o projeto de computador óptico
1. Workload-alvo do primeiro acelerador ainda não congelado.
2. Sem orçamento fechado de laser, moduladores, drivers, detectores, ADC/DAC, memória, controle, refrigeração e conversão de energia.
3. Sem PDK/processo selecionado, DRC aprovado ou foundry sign-off.
4. Sem PIC OIX fabricado, caracterizado e medido.
5. Sem integração de hardware real ao host móvel.
6. Sem HPL/Green500 medido em sistema OIX físico.

Primeiro foco recomendado: acelerador fotônico especializado em álgebra linear/inferência, não computador universal totalmente óptico. Eletrônica permanece responsável por controle, memória, conversões, precisão, não linearidades e execução geral até que cada função óptica prove vantagem.

## 3. Repositórios externos a estudar

Triagem baseada em README, documentação e metadados públicos; não é auditoria completa de código, segurança, dependências ou reprodução científica. Não copiar nem fazer merge automaticamente.

| Repositório | Valor potencial | Decisão |
|---|---|---|
| [SiEPIC/opics](https://github.com/SiEPIC/opics) | Simulador de circuitos fotônicos baseado em parâmetros S; exemplos e testes; licença MIT indicada | Prioridade A: avaliar adaptador para circuitos PIC |
| [solgaardlab/neurophox](https://github.com/solgaardlab/neurophox) | Simulação de redes unitárias/MZI e dispositivos fotônicos; licença MIT indicada | Prioridade A: referência para mesh MZI e redes ONN |
| [JeremieMelo/pytorch-onn](https://github.com/JeremieMelo/pytorch-onn) | Treinamento e co-design de modelos de computação óptica com PyTorch | Prioridade A: avaliar fluxos de treinamento/co-design |
| [danieleschmidt/photonic-nn-foundry](https://github.com/danieleschmidt/photonic-nn-foundry) | NumPy, MZI, mesh Clements, multiplicação óptica via SVD e SPSA | Prioridade B: baseline didático; verificar maturidade |
| [gdsfactory/gdsfactory](https://github.com/gdsfactory/gdsfactory) | Projeto/layout PIC e fluxo de fabricação baseado em PDK | Prioridade A: avaliar geração GDS e fluxo PDK |
| [flaport/fdtd](https://github.com/flaport/fdtd) | Solver eletromagnético FDTD em Python, suporte opcional a GPU | Prioridade B: referência para simulação de dispositivos |
| [shawnStelzer/iron-photonics](https://github.com/shawnStelzer/iron-photonics) | Simulação difrativa em Rust e redes neurais ópticas difrativas | Prioridade C: linha alternativa D²NN |

Plano de integração:
- Congelar matriz de avaliação: licença, atividade, testes, precisão física, formatos, dependências, ARM64, APIs, exportação e proveniência.
- Preferir adaptadores finos e dependências versionadas.
- Fork somente com necessidade técnica, licença compatível, CI e mantenedor.
- OIX mantém contratos, schemas, benchmarks e evidências; upstream não se torna produto OIX.

## 4. Roadmap paralelo

| Janela | Linha A — móvel | Linha B — óptica | Gate de saída |
|---|---|---|---|
| 2026–2027 | OIX Mobile software em ARM64: HMI, runtime, CLI, jobs, SQLite, API, VUC; baseline CPU/GPU | Modelos MZI/PIC, circuitos fotônicos e FDTD de estruturas selecionadas; workload inicial | Mobile reproduzível; contratos/unidades congelados; simulação convergente e comparação independente |
| 2027–2029 | Demonstrador móvel com inferência local/cloud e interface para acelerador externo; telemetria de energia, temperatura e latência | Bancada óptica clássica instrumentada e primeiro circuito PIC/MZI de laboratório | Sinal/compute físico medido com instrumentos calibrados; simulado separado de medido |
| 2029–2032 | Workstation portátil heterogênea: CPU/NPU/GPU + módulo fotônico externo, SDK e runtime | Primeiro módulo fotônico programável para tarefa restrita, com eletrônica e conversões incluídas na medição | Comparação com baseline digital na mesma tarefa, precisão, batch, latência e energia total |
| 2032–2035 | Dock/módulo compacto; estudar integração ao chassi se térmica e segurança permitirem | Segunda geração PIC/packaging, calibração automática, tolerância e repetibilidade | Protótipo portátil funcional e caracterizado; BOM e suprimentos documentados |
| 2035–2040 | Plataforma mobile-to-edge-to-cloud com scheduler heterogêneo | Cluster piloto de aceleradores fotônicos com rede óptica, memória eletrônica e computação híbrida | Workload escalável, eficiência de sistema medida, confiabilidade |
| 2040+ | Mobile como terminal/controlador ou workstation especializada; não presumir exascale de bolso | HPC fotônico/heterogêneo, estudo de FP64/HPL, interconexão, memória e tolerância a falhas | Submissão TOP500 após HPL válido; Green500 com medição de potência aceita |

### Marcos de produto
- M1 — Mobile software demonstrator: meta 2027.
- M2 — Optical lab demonstrator: meta 2028–2029; não é ainda computador móvel.
- M3 — Tethered photonic accelerator: meta 2029–2032.
- M4 — Portable heterogeneous computer: meta 2032–2035.
- M5 — Photonic edge cluster: meta 2035–2040.
- M6 — TOP500/Green500 candidate: 2040+ como alvo de pesquisa de alto risco, sem data prometida de conquista.

## 5. Arquitetura de referência

1. Mobile host: Android/ARM64, HMI, scheduler, armazenamento, telemetria e segurança.
2. Compute digital: CPU/NPU/GPU para controle, memória, pré/pós-processamento e fallback.
3. Photonic compute: PIC MZI/ring/diffractive conforme workload, laser, moduladores, detectores e acoplamento.
4. Control plane: MCU/FPGA/ASIC para bias, DAC/ADC, sincronismo e monitoramento.
5. Interconnect: USB-C/Ethernet no demonstrador; co-packaged optics somente após validação.
6. Thermal/power: fonte/bateria, drivers, conversores, dissipação e consumo total.
7. Software: compiler/graph lowering, runtime, device adapter, calibration, telemetry e benchmark.
8. Verification: VUC independente para requisitos, dados, hashes, logs, incerteza e aceitação.

## 6. TOP500 e Green500: critérios separados

- TOP500 classifica desempenho medido em HPL/LINPACK. Gate: HPL Rmax válido, execução/configuração documentadas, resultado reproduzível e submissão aceita.
- Green500 ordena sistemas TOP500 pelo desempenho HPL por watt, em GFLOP/s/W. Gate: mesmo sistema e execução HPL com medição de potência segundo metodologia aplicável.
- Meta estratégica: primeiro entrar no TOP500; depois perseguir Top 10 Green500; Top 3 é uma ambição posterior, somente com protótipo e curva medida. O ranking muda por edição.
- Benchmark fotônico especializado deve reportar MAC/s, TOPS, precisão, erro, latência, throughput, joules/operação, potência total, área, massa e custo. Não converter esses números em HPL FLOPS sem benchmark correspondente.

Referência de novembro de 2026: o primeiro colocado Green500 reportou 73.282 GFLOP/s/W e 3.046 PFLOP/s HPL; o primeiro TOP500 reportou 2.198 EFLOP/s HPL. São fotografias daquela edição, não requisitos fixos para o futuro. Atualizar o baseline a cada edição.

Um acelerador pode ser excelente numa tarefa e ainda não executar HPL/FP64 com precisão, memória e comunicação exigidas. MAC/s, baud, bandwidth ou inferência especializada não provam equivalência TOP500.

## 7. Métricas obrigatórias

| Dimensão | Métricas |
|---|---|
| Computação | HPL Rmax/Rpeak quando aplicável; MAC/s e TOPS por precisão; utilização; erro numérico |
| Energia | laser wall-plug, drivers, DAC/ADC, detectores, host, memória, rede e cooling; GFLOP/s/W; joules/resultado |
| Latência | first-result, batch/tail latency, caminho óptico, conversão e calibração |
| Escala | dimensão matricial, canais, comprimentos de onda, modos, fan-out, comunicação e overhead |
| Portabilidade | volume, massa, W, Wh, autonomia e temperatura em regime |
| Robustez | drift, recalibração, tolerância de fabricação, falhas e vida útil |
| Reprodutibilidade | commit, versão, dataset, seed, configuração, instrumentos, calibração, hash, incerteza e log bruto |

A fronteira de potência deve incluir laser, drivers, conversores, detectores, memória, host, rede e refrigeração conforme o sistema. Não medir apenas o PIC.

## 8. Gates VUC

- G0 Research: hipótese, literatura e workload.
- G1 Model: equações, unidades, hipóteses, solver e erro congelados.
- G2 Simulation: convergência, testes independentes e incerteza.
- G3 Device design: layout, stack, PDK, DRC, packaging e revisão de fabricação.
- G4 Physical measurement: PIC/placa real, instrumentos calibrados, dados brutos e repetição.
- G5 System prototype: módulo integrado; potência, temperatura, latência e precisão do sistema.
- G6 Scale/HPC: escalabilidade, rede, memória, tolerância a falhas e HPL.
- G7 Ranking submission: documentação, execução e potência aceitas pela organização da lista.

Estados: PASS / FAIL / UNVERIFIED. Ausência de dado é UNVERIFIED, nunca PASS. O agente que desenvolve não pode ser o único validador.

## 9. Donos MEX

- OIX: PIC, dispositivos, circuitos ópticos, modelos, bibliografia, arquitetura do acelerador e benchmark fotônico.
- ParametrIX: CAD/CAE/CAM, geometria, embalagem, tolerância, dissipação e workstation móvel.
- HIX: Harness/runtime, compilador, roteamento de jobs, adaptadores e agentes.
- VUC: evidência independente, testes, hashes, assinatura e gates.
- DataIX Cloud: GPU/HPC de comparação, storage e cluster híbrido.
- MEX Silicon: controladores digitais, NPU/RISC-V, drivers, ASIC/FPGA e integração eletrônica.
- TURBIX/MEX Energia: energia e refrigeração para cluster; não são pré-requisitos do protótipo móvel inicial.

## 10. Decisões pendentes antes do primeiro protótipo físico

1. Workload primário: inferência matricial, convolução, processamento de sinal ou outro.
2. Plataforma da primeira PIC: TFLN/LNOI, SiN, SOI ou híbrida, escolhida por benchmark, PDK e parceiro.
3. Mecanismo: MZI mesh, ring/resonator, difrativo ou combinação.
4. Laser: externo/integrado, wavelength e estabilidade.
5. Interface: USB-C, Ethernet ou instrumentação de laboratório.
6. Precisão, conversão optoeletrônica e calibração.
7. Laboratório, PDK, foundry/OSAT, orçamento e responsável pela medição.

Este roadmap não autoriza compra, tape-out ou alegação de fabricação.

## Referências

- [SiEPIC/opics](https://github.com/SiEPIC/opics)
- [solgaardlab/neurophox](https://github.com/solgaardlab/neurophox)
- [JeremieMelo/pytorch-onn](https://github.com/JeremieMelo/pytorch-onn)
- [photonic-nn-foundry](https://github.com/danieleschmidt/photonic-nn-foundry)
- [gdsfactory](https://github.com/gdsfactory/gdsfactory)
- [flaport/fdtd](https://github.com/flaport/fdtd)
- [iron-photonics](https://github.com/shawnStelzer/iron-photonics)
- [Large-scale photonic processors and their applications (2025)](https://www.nature.com/articles/s44310-025-00075-4)
- [Photonic accelerators for AI across cloud and edge platforms (2026)](https://www.nature.com/articles/s41566-026-01987-z)
- [TOP500 November 2026](https://www.top500.org/lists/top500/2026/11/)
- [Green500 November 2026](https://www.top500.org/lists/green500/2026/11/)
- [TOP500/Green500 submission methodology](https://www.top500.org/project/call-for-participation/)
