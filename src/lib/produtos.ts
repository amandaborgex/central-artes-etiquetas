// Catálogo de produtos (pedido da PO, 2026-12-14): a solicitação escolhe o produto de uma lista,
// para o mesmo produto não ser cadastrado várias vezes. Um produto só reúne todas as peças
// (arte, rótulo e etiqueta): a peça é escolhida na solicitação, não no nome do produto.
import { chaveProduto, PECAS_LISTA, type Peca, type Pedido, type Produto } from './tipos';

export type ItemCatalogo = {
  key: string;
  nome: string;
  codigo: string | null;
  linha: string | null;
  /** Peças que o produto já tem na galeria (versões ativas). */
  naGaleria: Peca[];
  /** Solicitações do produto (abertas ou não). */
  pedidos: number;
};

export function montarCatalogo(produtos: Produto[], pedidos: Pick<Pedido, 'produto' | 'produtoKey'>[]): ItemCatalogo[] {
  const m = new Map<string, ItemCatalogo>();
  for (const p of produtos) {
    const pecas = new Set(p.versoes.filter((v) => v.status === 'ativa').map((v) => v.tipo));
    m.set(p.key, {
      key: p.key,
      nome: p.nome,
      codigo: p.codigo ?? null,
      linha: p.linha ?? null,
      naGaleria: PECAS_LISTA.filter((x) => pecas.has(x)),
      pedidos: 0,
    });
  }
  for (const p of pedidos) {
    const item = m.get(p.produtoKey) ?? {
      key: p.produtoKey,
      nome: p.produto,
      codigo: null,
      linha: null,
      naGaleria: [],
      pedidos: 0,
    };
    item.pedidos++;
    m.set(p.produtoKey, item);
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Palavras que contam para comparar nomes (sem números de volume e sem palavras curtas). */
function palavras(nome: string): string[] {
  return norm(nome)
    .replace(/\d+([.,]\d+)?\s*(ml|l|g|kg|un)?\b/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
}

/** Busca da lista: todas as palavras digitadas aparecem no nome, em qualquer ordem. */
export function buscarNoCatalogo(cat: ItemCatalogo[], busca: string): ItemCatalogo[] {
  const termos = norm(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return cat;
  return cat.filter((i) => termos.every((t) => norm(`${i.nome} ${i.codigo ?? ''} ${i.linha ?? ''}`).includes(t)));
}

export function noCatalogo(cat: ItemCatalogo[], nome: string): ItemCatalogo | undefined {
  const k = chaveProduto(nome);
  return k ? cat.find((i) => i.key === k) : undefined;
}

/**
 * Produtos com nome parecido com um nome novo: metade ou mais das palavras em comum,
 * ou um nome contido no outro. Serve para avisar antes de cadastrar um produto que já existe.
 */
export function parecidos(cat: ItemCatalogo[], nome: string): ItemCatalogo[] {
  const k = chaveProduto(nome);
  const a = palavras(nome);
  if (!k) return [];
  const notas: { i: ItemCatalogo; nota: number }[] = [];
  for (const i of cat) {
    if (i.key === k) continue;
    const b = palavras(i.nome);
    const comuns = a.filter((w) => b.includes(w)).length;
    // Nota: quanto das palavras dos dois nomes coincide (o mais parecido vem primeiro).
    const nota = a.length && b.length ? comuns / Math.max(a.length, b.length) : 0;
    const contido = k.length >= 4 && (i.key.includes(k) || k.includes(i.key));
    if (contido || (a.length && b.length && comuns / Math.min(a.length, b.length) >= 0.5)) notas.push({ i, nota: contido ? 1 + nota : nota });
  }
  return notas.sort((x, y) => y.nota - x.nota || x.i.nome.localeCompare(y.i.nome, 'pt-BR')).map((x) => x.i);
}
