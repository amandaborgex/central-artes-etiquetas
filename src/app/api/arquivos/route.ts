import { createHash, randomUUID } from 'node:crypto';
import type { ArquivoMeta } from '@/lib/repo';
import { emFila, getRepo, gravarBytes } from '@/server/db';
import { erro, json, tratarErro } from '@/server/http';
import { usuarioAtual } from '@/server/sessao';

const LIMITE = 60 * 1024 * 1024;

export async function POST(req: Request) {
  try {
    const user = await usuarioAtual();
    if (!user) return erro('Entre para continuar.', 401);
    const form = await req.formData();
    const f = form.get('arquivo');
    if (!(f instanceof File)) return erro('Escolha um arquivo.', 400);
    if (f.size > LIMITE) return erro('Arquivo acima de 60 MB.', 413);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const meta: ArquivoMeta = {
      id: randomUUID(),
      nome: (f.name || 'arquivo').slice(0, 200),
      tipo: f.type || 'application/octet-stream',
      tamanho: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      por: user.email,
      em: Date.now(),
    };
    await gravarBytes(meta.id, bytes);
    const repo = await getRepo();
    await emFila(() => repo.put('arquivo', meta.id, meta));
    return json({ id: meta.id, nome: meta.nome, tipo: meta.tipo, tamanho: meta.tamanho });
  } catch (e) {
    return tratarErro(e);
  }
}
