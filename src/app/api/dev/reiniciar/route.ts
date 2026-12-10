import type { Colecao } from '@/lib/repo';
import { emFila, getRepo, marcarMudanca } from '@/server/db';
import { erro, json } from '@/server/http';
import { semear } from '@/server/seed';
import { loginSimuladoLigado, usuarioAtual } from '@/server/sessao';

/** Modo de teste: apaga os dados e volta ao cadastro de teste. Só o PMO. */
export async function POST() {
  if (!loginSimuladoLigado()) return erro('Indisponível.', 404);
  const user = await usuarioAtual();
  if (user?.setor !== 'pmo') return erro('Só o PMO reinicia o modo de teste.', 403);
  const repo = await getRepo();
  await emFila(async () => {
    for (const col of ['pedido', 'produto', 'aviso', 'pessoa', 'arquivo', 'email'] as Colecao[]) {
      for (const x of await repo.list<{ id?: string; key?: string; email?: string }>(col)) {
        const id = x.id ?? x.key ?? x.email;
        if (id) await repo.del(col, id);
      }
    }
    await repo.del('config', 'prazos');
    await semear(repo);
    marcarMudanca();
  });
  return json({ ok: true });
}
