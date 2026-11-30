# `projects/gbs-arm64/optics/tests/optics` — Índice de Testes Determinísticos

Os testes automatizados de regressão óptica (MIT OCW 2.71, 6.161, 6.007, 8.02 e Validador Óptico-Geométrico VUC) executados pelo Vitest residem na raiz em `tests/optics/mit_optics.test.ts`, mantendo 100% de cobertura em linhas, funções, branches e statements.

Execute:
```bash
npm test -- --run --coverage --coverage.thresholds.lines=100 --coverage.thresholds.functions=100 --coverage.thresholds.branches=100 --coverage.thresholds.statements=100
```
