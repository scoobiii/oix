# Arquitetura — GBS-ARM64

1. **Núcleo Matemático (`src/gbs/engine.ts`)**:
   - Álgebra linear complexa (`Complex`, inversão por Gauss-Jordan com pivoteamento parcial, determinante complexo).
   - Malha interferométrica unitária $U$ (decomposição de divisores de feixe $R(\theta, \phi)$ ou matriz unitária validada $\|U^\dagger U - I\|_F < 10^{-8}$).
   - Construção da matriz de covariância no espaço de fase Husimi-$Q$ ($\sigma_Q = \sigma + \frac{1}{2}I_{2M}$) com modelo de perdas $\eta_k \in [0, 1]$.
   - Cálculo exato de probabilidades PNR via **Hafnian** ($O(n^3 2^{n/2})$) e detectores de limiar via **Torontonian** ($O(k^3 2^k)$).
   - Amostrador determinístico reproduzível (Mulberry32) e comparador aproximado (campo médio / termalizado) com medição explícita de TVD e $\chi^2$.

2. **Ledger VUC e Persistência (`src/vuc/crypto.ts`, `src/vuc/store.ts`)**:
   - Assinatura Ed25519 + SHA-256 usando `node:crypto`.
   - Armazenamento relacional local offline em SQLite (`node:sqlite` `DatabaseSync`, nativo no Node >= 22 sem dependência C++ externa para compatibilidade ARM64/Termux).

3. **Interface Mobile, Desktop e VM (`src/App.tsx`, `server.ts`, `scripts/gbs-cli.ts`)**:
   - Mesma base de código executando via CLI em Termux ARM64 / VM Linux e via SPA + API Express na porta 3000.
