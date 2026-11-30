# Evidências VUC — GBS-ARM64

Este diretório documenta o protocolo de evidências criptográficas VUC para execuções do emulador clássico GBS-ARM64.

## Regras de integridade

1. `executed=true` só é gravado quando uma execução real completa no runtime alvo (Node ARM64/x64 ou Web Worker local) com métricas reais (`duracao_ms`, `peak_rss_mb`).
2. Cada job emite:
   - `hash_input`: SHA-256 canônico da especificação de circuito.
   - `hash_output`: SHA-256 canônico das amostras, distribuição exata/aproximada e métricas de erro.
   - `hash_processo`: SHA-256 de `gbs-arm64 | node_version | commit | timestamp`.
   - `assinatura_ed25519`: assinatura Ed25519 verificável por `POST /api/vuc/formal-verify` ou `npm run vuc:proof`.
3. O certificado mais recente gerado por `npm run vuc:proof` é gravado em `proof/vuc-latest.json`.
