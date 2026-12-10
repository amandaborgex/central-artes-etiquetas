import { randomUUID } from 'node:crypto';
import { ComparadorSimulado } from '@/lib/ia';
import { COMANDOS, type Ctx, type NomeComando } from '@/lib/servico';
import { getCorreio } from '@/server/correio';
import { emFila, getRepo, marcarMudanca } from '@/server/db';
import { erro, json, tratarErro } from '@/server/http';
import { usuarioAtual } from '@/server/sessao';

const ia = new ComparadorSimulado();

export async function POST(req: Request) {
  try {
    const user = await usuarioAtual();
    if (!user) return erro('Entre para continuar.', 401);
    const corpo = (await req.json().catch(() => null)) as { comando?: string; dados?: Record<string, unknown> } | null;
    const nome = corpo?.comando;
    if (!nome || !Object.hasOwn(COMANDOS, nome)) return erro('Ação desconhecida.', 400);
    const repo = await getRepo();
    const fn = COMANDOS[nome as NomeComando] as (ctx: Ctx, e: Record<string, unknown>) => Promise<unknown>;
    const r = await emFila(async () => {
      const out = await fn({ repo, user, agora: Date.now(), ia, correio: getCorreio(), novoId: randomUUID }, corpo.dados ?? {});
      marcarMudanca();
      return out;
    });
    return json({ ok: true, resultado: r ?? null });
  } catch (e) {
    return tratarErro(e);
  }
}
