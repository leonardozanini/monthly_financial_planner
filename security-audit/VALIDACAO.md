# Validação de acesso

## Resultado local

Em PostgreSQL 17 isolado, com substitutos mínimos de Auth e dados sintéticos,
a base corrigida e as duas migrações de segurança foram instaladas em banco vazio.

- Isolamento entre espaços e papéis: 122 verificações aprovadas.
- Convite consumido e acesso removido: teste aprovado.
- Sessões válidas, ausentes e revogadas: 12 verificações aprovadas.
- Revogação de sessão: 10 verificações aprovadas.

Os testes que terminam com uma exceção PASS_ROLLBACK usam a exceção para
reverter os dados sintéticos. Essa mensagem indica sucesso quando contém o
marcador esperado.

## Instalação limpa

A base original repetia dois triggers e duas políticas. A correção remove a
definição anterior de cada objeto antes de recriá-lo. A instalação e os testes
foram repetidos em banco vazio após a correção.

## Inspeção de produção

A consulta somente de metadados encontrou RLS habilitado nas nove tabelas
públicas, nove políticas restritivas de sessão e os dois triggers de convite.
O advisor apontou proteção contra senhas vazadas desabilitada. A opção depende
do plano do Supabase.

## Limites

O ambiente local simula auth.uid() e auth.jwt(). Ele não valida tokens reais,
login, logout, entrega de email ou chamadas HTTP à Data API. Essas verificações
exigem Supabase de homologação e contas sintéticas. Nenhum dado ou esquema de
produção foi alterado.

## Reproduzir

Em uma instância PostgreSQL descartável e isolada, execute como postgres
`fixtures/auth-mock.sql`, `../supabase/schema.sql` e as migrações
`20261231181005_guard_membership_invite_replay.sql` e
`20261231184458_require_active_auth_session.sql`, nessa ordem. Execute os
quatro arquivos `*.test.sql` desta pasta com parada em erro. O mock não deve
ser aplicado a projetos Supabase hospedados.
