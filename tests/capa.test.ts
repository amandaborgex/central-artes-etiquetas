import { describe, expect, it } from 'vitest';
import { capaDoProduto } from '@/lib/capa';
import type { Peca, Produto, Versao } from '@/lib/tipos';

const v = (tipo: Peca, n: number, em: number, status: Versao['status'] = 'ativa') =>
  ({ tipo, n, em, status, arquivo: { id: `${tipo}-${n}`, nome: `${tipo}-${n}.png`, tipo: 'image/png', tamanho: 1 }, paises: [] }) as unknown as Versao;
const prod = (versoes: Versao[]) => ({ key: 'x', nome: 'X', versoes, fichas: [], comentarios: [] }) as Produto;

describe('foto do produto na galeria', () => {
  it('é sempre a arte na versão final mais recente', () => {
    // Arte v2 é a mais nova, mesmo com rótulo mais recente que a arte v1.
    expect(capaDoProduto(prod([v('arte', 1, 1, 'substituida'), v('rotulo', 1, 2), v('arte', 2, 3)]))?.arquivo.id).toBe('arte-2');
    // Arte em revisão (inativa) continua sendo a versão final que existe.
    expect(capaDoProduto(prod([v('arte', 1, 1, 'substituida'), v('arte', 2, 3, 'inativa'), v('etiqueta', 4, 9)]))?.arquivo.id).toBe('arte-2');
    // Sem peça "Arte": a peça final mais recente de qualquer tipo.
    expect(capaDoProduto(prod([v('rotulo', 1, 1), v('etiqueta', 2, 5)]))?.arquivo.id).toBe('etiqueta-2');
    // Com filtro de peça: a versão mais recente daquela peça.
    expect(capaDoProduto(prod([v('arte', 1, 1), v('rotulo', 1, 2, 'substituida'), v('rotulo', 2, 4)]), 'rotulo')?.arquivo.id).toBe('rotulo-2');
    expect(capaDoProduto(prod([]))).toBeUndefined();
  });
});
