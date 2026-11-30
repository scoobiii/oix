# Protocolo Clássico OPT-6.161-POL-01 (Polarização e Fotodetector)

- **Classificação**: `EXPERIMENTO_CLASSICO` (não quântico)
- **Estado atual**: `not_run` (motivo: bancada física ESP32 + LED + fotodiodo não conectada nesta sessão)
- **Procedimento previsto na bancada Opção B**:
  1. Alimentar LED visível via saída PWM/DAC estável do ESP32.
  2. Posicionar polarizador fixo e analisador rotativo ($0^\circ$ a $180^\circ$ em passos de $15^\circ$).
  3. Registrar leitura ADC do fotodiodo via USB-OTG serial no dispositivo ARM64.
  4. Gravar log bruto JSONL e calcular SHA-256 (`evidence_ref`) antes de transicionar o journal para `verified`.
