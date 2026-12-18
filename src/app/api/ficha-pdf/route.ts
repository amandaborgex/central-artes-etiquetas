import { arteAnexada, preArteInativa } from '@/lib/acesso-arquivo';
import { valorTexto } from '@/lib/ficha';
import { situacaoPreArte } from '@/lib/prearte';
import { podeVerPedido } from '@/lib/servico';
import { PECAS, type Pedido, type Produto } from '@/lib/tipos';
import { getRepo } from '@/server/db';
import { erro, tratarErro } from '@/server/http';
import { gerarPdfFicha } from '@/server/pdf-ficha';
import { usuarioAtual } from '@/server/sessao';

export async function GET(req: Request) {
  try {
    const user = await usuarioAtual();
    if (!user) return erro('Entre para continuar.', 401);
    const q = new URL(req.url).searchParams;
    const repo = await getRepo();
    let bytes: Uint8Array;
    let nome: string;
    if (q.get('pedido')) {
      const p = await repo.get<Pedido>('pedido', q.get('pedido') as string);
      if (!p || !podeVerPedido(user, p)) return erro('Solicitação não encontrada.', 404);
      const v = Number(q.get('v'));
      const ficha = p.fichas.find((f) => f.v === v) ?? p.fichas.at(-1) ?? null;
      const todosPedidos = await repo.list<Pedido>('pedido');
      const produtos = await repo.list<Produto>('produto');
      bytes = await gerarPdfFicha({
        produto: p.produto,
        codigo: p.codigo,
        ficha,
        agora: Date.now(),
        // A pré-arte (partes dos setores) segue a mesma regra dos anexos: sai do PDF quando a arte chega.
        preArte: arteAnexada(p)
          ? []
          : situacaoPreArte(p)
              .filter((s) => s.atual)
              .map((s) => ({
                titulo: s.secao.titulo,
                quem: `${s.atual!.nome}, versão ${s.atual!.v}${s.completa ? '' : ' (incompleta)'}`,
                linhas: s.secao.campos.map((c) => [c.rotulo, valorTexto(c, s.atual!.campos[c.k])] as [string, string]),
              })),
        anexos: [
          // Pré-arte entra só enquanto a arte não chegou (depois fica inativa para baixar).
          ...(ficha?.anexos ?? []).filter((a) => !preArteInativa(todosPedidos, produtos, a.id)).map((a) => ({ rotulo: 'Anexo de referência', arq: a })),
          ...p.pecas.flatMap((x) => {
            const a = p.arquivos[x];
            return a ? [{ rotulo: PECAS[x], arq: a }] : [];
          }),
          ...p.anexos.map((a) => ({ rotulo: 'Anexo da solicitação', arq: a })),
        ],
      });
      nome = `ficha-${p.codigo}.pdf`;
    } else {
      const prod = await repo.get<Produto>('produto', q.get('produto') ?? '');
      if (!prod) return erro('Produto não encontrado.', 404);
      const ficha = prod.fichas.at(-1) ?? null;
      bytes = await gerarPdfFicha({
        produto: prod.nome,
        codigo: null,
        ficha,
        agora: Date.now(),
        anexos: [
          // Na galeria o produto já tem arte: a pré-arte não entra no PDF.
          ...prod.versoes
            .filter((v) => v.status === 'ativa')
            .map((v) => ({ rotulo: `${PECAS[v.tipo]} v${v.n}${v.paises.length ? ` (${v.paises.join(', ')})` : ''}`, arq: v.arquivo })),
        ],
      });
      nome = `ficha-${prod.key}.pdf`;
    }
    return new Response(bytes as unknown as BodyInit, {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${nome}"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    return tratarErro(e);
  }
}
