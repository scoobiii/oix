# GBS-ARM64 — Emulador clássico de amostragem bosônica gaussiana

**Projeto ParametrIX One | Estado: MVP IMPLEMENTADO (SIMULADOR CLÁSSICO — NÃO É HARDWARE QUÂNTICO)**

## Objetivo

Desenvolver e validar no celular ARM64, desktop e VM um **simulador clássico** de instâncias pequenas de Gaussian Boson Sampling (GBS), registrando resultados, desempenho, limites de memória e evidências reproduzíveis pelo VUC.

O software emula matematicamente um circuito fotônico. Não gera fótons, não controla um processador quântico físico e não demonstra vantagem quântica ou superioridade sobre supercomputadores TOP500.

## Escopo do MVP

Incluído:

- especificação JSON de fontes, modos, interferômetro, perdas e detectores;
- circuito pequeno de referência com resultados comparáveis a cálculo exato (Hafnian & Torontonian);
- execução local ARM64, incluindo Android/Termux, Desktop x86_64 e VM Linux, além da interface web responsiva;
- saída em amostras e estatísticas, com semente reprodutível;
- medição de tempo, memória, precisão e erro (TVD, divergência KL, $\chi^2$);
- persistência de jobs e evidências VUC em SQLite (`data/parametrix.sqlite`) + JSON (`proof/vuc-latest.json`).

Fora do MVP:

- emular a escala do Jiuzhang 4.0 ou outros experimentos com milhares de eventos;
- alegar que o celular supera TOP500;
- controlar hardware óptico ou produzir estados quânticos;
- declarar validade científica com base apenas em hashes ou testes internos.

## Terminologia e níveis de resultado

| Rótulo | Significado |
|---|---|
| `SIMULACAO_EXATA` | Resultado calculado exatamente para a instância pequena definida (Hafnian / Torontonian) |
| `SIMULACAO_APROXIMADA` | Método aproximado; erro e observáveis cobertos devem ser declarados |
| `EXPERIMENTO_CLASSICO` | Medição óptica clássica, por exemplo LED, interferômetro e fotodetector |
| `EXPERIMENTO_QUANTICO` | Ensaio com preparação e detecção quânticas verificáveis; não faz parte do MVP |
| `NOT_RUN` / `INCONCLUSIVE` | Execução ausente ou evidência insuficiente |

Uma simulação clássica de GBS não é uma execução em computador quântico. Reproduzir algumas estatísticas não é o mesmo que reproduzir a distribuição completa de contagens.

## Plano de sprints

| Sprint | Foco | Entregáveis | Critério de aceite |
|---|---|---|---|
| S0 — Especificação | Congelar escopo, formatos e ambiente ARM64 | `spec/gbs-instance.schema.json`, `README.md`, plano de teste | Unidades, limites, estados e ambiente documentados |
| S1 — Referência matemática | Instância pequena de GBS e oráculo de comparação | `src/gbs/engine.ts`, cálculo exato Hafnian/Torontonian, testes positivos/negativos | Saídas reproduzíveis para casos pequenos; tolerâncias declaradas |
| S2 — Execução ARM64 | Rodar a instância no celular/desktop/VM e medir recursos | `scripts/gbs-cli.ts`, `scripts/onboard.ts`, log de tempo e memória | Comando reproduzível; erro e uso de recursos registrados |
| S3 — Persistência VUC | Gravar jobs, estado, hashes e retomada | `src/vuc/crypto.ts`, `src/vuc/store.ts`, store SQLite/JSON, testes de adulteração | Jobs idempotentes; adulteração detectada; `executed=true` só com log real |
| S4 — Aproximação e relatório | Método aproximado com TVD declarado e limitações | Comparação térmica/aproximada vs exata e `docs/limitations.md` | Comparação cobre a mesma instância, observáveis e número de amostras |
| S5 — Demonstração | Documentação e pacote de entrega | Interface Web Mobile/Desktop/VM, CLI e `proof/vuc-latest.json` | Outra pessoa reproduz os resultados no ambiente documentado |

Não marcar sprint como concluído sem artefatos e evidência de execução. Teste falho, dependência ausente ou resultado inconclusivo deve aparecer como tal.

## Entregáveis do repositório

```text
projects/gbs-arm64/
├── README.md
├── spec/
│   ├── gbs-instance.schema.json
│   └── example-small.json
├── benchmarks/
│   └── benchmark-schema.json
├── evidence/
│   └── README.md
└── docs/
    ├── architecture.md
    ├── validation-plan.md
    └── limitations.md
```

Motor matemático, CLI, ledger VUC e suíte de testes residem no código-fonte principal do workspace (`src/gbs/`, `src/vuc/`, `scripts/`, `tests/`).

## Backlog priorizado

### P0 — Necessário para o MVP

- [x] Definir esquema e unidades para entradas GBS (`spec/gbs-instance.schema.json`).
- [x] Implementar instância pequena de referência (`spec/example-small.json`).
- [x] Comparar saída com um método independente para casos tratáveis (Hafnian eigenvalue vs matching perfeito; Torontonian vs soma PNR).
- [x] Testar perdas, probabilidades normalizadas e entradas inválidas.
- [x] Medir tempo e memória no dispositivo em execução real (`performance.now()`, `process.memoryUsage().rss`).
- [x] Persistir configuração, semente, versão, status e hashes em SQLite.
- [x] Distinguir execução real, simulação e resultado não executado.
- [x] Documentar instalação e reprodução.

