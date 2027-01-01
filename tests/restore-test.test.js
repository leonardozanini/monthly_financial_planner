import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCounts, copyDigests, dataOnlyPolicyFilter } from '../scripts/restore-test.mjs';

const archive = rows => 'COPY public.expenses (id, amount) FROM stdin;\n' +
  rows.join('\n') + (rows.length ? '\n' : '') + '\\.' + '\n';

test('conta registros e compara conteúdo sem depender da ordem', () => {
  const first = archive(['1\t10.00', '2\t20.00']);
  const reordered = archive(['2\t20.00', '1\t10.00']);
  const changed = archive(['1\t10.00', '2\t21.00']);
  assert.equal(copyCounts(first).get('public.expenses'), 2);
  assert.deepEqual(copyDigests(first), copyDigests(reordered));
  assert.notDeepEqual(copyDigests(first), copyDigests(changed));
});

test('aceita tabela vazia e rejeita bloco incompleto', () => {
  assert.equal(copyCounts(archive([])).get('public.expenses'), 0);
  assert.throws(() => copyDigests('COPY public.expenses (id) FROM stdin;\n1\n'));
});

test('não aplica políticas de acesso do Supabase no teste local', () => {
  const list = '1; 0 0 TABLE public expenses postgres\n2; 0 0 POLICY public expenses p postgres\n3; 0 0 ROW SECURITY public expenses postgres\n4; 0 0 SCHEMA - public postgres';
  assert.equal(dataOnlyPolicyFilter(list), '1; 0 0 TABLE public expenses postgres');
});
