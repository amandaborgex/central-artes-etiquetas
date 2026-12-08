import { decidirArquivo } from '@/lib/acesso-arquivo';
import type { ArquivoMeta } from '@/lib/repo';
import { getRepo, lerBytes } from '@/server/db';
import { erro, tratarErro } from '@/server/http';
import { usuarioAtual } from '@/server/sessao';

// Tipos que o navegador mostra na própria página; o resto sempre vai como download.
const EM_LINHA = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf']);

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await usuarioAtual();
    if (!user) return erro('Entre para continuar.', 401);
    const { id } = await ctx.params;
    const repo = await getRepo();
    const meta = await repo.get<ArquivoMeta>('arquivo', id);
    if (!meta) return erro('Arquivo não encontrado.', 404);
    const baixar = new URL(req.url).searchParams.get('baixar') === '1';
    const d = await decidirArquivo(repo, user, meta, baixar);
    if (!d.ok) return erro(d.msg, d.status);
    const bytes = await lerBytes(meta.id);
    if (!bytes) return erro('Arquivo não encontrado.', 404);
    const emLinha = !baixar && EM_LINHA.has(meta.tipo);
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        'content-type': emLinha ? meta.tipo : 'application/octet-stream',
        'content-disposition': `${emLinha ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(meta.nome)}`,
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    return tratarErro(e);
  }
}
