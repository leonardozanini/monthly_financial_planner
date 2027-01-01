# Preparação para uso familiar e eventual oferta comercial

## Direção

O uso inicial é familiar. A oferta comercial é uma possibilidade futura. A exceção de uso exclusivamente particular e não econômico deve ser avaliada para cada tratamento. Antes de oferecer o serviço a terceiros, identificar os agentes de tratamento e as responsabilidades de cada um.

## Implementado no aplicativo

- Saída da sessão atual e remoção da preferência local de espaço.
- Informações de privacidade acessíveis na entrada e no aplicativo.
- Download iniciado pelo próprio usuário com os dados básicos da conta e suas associações a espaços. O arquivo não inclui tokens nem lançamentos financeiros compartilhados.
- Cabeçalhos adicionais de proteção na Vercel.

O download é limitado e não substitui o atendimento completo aos direitos do titular. A exclusão de conta e a retenção exigem um procedimento definido.

## Antes de convidar famílias externas em escala

O fluxo de solicitação de exclusão e a revisão de titularidade estão descritos em [ACCOUNT-DELETION.md](ACCOUNT-DELETION.md). A migração precisa ser validada e aplicada antes da publicação dessa funcionalidade.

1. Identificar o controlador de cada finalidade, o contato de privacidade e o responsável por atender solicitações. Avaliar a necessidade de encarregado conforme o enquadramento.
2. Documentar dados, finalidades, bases legais, compartilhamentos, prazos e fornecedores. Separar dados necessários à conta dos dados financeiros compartilhados.
3. Revisar contratos e transferências internacionais com Supabase e Vercel. Avaliar qualquer futuro serviço de cobrança, envio ou IA antes de integrá-lo.
4. Finalizar o aviso de privacidade com identificação e contato do controlador, finalidades, duração, compartilhamentos e direitos.
5. Testar com contas independentes o isolamento entre espaços e as permissões de administrador, editor e visualizador. Validar também cadastro, confirmação, recuperação e saída em Safari e outros navegadores.
6. Validar o atendimento de pedidos de acesso, correção, portabilidade e eliminação. Definir prazos e confirmar o procedimento de transferência ou encerramento de espaços.
7. Definir retenção de dados, logs e backups. Testar restauração, acesso restrito aos backups e eliminação conforme os prazos aplicáveis.
8. Documentar resposta a incidentes, responsáveis, avaliação de risco e comunicação à ANPD e aos titulares quando exigida.
9. Revisar proteção contra senhas comprometidas, autenticação forte para administradores, monitoramento e processo de revisão de mudanças.

## Referências

- Lei nº 13.709/2018, especialmente arts. 4º, 5º, 9º, 18, 33, 46 e 48 — https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- Resolução CD/ANPD nº 19/2024, transferências internacionais — https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados
- Resolução CD/ANPD nº 15/2024, comunicação de incidentes — https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024
- Resolução CD/ANPD nº 2/2022, agentes de pequeno porte — https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022
