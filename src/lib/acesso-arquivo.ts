import type { ArquivoMeta, Repo } from './repo';
import type { Arq, Pedido, Produto, Usuario } from './tipos';

export function arquivosDoPedido(p: Pedido): Arq[] {
  return [
    ...p.anexos,
    ...p.fichas.flatMap((f) => [...f.anexos, ...(f.img ? [f.img] : [])]),
    ...p.arqHist.map((h) => h.arquivo),
  ];
}
export function arquivosDoProduto(prod: Produto): Arq[] {
  return [...prod.versoes.map((v) => v.arquivo), ...prod.fichas.flatMap((f) => [...f.anexos, ...(f.img ? [f.img] : [])])];
}

export function documentosDoProduto(prod: Produto): Arq[] {
  return (prod.documentos ?? []).map((d) => d.arquivo);
}

export type DecisaoArquivo = { ok: true } | { ok: false; status: number; msg: string };

/**
 * Quem vê o arquivo: os setores veem tudo; quem não tem setor vê o que enviou, o que está nas
 * próprias solicitações e o que está na galeria.
 * Download: bloqueado quando o arquivo só existe na galeria como versão inativa ou substituída.
 */
export async function decidirArquivo(repo: Repo, user: Usuario, meta: ArquivoMeta, baixar: boolean): Promise<DecisaoArquivo> {
  const produtos = await repo.list<Produto>('produto');
  const docs = produtos.flatMap((prod) => prod.documentos ?? []).filter((d) => d.arquivo.id === meta.id);
  // Dossiê, MSDS e CLV: só quem tem setor, mesmo que o arquivo também esteja em outro lugar.
  if (docs.length && user.setor === null) return { ok: false, status: 404, msg: 'Arquivo não encontrado.' };
  if (docs.length && baixar && !docs.some((d) => d.status === 'vigente')) {
    return { ok: false, status: 403, msg: 'Documento substituído: só para consulta.' };
  }
  if (user.setor === null && meta.por !== user.email) {
    const pedidos = (await repo.list<Pedido>('pedido')).filter((p) => p.criadoPor === user.email);
    const noPedido = pedidos.some((p) => arquivosDoPedido(p).some((a) => a.id === meta.id));
    const naGaleria = produtos.some((prod) => arquivosDoProduto(prod).some((a) => a.id === meta.id));
    if (!noPedido && !naGaleria) return { ok: false, status: 404, msg: 'Arquivo não encontrado.' };
  }
  if (baixar) {
    const versoes = produtos.flatMap((prod) => prod.versoes).filter((v) => v.arquivo.id === meta.id);
    if (versoes.length && !versoes.some((v) => v.status === 'ativa')) {
      const inativa = versoes.some((v) => v.status === 'inativa');
      return {
        ok: false,
        status: 403,
        msg: inativa ? 'Inativa para baixar: esta versão está em revisão pelo Regulatório.' : 'Versão substituída: só para consulta.',
      };
    }
  }
  return { ok: true };
}
