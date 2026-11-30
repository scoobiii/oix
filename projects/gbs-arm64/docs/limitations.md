# Limitações Declaradas — GBS-ARM64

1. **Escala computacional**: O cálculo exato do Hafnian e do Torontonian escala exponencialmente com o número de fótons/modos ($O(n^3 2^{n/2})$ e $O(k^3 2^k)$). O MVP restringe a execução exata a $M \le 6$ modos e corte $n_{\max} \le 8$ fótons para manter latência previsível em celulares ARM64 e VMs.
2. **Truncamento de espaço de Fock**: Probabilidades PNR somadas até um corte finito $N_{\text{cut}}$ ficam ligeiramente abaixo de $1.0$ quando o squeezing $r$ é alto ($r > 0.8$), pois a cauda de múltiplos fótons acima do corte é truncada. O valor exato da massa de probabilidade capturada ($\sum P$) é sempre reportado.
3. **Natureza clássica**: Toda simulação roda em silício clássico (CPU ARM64/x86_64/Browser JS). Não há preparação de estados quânticos físicos nem vantagem quântica.
4. **Método aproximado**: Quando `SIMULACAO_APROXIMADA` é selecionado (amostrador marginal/térmico independente sem correlação de fase multi-modo), as correlações de interferência quântica entre modos desaparecem, elevando o TVD — comportamento esperado e medido explicitamente.
