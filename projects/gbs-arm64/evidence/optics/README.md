# Evidências de Experimentos Clássicos de Óptica (`evidence/optics/`)

Este diretório armazena registros VUC para experimentos clássicos (`EXPERIMENTO_CLASSICO`) derivados de protocolos do MIT 6.161 / 8.02 executados fisicamente na bancada Opção B.

## Estado atual dos protocolos

| `fragment_id` | Curso | `state` | `evidence_ref` | Motivo (`reasons`) |
|---|---|---|---|---|
| `OPT-6.161-POL-01` | MIT 6.161 | `not_run` | `null` | Bancada física ESP32 + LED + fotodiodo não conectada nesta sessão |
| `OPT-8.02-INT-01` | MIT 8.02 | `not_run` | `null` | Interferômetro físico clássico não montado nesta sessão |

Regra VUC v2: nenhum protocolo acima pode ser marcado como `verified` sem um log bruto real e seu hash SHA-256 em `evidence_ref`.
