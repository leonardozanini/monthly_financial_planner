# Privacidade e LGPD

## Situação e alcance

O email associado a uma pessoa é dado pessoal. A categoria legal de dado pessoal sensível tem definição específica no art. 5º, II, da LGPD. Informações financeiras merecem proteção pelo risco que sua exposição pode causar.

O art. 4º, I, prevê a exceção para tratamento por pessoa natural com fins exclusivamente particulares e não econômicos. A aplicação dessa exceção depende do uso concreto. Compartilhar o serviço com o público exige reavaliar o enquadramento e as responsabilidades.

Referências
- https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados
- https://www.gov.br/anpd/pt-br/assuntos/assuntos-internacionais/transferencia-internacional-de-dados

## Dados e finalidade

O Supabase Auth gerencia email, senha e sessão para autenticação. O banco contém membros, convites, permissões, configurações e lançamentos financeiros para organizar o espaço compartilhado. A mensagem copiada no convite inclui nome do espaço, email e link. Evite inserir números de cartão, documentos e outros dados desnecessários nas descrições.

O Supabase hospeda autenticação e banco. A Vercel hospeda a aplicação. O projeto Supabase consultado está na região eu-west-1. Confirmar os locais de tratamento, logs, suboperadores, contratos e mecanismos de transferência internacional antes de disponibilizar o serviço a terceiros. O aplicativo revisado não contém integração de IA que envie lançamentos a um modelo.

## Controles técnicos

- Políticas de acesso por espaço e papel no banco, com RLS habilitada nas tabelas financeiras.
- Confirmação de email para aceitar convites e proteção do fundador nas alterações de membros.
- Saída da sessão atual e remoção da preferência local de espaço.
- Política de referência sem envio da URL de origem, bloqueio de detecção de tipo de conteúdo e restrição de câmera, microfone e localização nos cabeçalhos da Vercel.
- Testar isolamento entre espaços e papéis com contas reais de teste. Os controles existentes não substituem uma auditoria independente.

## Decisões antes de divulgação ampla

1. Identificar quem é o controlador e definir canal de contato público para solicitações. Confirmar se o serviço será exclusivamente familiar ou oferecido a terceiros.
2. Documentar finalidades, bases legais aplicáveis, prazo de retenção e exclusão, inclusive logs e backups. Não adotar consentimento genérico como solução automática.
3. Definir atendimento a pedidos de acesso, correção, portabilidade e eliminação quando cabível. A exclusão de conta ainda exige processo manual autorizado.
4. Revisar contratos com fornecedores e transferências internacionais. Avaliar outras leis aplicáveis conforme o local e público atendido.
5. Definir responsável e procedimento para incidentes, incluindo avaliação de comunicação à ANPD e aos titulares quando exigida.
6. Validar restauração de backups, revisar permissões e proteção de senhas comprometidas, e testar cadastro, saída e recuperação de senha.
7. Finalizar o aviso de privacidade com identificação e contato do controlador antes de oferecê-lo ao público.

Este documento é um registro técnico de adequação em andamento. A conformidade jurídica depende das decisões e práticas efetivas do responsável pelo tratamento.
