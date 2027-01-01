# Configuração do banco

`schema.sql` é uma base inicial. As alterações posteriores estão em
`migrations/`, em ordem cronológica. Em um projeto novo de teste, revise e
aplique a base e as migrações ainda não incorporadas nela, incluindo
`20261231181005_guard_membership_invite_replay.sql` e
`20261231184458_require_active_auth_session.sql`.

A base já contém alterações de migrações anteriores. Não execute todas as
migrações indiscriminadamente sobre a base. Em um projeto existente, confira
o histórico e o estado real do banco antes de aplicar qualquer mudança.
Valide primeiro em homologação e mantenha backup recuperável.

Os arquivos `security-audit/*.test.sql` contêm verificações transacionais para
ambiente de teste. Revise os pré-requisitos de cada teste antes de executá-lo.
A instalação e os testes SQL ainda precisam ser validados em um projeto
Supabase de homologação.
