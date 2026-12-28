# Meu Espaço — MVP de controle financeiro

Aplicação web responsiva para acompanhar despesas, receitas e um espaço financeiro compartilhado. O projeto abre em modo demonstrativo sem credenciais do Supabase, com euro (EUR) como moeda inicial. Depois de conectar um projeto, o login passa a ser obrigatório e os dados ficam sujeitos às políticas RLS da migração.

## Rodar localmente

Requer Node.js 20.19+ ou 22.12+.

```bash
npm install
npm run dev
```

Sem variáveis Supabase, a aplicação usa lançamentos fictícios no navegador. Não use dados reais no modo de demonstração.

## Conectar Supabase

1. Habilite autenticação por email/senha e confirmação. Em Authentication > URL Configuration, defina o Site URL como `https://monthly-financial-planner.vercel.app` e adicione `https://monthly-financial-planner.vercel.app/**` e `http://localhost:5173/**` aos Redirect URLs.
2. No SQL Editor, execute [`supabase/schema.sql`](./supabase/schema.sql).
3. Crie a conta do fundador e confirme o email. No SQL Editor do seu projeto (não no repositório), dê o papel de administrador do sistema ao UUID dessa conta. Você pode obter o UUID sem colocar o email no código usando:

   ```sql
   insert into app_private.system_admins (user_id)
   select id from auth.users
   where lower(email) = lower('<EMAIL_DO_FUNDADOR>') and email_confirmed_at is not null
   on conflict do nothing;
   ```

4. Crie `outputs/.env.local` copiando [`outputs/.env.example`](./.env.example). Preencha a URL do projeto e a chave publicável (ou a chave `anon` legada). Nunca use `service_role` ou secret key no navegador.
5. Rode `npm run dev`, entre com a conta marcada como admin e crie o primeiro espaço.
6. No painel Pessoas, um admin registra o email convidado e o papel. A pessoa aceita automaticamente ao entrar com aquele email confirmado. Configure SMTP no Supabase para entregar a mensagem; sem SMTP, compartilhe o endereço do app manualmente.

## Publicar na Vercel

Importe o repositório, defina o diretório do projeto como `outputs` (se necessário), use `npm run build` e `dist` como diretório de saída. Cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas variáveis do projeto para Preview e Production. Em Supabase Auth > URL Configuration, configure a URL de produção e os redirects locais/de preview que usar. A chave publicável é intencionalmente acessível pelo navegador; a segurança dos registros vem das políticas RLS.

## O que já está no MVP

- Painel responsivo com resumo, receitas recebidas, despesas, categorias, contas a vencer e navegação mensal.
- Gasto pontual rápido, contas recorrentes como metadado, receitas previstas/recebidas, filtros do mês, marcação local de pago/recebido e estimativa semanal ancorada no dia de recebimento.
- Preferências de valor mínimo salarial, frequência, dia e moeda.
- Sugestões descritivas sobre despesas marcadas como não essenciais, com explicação do conjunto de dados considerado.
- Login/cadastro Supabase, bootstrap administrativo configurado no SQL Editor sem email pessoal no código e migração SQL com RLS para separar espaços e restringir leitura/escrita por papel.
- Layout pensado para Safari e telas estreitas, com área segura inferior para a navegação no iPhone.

## Ainda precisa de configuração ou trabalho complementar

- O modo conectado grava novas despesas e receitas, lê dados do espaço e registra/aceita convites com papel. O catálogo visual de membros, mudança de papel e remoção ainda são demonstração/local. O envio da mensagem de convite depende de SMTP ou Edge Function.
- Recorrências aparecem como frequência cadastrada; o app não cria lançamentos futuros automaticamente.
- Lembretes são contadores internos no app, sem push Safari, email ou SMS.
- Calendário semanal usa blocos de 7 dias com âncora no dia configurado e simplifica a divisão do primeiro/último bloco. Semanas reais, quinzenas, feriados e meses com regras específicas precisam de definição.
- O painel global do fundador não consulta nem administra usuários de todos os espaços. Isso requer rotas/Edge Functions de servidor e uma chave secreta protegida.
- A demonstração começa sem receitas ou despesas fictícias e guarda lançamentos apenas neste navegador; para compartilhar e sincronizar com segurança, conecte o Supabase.

## Decisões de produto registradas

Confira [`PROPOSTA.md`](./PROPOSTA.md) para modelo, acesso, fluxo e decisões sobre calendário, recorrência, notificações e análise.



