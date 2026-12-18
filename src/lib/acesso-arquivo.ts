import type { ArquivoMeta, Repo } from './repo';
import { podeVerDocs, type Arq, type Pedido, type Produto, type Usuario } from './tipos';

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

/** A arte já chegou: o Marketing anexou pelo menos uma peça na Criação das peças. */
export const arteAnexada = (p: Pedido) => p.arqHist.length > 0;

/**
 * Pré-arte (anexos da ficha) fica inativa para baixar depois que a arte chega (decisão da PO,
 * 2026-12-10), isto é, quando a solicitação de origem já tem uma peça anexada. A ficha da galeria
 * aponta a solicitação de origem; sem ela (ficha antiga), o produto já tem arte. Basta um lugar
 * dizer que a arte chegou. Continua visível na tela.
 */
export function preArteInativa(pedidos: Pedido[], produtos: Produto[], arqId: string): boolean {
  const tem = (anexos: Arq[]) => anexos.some((a) => a.id === arqId);
  if (pedidos.some((p) => arteAnexada(p) && p.fichas.some((f) => tem(f.anexos)))) return true;
  return produtos.some((prod) =>
    prod.fichas.some((f) => {
      if (!tem(f.anexos)) return false;
      const origem = f.pedido ? pedidos.find((p) => p.codigo === f.pedido) : undefined;
      return origem ? arteAnexada(origem) : true;
    }),
  );
}
export const MSG_PREARTE_INATIVA = 'Anexo de referência inativo para baixar: a arte já foi anexada.';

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
  // Dossiê, MSDS e CLV: só Regulatório e Comercial, mesmo que o arquivo também esteja em outro lugar.
  if (docs.length && !podeVerDocs(user.setor)) return { ok: false, status: 404, msg: 'Arquivo não encontrado.' };
  if (docs.length && baixar && !docs.some((d) => d.status === 'vigente')) {
    return { ok: false, status: 403, msg: 'Documento substituído: só para consulta.' };
  }
  if (user.setor === null && meta.por !== user.email) {
    const pedidos = (await repo.list<Pedido>('pedido')).filter((p) => p.criadoPor === user.email);
    const noPedido = pedidos.some((p) => arquivosDoPedido(p).some((a) => a.id === meta.id));
    const naGaleria = produtos.some((prod) => arquivosDoProduto(prod).some((a) => a.id === meta.id));
    if (!noPedido && !naGaleria) return { ok: false, status: 404, msg: 'Arquivo não encontrado.' };
  }
  if (baixar && preArteInativa(await repo.list<Pedido>('pedido'), produtos, meta.id)) {
    return { ok: false, status: 403, msg: MSG_PREARTE_INATIVA };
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
