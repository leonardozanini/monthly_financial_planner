# Proposta do MVP — Meu Espaço

## Arquitetura e tecnologias

- Aplicação web estática responsiva com Vite, TypeScript e CSS, publicada na Vercel.
- Supabase Auth para cadastro e login por email/senha; Postgres para persistência e RLS para isolamento por espaço.
- `@supabase/supabase-js` no navegador com URL e chave publicável via variáveis `VITE_`. Nenhuma chave `service_role` no cliente.
- Valores financeiros como `bigint` em centavos e formatação com `Intl.NumberFormat`.

## Modelo de dados

- `spaces`: espaço, moeda e localidade.
- `space_members`: vínculo pessoa/espaço e papel `admin`, `editor` ou `viewer`.
- `space_settings`: dia de recebimento, frequência salarial e previsão mínima.
- `expenses`: descrição, valor em centavos, categoria, vencimento, status, essencialidade, recorrência e lembrete.
- `income`: fonte, valor previsto/recebido, datas, status e recorrência.

Todos os registros financeiros pertencem a um espaço. As políticas RLS usam o vínculo ativo em `space_members`; visualizadores têm leitura e editores/admins podem alterar. Somente admins gerenciam membros e configurações.

## Fluxos principais

1. Entrar/cadastrar; criar um espaço ou selecionar um existente.
2. Configurar moeda/localidade, previsão salarial, frequência e dia de recebimento.
3. Registrar conta ou gasto rápido, e cadastrar receita prevista/recebida.
4. Consultar painel e contas por mês, com recortes semanais calculados a partir do calendário e dia configurados.
5. Configurar lembretes por conta, revisar sugestões baseadas em histórico e gerenciar membros/papéis.

## Acesso e compartilhamento

Email autenticado é validado pelo Supabase; RLS restringe cada consulta ao espaço do usuário. O fundador recebe autorização por UUID inserido na tabela privada `app_private.system_admins` no SQL Editor, sem email pessoal versionado. A criação do primeiro espaço exige essa autorização e email autenticado verificado. Convites usam inserção de membros pelo admin e são aceitos por email verificado. Não existe chave administrativa no navegador.

## Etapas

1. Estrutura de aplicação e tema responsivo.
2. Autenticação e configuração Supabase.
3. Migração SQL, tabelas, índices, constraints e políticas RLS.
4. Painel, lançamentos, receitas, visão semanal, análise e membros.
5. Configuração Vercel/Supabase e validação manual após inserir as chaves do projeto.

## Decisões pendentes / premissas do MVP

- **Semanal:** semanas financeiras são blocos de 7 dias iniciados no dia de recebimento configurado; blocos no mês começam na data de referência ou no início do mês se o recebimento cair antes. Isso precisa ser confirmado para calendários quinzenais/semanais reais.
- **Recorrência:** mensal/anual/semanal simples, sem regra avançada de dias úteis, feriados ou parcelamento automático.
- **Lembretes:** alertas internos visíveis no app. Push do Safari e email/SMS dependem de permissões e serviço externo.
- **Análises:** heurísticas descritivas com base em categorias não essenciais e comparação com meses anteriores; não são aconselhamento profissional.
- **Administração:** painel limitado ao espaço e aos membros acessíveis pelo usuário; administração global de usuários depende de Edge Function e chave secreta mantida no servidor.
- **Convites:** inserção de membro preparada no schema; disparo/aceite de convite por email fica dependente de SMTP ou Edge Function.

