# Plano de Validação — GBS-ARM64

## Casos Positivos Exatos

1. **Vácuo Comprimido 1-Modo**: $P(2m) = \frac{1}{\cosh r} \frac{(2m)!}{(2^m m!)^2} \tanh^{2m} r$ e $P(2m+1) = 0$.
2. **Efeito Hong-Ou-Mandel (2 modos)**: Dois modos igualmente comprimidos em divisor 50:50 ($\theta = \pi/4$) produzem $P(1,1) = 0$ por interferência destrutiva de pares.
3. **Consistência Hafnian vs Matching Perfeito**: O algoritmo rápido de traço/autovalores do Hafnian deve coincidir com a enumeração por força bruta de matchings perfeitos até $10^{-11}$.
4. **Consistência Torontonian vs Soma PNR**: $P_{\text{click}}(0,\dots,0)$ e $P_{\text{click}}(1,\dots,1)$ coincidem com as somas marginais de contagens de fótons.
5. **Canal com Perda Total ($\eta = 0$)**: $\sigma_Q = I_{2M}$, resultando em $P(0,\dots,0) = 1$.

## Casos Negativos

1. Matriz $U$ não-unitária deve ser rejeitada com erro explícito.
2. Transmissividade fora de $[0, 1]$ ou dimensões incompatíveis devem falhar na validação.
3. Alteração de 1 byte na saída ou assinatura VUC deve ser detectada por `formalVerify`.
