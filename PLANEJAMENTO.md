# Planejamento mensal e fluxo de caixa

O dashboard permite alternar entre planejamento mensal e fluxo de caixa.
Cada receita é registrada uma única vez, com data prevista, data efetiva e destino.
No planejamento, o mês de destino determina a exibição. No fluxo de caixa,
o recebimento confirmado usa a data efetiva e a despesa paga usa a data de pagamento.

Registros antigos sem data efetiva usam a previsão ou o vencimento provisoriamente.
Receitas sem destino usam o mês de recebimento ou previsão até serem organizadas.
Valores destinados à reserva ficam fora do saldo planejado.
Investimentos são saídas financeiras e aparecem separadamente no dashboard.
Para identificar o tipo e o destino, informe-os na descrição do lançamento.
Investimentos ficam fora da análise de gastos de consumo.

A migração `20261230114832_income_planning_and_cash_dates.sql` adiciona as colunas
necessárias ao banco. As políticas de acesso existentes continuam aplicadas.

## Receitas recorrentes

Uma fonte pode ser pontual, semanal, a cada quatro semanas, mensal ou anual.
As previsões são projetadas a partir da primeira data. Os pagamentos individuais
podem ter valores e datas próprios, com confirmação manual. A configuração da
série permite alterar o valor padrão e informar uma última data.

O destino mensal acompanha a diferença de meses definida na primeira previsão.
A migração `20261230184923_income_recurrence.sql` adiciona as configurações e a
tabela de ajustes individuais protegida pelas permissões do espaço.
