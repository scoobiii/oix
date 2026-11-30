# ParametrIX — Índice Principal

ParametrIX reúne ferramentas de engenharia, simulação numérica reproduzível e ledger criptográfico VUC (SHA-256 + Ed25519).

## Projetos

| Projeto | Descrição | Estado | Documentação |
|---|---|---|---|
| **GBS-ARM64** | Emulador clássico de Gaussian Boson Sampling (GBS) para Mobile ARM64 (Termux), Desktop e VM | MVP funcional implementado / verificação contínua | [`projects/gbs-arm64/README.md`](./projects/gbs-arm64/README.md) |

## Execução rápida (Mobile Termux ARM64 / Desktop / VM)

```bash
export PATH=/usr/local/node22/bin:/usr/bin:/usr/local/bin:$PATH
npm run onboard
npm test -- --run
npm run cli:gbs -- projects/gbs-arm64/spec/example-small.json --shots 2000 --seed 42
npm run vuc:proof
npm run dev
```

Consulte [`projects/gbs-arm64/README.md`](./projects/gbs-arm64/README.md) para o escopo completo, plano de sprints, orçamento CAPEX/OPEX, terminologia científica e critérios de aceite.
