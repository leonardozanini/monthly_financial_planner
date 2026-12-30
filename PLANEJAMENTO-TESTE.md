# Planejamento mensal em teste

O painel alterna entre planejamento mensal e fluxo de caixa. Cada receita tem um único registro, uma data prevista, uma data efetiva opcional e um destino selecionado manualmente.

- No planejamento, a receita aparece no mês de destino e as despesas pelo vencimento no mês calendário.
- No fluxo de caixa, receitas confirmadas aparecem pela data efetiva e despesas pagas pela data do pagamento.
- Registros antigos sem data efetiva usam a previsão ou o vencimento como referência provisória. Receitas sem destino usam o mês de recebimento ou previsão até serem organizadas.
- Uma receita destinada à reserva fica fora do saldo planejado. O fluxo de caixa continua registrando sua entrada.
- O saldo planejado usa receitas confirmadas destinadas ao mês menos despesas previstas no mês.

Esta versão é uma prévia. Ela lê os dados autorizados do espaço e guarda alterações de teste apenas na sessão desta aba. O botão Restaurar cópia descarta as alterações da aba e recarrega os dados do espaço. As alterações da prévia não são gravadas no banco financeiro.

A migração adiciona colunas opcionais e preserva os lançamentos existentes. A ativação definitiva requer retirar o isolamento da prévia e publicar a versão aprovada.