### P1 — Após validação do P0

- [x] Suportar detector de limiar (Torontonian) e detector com resolução de número de fótons (PNR / Hafnian).
- [x] Implementar modelo de perdas ($\eta_k \in (0, 1]$) na matriz de covariância $\sigma_Q$.
- [x] Testar retomada após interrupção e idempotência por `idempotency_key`.
- [ ] Comparar benchmark coletado em dispositivo ARM64 físico (Termux) com x86_64 desktop/VM.
- [x] Acrescentar análise de incerteza estatística ($\chi^2$, TVD, divergência KL) e amostras.

### P2 — Pesquisa futura

- [ ] Investigar algoritmos aproximados e fronteiras de simulabilidade para $M > 16$.
- [ ] Explorar integração com simuladores ópticos existentes.
- [ ] Criar adaptador de hardware somente com equipamento e API documentados.
- [ ] Planejar experimento quântico com laboratório parceiro.
- [ ] Avaliar benchmark externo revisado antes de qualquer alegação de vantagem.

## CAPEX — investimento inicial

### Opção A: somente emulador no celular / desktop / VM

Pressupõe dispositivo já disponível e desenvolvimento local. **CAPEX de hardware adicional: R$0**, sem contar o custo histórico do telefone ou horas de desenvolvimento. Custos de eletricidade, internet e armazenamento pertencem ao OPEX.

### Opção B: demonstração adicional de comunicação óptica clássica

Esta bancada envia bits por luz; não é um computador quântico. Valores abaixo são estimativas de planejamento, não cotações atuais. Confirmar preço, frete e compatibilidade antes de comprar.

| Item | Qtd. | Faixa estimada (R$) | Uso |
|---|---:|---:|---|
| ESP32 ou placa compatível | 1–2 | 25–90 | Codificar e decodificar a mensagem |
| LED visível de baixa potência | 1–3 | 3–15 | Transmissor óptico |
| Fototransistor ou fotodiodo básico | 1–2 | 5–30 | Receptor |
| Resistores, jumpers e protoboard | 1 lote | 25–50 | Montagem |
| Adaptador USB-OTG/USB-serial | 1 | 15–35 | Interface com o celular |
| Fibra plástica curta, opcional | 1 | 25–60 | Canal óptico guiado |
| Base e suportes simples | 1 lote | 30–70 | Alinhamento |
| Amplificador/condicionamento analógico, opcional | 1 | 25–80 | Melhorar a leitura do fotodetector |
| Reserva para frete/reposição | — | 50–100 | Contingência |

**Orçamento-alvo:** selecionar peças para não ultrapassar R$500 com frete. Se o total cotado exceder esse limite, remover primeiro fibra e amplificador; preservar transmissor, receptor, microcontrolador e conexão de dados.

A bancada óptica clássica valida comunicação por luz, alinhamento e leitura de sinal. Não valida estados de fóton único, GBS físico ou computação quântica.

## OPEX — operação

| Categoria | Como registrar |
|---|---|
| Energia | Medir potência média do telefone/placa; custo = kWh × tarifa local |
| Conectividade | Zero se operar offline; caso contrário, registrar plano ou uso |
| Armazenamento | Local no dispositivo; registrar tamanho e política de retenção |
| Manutenção | Substituição de cabos, LED, fotodetector ou suporte, se houver |
| Desenvolvimento | Horas por sprint; não contabilizar como gratuito |
| Serviços externos | Cloud/API/licenças; zero somente se nenhum serviço pago for usado |

## Interfaces e persistência VUC

Cada execução registra:

- `job_id`, `created_at`, `status`, `model_type`;
- arquivo/JSON de entrada e `hash_input` SHA-256;
- parâmetros do circuito, unidades, seed e versão do código;
- arquitetura/OS/versão do runtime e limites de memória;
- método exato/aproximado e observáveis comparados;
- número de amostras, tempo (`duracao_ms`), pico de memória (`peak_rss_mb`), métricas de erro (TVD);
- saída serializada (`hash_output`) e assinatura `assinatura_ed25519`.

Estados permitidos: `pending`, `running`, `verified`, `rejected`, `inconclusive`, `not_run`.

Hash demonstra integridade dos bytes. Assinatura verificada pode apoiar autenticidade. Nenhum dos dois demonstra sozinho que um ensaio quântico físico foi executado ou que uma alegação de vantagem está correta.

## Benchmark e alegações

Comparações só são válidas quando especificam:

1. a mesma instância e os mesmos parâmetros;
2. a mesma tarefa e formato de saída;
3. a precisão ou tolerância de erro;
4. o número de amostras e observáveis;
5. o hardware, software, versão e recursos usados;
6. se o método é exato ou aproximado.

Não escrever “supera TOP500” com base em comparar workloads diferentes ou repetir uma estimativa publicada para outro equipamento. Resultado aceitável: “no dispositivo X, a instância Y executou em Z segundos com erro W, usando o método M”.
