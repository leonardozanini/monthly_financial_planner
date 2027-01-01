# Atendimento a solicitações de exclusão

O aplicativo registra e permite cancelar solicitações. A exclusão efetiva exige revisão de um operador autorizado. O pedido não apaga imediatamente a conta nem os lançamentos.

## Preparação

1. Faça e valide um backup protegido. Aplique a migração `20270101211031_account_deletion_requests.sql` primeiro em homologação. Execute `security-audit/account-deletion.test.sql` somente no projeto de teste. A mensagem `ACCOUNT_DELETION_PASS_ROLLBACK` indica sucesso e desfaz os dados fictícios.
2. Teste o pedido e o cancelamento com duas contas de teste. Confira que uma conta não consulta pedidos da outra e que sessões revogadas são recusadas.
3. Configure um responsável e um canal de contato para atendimento de privacidade antes de oferecer o serviço a terceiros. Defina os prazos e as regras de retenção com a pessoa responsável pela privacidade.

## Revisão pelo operador

No SQL Editor do projeto correto, usando acesso administrativo, consulte os pedidos pendentes. Não compartilhe o resultado em canais públicos.

```sql
select r.user_id, u.email, r.requested_at
from app_private.account_deletion_requests r
join auth.users u on u.id=r.user_id
where r.status='pending'
order by r.requested_at;
```

Confira a identidade do solicitante por um canal confiável e confirme que o pedido continua pendente. Revise todos os espaços de que a pessoa é membro e aqueles que fundou.

```sql
select s.id, s.name, s.created_by from public.spaces s
where s.created_by='<USER_UUID>'::uuid;
select m.space_id, m.role from public.space_members m
where m.user_id='<USER_UUID>'::uuid;
```

- Para um espaço compartilhado, preserve os lançamentos dos demais membros. Com concordância das partes, transfira a titularidade a um administrador existente e confirmado usando o modelo `scripts/transfer-space-for-deletion.sql`. Revise os UUIDs antes de executar. Sem sucessor autorizado, mantenha o pedido em análise até definir o encerramento do espaço com os envolvidos.
- Para um espaço sem outros membros, confirme separadamente o encerramento e a retenção aplicável antes de qualquer remoção. A exclusão do espaço remove seus dados em cascata e não é automática neste fluxo.
- Revise convites associados ao email, descrições com dados pessoais e eventuais arquivos no Storage. Remova ou ajuste apenas o que foi autorizado. Se a conta for administradora do sistema, resolva a continuidade administrativa antes de excluí-la.
- Depois de resolver a titularidade de todos os espaços, exclua a conta em Authentication → Users no projeto correto. A migração preserva despesas e receitas compartilhadas e remove a referência ao autor excluído. As associações e o pedido são removidos por cascata. Verifique a perda de acesso e a integridade dos espaços restantes.
- Registre o atendimento em local restrito pelo prazo definido. Backups e logs seguem a política de retenção e precisam de tratamento próprio. Informe o solicitante sobre o resultado e eventuais dados mantidos.

O modelo de transferência exige revisão humana e acesso administrativo ao banco. O aplicativo não executa transferências nem exclusões definitivas automaticamente.
