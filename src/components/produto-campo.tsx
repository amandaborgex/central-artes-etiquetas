'use client';

import { useId, useState } from 'react';
import { buscarNoCatalogo, noCatalogo, parecidos, type ItemCatalogo } from '@/lib/produtos';
import { PECAS } from '@/lib/tipos';
import { useCentral } from './ui';

function detalhe(i: ItemCatalogo): string {
  const partes: string[] = [];
  if (i.naGaleria.length) partes.push(`na galeria: ${i.naGaleria.map((x) => PECAS[x]).join(', ')}`);
  if (i.pedidos) partes.push(`${i.pedidos} ${i.pedidos === 1 ? 'solicitação' : 'solicitações'}`);
  return partes.join(' · ');
}

/**
 * Nome do produto escolhido da lista de produtos já cadastrados (pedido da PO, 2026-12-14).
 * Um nome fora da lista só vale com "É um produto novo" marcado; nomes parecidos aparecem antes.
 */
export function CampoProduto({
  valor,
  aoMudar,
  novo,
  aoMudarNovo,
}: {
  valor: string;
  aoMudar: (v: string) => void;
  novo: boolean;
  aoMudarNovo: (v: boolean) => void;
}) {
  const { estado } = useCentral();
  const cat = estado.catalogo;
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const id = useId();
  const opcoes = buscarNoCatalogo(cat, valor).slice(0, 8);
  const escolhido = noCatalogo(cat, valor);
  const semelhantes = valor.trim() && !escolhido ? parecidos(cat, valor).slice(0, 5) : [];

  function escolher(i: ItemCatalogo) {
    aoMudar(i.nome);
    aoMudarNovo(false);
    setAberto(false);
    setAtivo(0);
  }

  return (
    <div className="campo multi">
      <label htmlFor={id}>Nome do produto (obrigatório)</label>
      <small id={`${id}-ajuda`}>Escolha na lista. Um mesmo produto reúne arte, rótulo e etiqueta: não cadastre o produto de novo para cada peça.</small>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-expanded={aberto && opcoes.length > 0}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={aberto && opcoes[ativo] ? `${id}-op-${ativo}` : undefined}
        aria-describedby={`${id}-ajuda ${id}-situacao`}
        placeholder={cat.length ? 'Buscar produto…' : 'Nenhum produto cadastrado ainda'}
        value={valor}
        onChange={(e) => {
          aoMudar(e.target.value);
          aoMudarNovo(false);
          setAberto(true);
          setAtivo(0);
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAberto(true);
            setAtivo((a) => Math.min(a + 1, opcoes.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAtivo((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && aberto && opcoes[ativo]) {
            e.preventDefault();
            escolher(opcoes[ativo]);
          } else if (e.key === 'Escape' && aberto) {
            e.stopPropagation();
            setAberto(false);
          }
        }}
      />
      {aberto && opcoes.length > 0 && !(escolhido && opcoes.length === 1) && (
        <ul className="multi-lista" id={`${id}-lista`} role="listbox" aria-label="Produtos cadastrados">
          {opcoes.map((i, n) => (
            <li
              key={i.key}
              id={`${id}-op-${n}`}
              role="option"
              aria-selected={n === ativo}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(i);
              }}
            >
              {i.nome}
              {detalhe(i) && <small className="ajuda">{detalhe(i)}</small>}
            </li>
          ))}
        </ul>
      )}

      <div id={`${id}-situacao`} aria-live="polite">
        {escolhido && (
          <small>
            Produto cadastrado
            {detalhe(escolhido) ? ` (${detalhe(escolhido)})` : ''}.
            {escolhido.naGaleria.length > 0 && ' A ficha técnica atual dele vem preenchida para o Marketing.'}
          </small>
        )}
        {valor.trim() && !escolhido && (
          <div className="alerta alerta-aviso" style={{ marginTop: 6 }}>
            <strong>“{valor.trim()}” não está na lista de produtos.</strong>
            {semelhantes.length > 0 && (
              <div style={{ marginTop: 4 }}>
                Parecidos já cadastrados:{' '}
                {semelhantes.map((i, n) => (
                  <span key={i.key}>
                    {n > 0 && ', '}
                    <button type="button" className="btn-link" onClick={() => escolher(i)}>
                      {i.nome}
                    </button>
                  </span>
                ))}
                . Se for um deles, escolha-o.
              </div>
            )}
            <label
              style={{
                display: 'flex',
                gap: '0.4rem',
                alignItems: 'center',
                marginTop: 6,
                fontWeight: 400,
              }}
            >
              <input type="checkbox" checked={novo} onChange={(e) => aoMudarNovo(e.target.checked)} /> É um produto novo: cadastrar “{valor.trim()}”
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
