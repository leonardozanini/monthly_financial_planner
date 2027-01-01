# Meu Espaço

The English interface uses **My Finance Space** with the tagline
**Shared Finance Planner**. The Portuguese identity is **Meu Espaço** with
**Finanças compartilhadas**. The language selector is available on
the sign-in screen and in the app header. The choice is stored in the browser
and does not change the currency, financial records or shared space names.

The same green and gold mark is used for the site, favicon and installed web
app. Safari uses the Apple touch icon when adding the site to the Home Screen.
The web app manifests and icons live in `public/`. Existing Home Screen icons
may require removing and adding the web app again to refresh.

The English name has not undergone trademark clearance. Check availability
before commercial distribution.

Aplicativo responsivo de organização financeira pessoal e compartilhada. Permite acompanhar receitas, despesas e investimentos, alternando entre planejamento mensal e fluxo de caixa.

## Recursos

- Dashboard com distribuição de despesas por período e categoria.
- Despesas pontuais e recorrentes, com ocorrências e situações individuais.
- Receitas previstas e recebidas, com recorrência e mês de destino.
- Ciclos financeiros semanais e visualização por mês calendário.
- Espaços compartilhados com administradores, editores e visualizadores.
- Autenticação Supabase, convites por link e controles de acesso no banco.
- Exportação de dados básicos da conta e ferramentas locais de backup.

## Executar localmente

Use Node.js 22.13 ou superior e pnpm 11.25.0.

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm run dev
```

Sem as variáveis do Supabase, o aplicativo funciona em modo demonstrativo no
navegador. Não use dados financeiros reais nesse modo.

## Supabase

1. Crie um projeto de teste e configure autenticação por email e senha com
   confirmação de email. Configure Site URL e Redirect URLs para os endereços
   utilizados.
2. Consulte [Configuração do banco](supabase/README.md) para aplicar a base e
   as migrações necessárias. Valide primeiro em homologação.
3. Copie `.env.example` para `.env.local` e preencha
   `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com a URL e a chave
   publicável ou anon. Nunca coloque chaves secretas ou service_role no frontend.
4. Para conceder acesso administrativo do sistema, confirme a conta do fundador
   e execute no SQL Editor do seu projeto, substituindo o email localmente

   ```sql
   insert into app_private.system_admins (user_id)
   select id from auth.users
   where lower(email) = lower('<EMAIL_DO_FUNDADOR>') and email_confirmed_at is not null
   on conflict do nothing;
   ```

5. Entre com a conta autorizada e crie um espaço. Em Pessoas, registre o convite
   e copie a mensagem para compartilhar com o convidado. O envio é manual.

## Build e Vercel

```bash
pnpm test
pnpm run build
pnpm run preview
```

Importe o repositório na Vercel e configure Node.js 24, instalação
`pnpm install --frozen-lockfile`, build `pnpm run build` e saída `dist`.
Cadastre as duas variáveis públicas do Supabase nos ambientes desejados.
Configure os redirects correspondentes no Supabase Auth.

## Segurança e operação

O isolamento dos espaços depende das políticas RLS e das migrações aplicadas.
O atendimento de solicitações de exclusão está em [ACCOUNT-DELETION.md](ACCOUNT-DELETION.md).
Os testes JavaScript não substituem a validação de RLS em um projeto de
homologação. Consulte [Privacidade](PRIVACIDADE-LGPD.md) e
[Backup e recuperação](scripts/BACKUP.md). Backups contêm dados privados e
devem ficar fora do Git.

Lembretes são internos ao aplicativo. Notificações push e envio automático de
convites dependem de serviços adicionais. A exclusão de dados e outras
solicitações de privacidade podem exigir atendimento manual.

## Decisões de produto

Veja [Proposta](PROPOSTA.md), [Planejamento](PLANEJAMENTO.md) e
[Plano de privacidade](PLANO-PRIVACIDADE-PRODUTO.md) para decisões e pendências.
