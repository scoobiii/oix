# MEX Digital ID — contrato de integração da unidade

**Estado:** contrato de integração proposto; não representa IAM implantado nem concede acesso de produção.

## Regra corporativa
Toda identidade humana ou de agente deve possuir um MEX Access Seal verificável antes de qualquer operação produtiva. O selo identifica titular, tipo, responsável humano (obrigatório para agentes), unidade, papel, nível L0–L5, competências avaliadas, processos, recursos, ambientes, permissões, evidências, emissor, aprovadores, validade, estado e versão da política.

## Decisão de acesso
A unidade deve aplicar autorização em cada operação, com menor privilégio e escopo exato: **BU + processo + recurso/repositório + ambiente + ação**. A decisão deve verificar assinatura criptográfica por autoridade confiável, status ACTIVE, validade, treinamento, avaliação, evidências, identidade/owner, MFA ou workload identity e aprovações exigidas. Qualquer ausência, divergência, expiração, suspensão ou revogação resulta em DENY e estado UNVERIFIED. Não confiar em campos enviados pelo próprio cliente sem validação da assinatura e do registro de revogação.

## Papéis e separação
- MPPO define perfis, competências, trilhas e responsabilidades.
- MEX Academy registra formação e avaliações.
- MEX Access Authority emite, renova, suspende e revoga selos.
- Owner da unidade/processo aprova escopos e necessidade de acesso.
- IAM local aplica a decisão e registra cada tentativa.
- VUC verifica evidências de forma independente; não concede acesso nem valida o próprio trabalho.

## Identidades de agentes
Cada agente tem identidade técnica individual, owner humano nominal, modelo/versão, configuração, ferramentas permitidas, limites, ambiente, logs e kill switch. Alteração material de modelo, ferramenta, prompt/política ou risco exige reavaliação. Agente não possui autoridade societária, profissional, jurídica ou de aprovação reservada a humanos.

## Níveis
L0 visitante; L1 aprendiz em sandbox; L2 operador com SOP e supervisão; L3 especialista em processo delimitado; L4 administrador somente dos sistemas designados; L5 aprovador/owner humano formal. Nível não substitui escopo nem alçada.

## Aplicação específica
- MEX Group: políticas, governança, finanças, dados corporativos e aprovações.
- MEX Energia: engenharia, combustível, HSE, licenças e operação física; exigir responsável técnico quando aplicável.
- DataIX Cloud: cloud, IAM, dados, infraestrutura, incidentes e continuidade.
- MEX Silicon: IP, EDA, verificação, cadeia de suprimentos e dados de projeto.
- ParametrIX: CAD/CAE/CAM, MCP, configuração, builds e gates técnicos.
- VUC: proveniência, cadeia de custódia, políticas e resultados PASS/FAIL/UNVERIFIED; manter independência.
- MEX AI: modelos, agentes, ferramentas, políticas, avaliação, logs e kill switch.
- TURBIX: engenharia, fabricação, inspeção, ensaios e comissionamento.
- OIX: fotônica, instrumentação, simulação e resultados medidos.

## Registro obrigatório
Registrar subject_id, credential_id, request_id, unidade, processo, recurso, ambiente, ação, decisão, motivos, versão de política, timestamp UTC, aprovador quando houver, evidências e resultado. Proteger logs contra alteração e limitar dados pessoais conforme LGPD e política de retenção.

## Limite de implantação
Este documento define o contrato esperado. Até existir autoridade de emissão, verificação criptográfica, registro de revogação, integração IAM e testes de ponta a ponta, o acesso produtivo permanece sob os controles existentes e nenhum selo documental deve ser tratado como autorização. Ausência de integração = UNVERIFIED, não PASS.
