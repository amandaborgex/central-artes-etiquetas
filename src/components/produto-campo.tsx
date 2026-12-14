'use client';

import { useId, useState } from 'react';
import { buscarNoCatalogo, noCatalogo, parecidos, type ItemCatalogo } from '@/lib/produtos';
import { PECAS } from '@/lib/tipos';
import { useCentral } from './ui';

function detalhe(i: ItemCatalogo): string {
  const partes: string[] = [];
  if (i.codigo) partes.push(`código ${i.codigo}`);
  if (i.linha) partes.push(i.linha);
  if (i.naGaleria.length) partes.push(`na galeria: ${i.naGaleria.map((x) => PECAS[x]).join(', ')}`);
  if (i.pedidos) partes.push(`${i.pedidos} ${i.pedidos === 1 ? 'solicitação' : 'solicitações'}`);
  return partes.join(' · ');
}

/**
 * Produto da solicitação (pedido da PO, 2026-12-14): à esquerda, a lista dos produtos já cadastrados;
 * ao lado, o espaço para cadastrar um produto novo, com aviso dos nomes parecidos.
 * `novo` diz se `valor` veio do espaço de produto novo.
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
  const [busca, setBusca] = useState(novo ? '' : valor);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [adicionando, setAdicionando] = useState(novo);
  const id = useId();
  const opcoes = buscarNoCatalogo(cat, busca).slice(0, 30);
  const escolhido = !novo ? noCatalogo(cat, valor) : undefined;
  const nomeNovo = novo ? valor : '';
  const jaExiste = novo ? noCatalogo(cat, nomeNovo) : undefined;
  const semelhantes = nomeNovo.trim() && !jaExiste ? parecidos(cat, nomeNovo).slice(0, 5) : [];

  function escolher(i: ItemCatalogo) {
    setBusca(i.nome);
    setAdicionando(false);
    aoMudarNovo(false);
    aoMudar(i.nome);
    setAberto(false);
    setAtivo(0);
  }

  function abrirNovo() {
    setBusca('');
    setAdicionando(true);
    aoMudarNovo(true);
    aoMudar('');
  }
  function voltarParaLista() {
    setAdicionando(false);
    aoMudarNovo(false);
    aoMudar('');
  }

  if (!adicionando)
    return (
      <div className="campo" style={{ maxWidth: 760 }}>
        <label htmlFor={`${id}-busca`}>Produto (obrigatório)</label>
        <small id={`${id}-ajuda`}>Busque pelo nome, código ou linha. Um mesmo produto reúne arte, rótulo e etiqueta.</small>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div className="multi" style={{ flex: '1 1 320px' }}>
            <input
              id={`${id}-busca`}
              type="text"
              role="combobox"
              autoComplete="off"
              aria-expanded={aberto && opcoes.length > 0 && !escolhido}
              aria-controls={`${id}-lista`}
              aria-autocomplete="list"
              aria-activedescendant={aberto && !escolhido && opcoes[ativo] ? `${id}-op-${ativo}` : undefined}
              aria-describedby={`${id}-ajuda ${id}-escolhido`}
              placeholder={cat.length ? 'Buscar produto…' : 'Nenhum produto cadastrado ainda'}
              value={busca}
              onChange={(e) => {
                const t = e.target.value;
                setBusca(t);
                setAberto(true);
                setAtivo(0);
                const exato = noCatalogo(cat, t);
                aoMudarNovo(false);
                aoMudar(exato ? exato.nome : '');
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
                } else if (e.key === 'Enter' && aberto && !escolhido && opcoes[ativo]) {
                  e.preventDefault();
                  escolher(opcoes[ativo]);
                } else if (e.key === 'Escape' && aberto) {
                  e.stopPropagation();
                  setAberto(false);
                }
              }}
            />
            {aberto && opcoes.length > 0 && !escolhido && (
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
          </div>
          <button type="button" className="btn" onClick={abrirNovo}>
            + Adicionar novo produto
          </button>
        </div>
        <div id={`${id}-escolhido`} aria-live="polite">
          {escolhido && (
            <small>
              Escolhido{detalhe(escolhido) ? ` (${detalhe(escolhido)})` : ''}.
              {escolhido.naGaleria.length > 0 && ' A ficha técnica atual dele vem preenchida para o Marketing.'}
            </small>
          )}
          {!novo && busca.trim() && !escolhido && <small>Escolha um produto da lista. Se ele não existe, use “Adicionar novo produto”.</small>}
        </div>
      </div>
    );

  return (
    <div className="campo" style={{ maxWidth: 760 }}>
      <label htmlFor={`${id}-novo`}>Nome do produto novo (obrigatório)</label>
      <small id={`${id}-novo-ajuda`}>Só se ele não estiver na lista. Use o nome completo, com o volume.</small>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <input
          style={{ flex: '1 1 320px', width: 'auto' }}
          autoFocus
          id={`${id}-novo`}
          type="text"
          autoComplete="off"
          aria-describedby={`${id}-novo-ajuda ${id}-novo-situacao`}
          placeholder="Ex.: GENOMA - SHAMPOO PRO-GENO 1L"
          value={nomeNovo}
          onChange={(e) => {
            aoMudarNovo(true);
            aoMudar(e.target.value);
          }}
        />
        <button type="button" className="btn" onClick={voltarParaLista}>
          Escolher da lista
        </button>
      </div>
      <div id={`${id}-novo-situacao`} aria-live="polite">
        {jaExiste && (
          <div className="alerta alerta-aviso" style={{ marginTop: 6 }}>
            Este produto já está cadastrado.{' '}
            <button type="button" className="btn-link" onClick={() => escolher(jaExiste)}>
              Usar “{jaExiste.nome}” da lista
            </button>
          </div>
        )}
        {semelhantes.length > 0 && (
          <div className="alerta alerta-aviso" style={{ marginTop: 6 }}>
            <strong>Confira se não é um destes, já cadastrados:</strong>
            <ul style={{ margin: '0.3rem 0', padding: 0, listStyle: 'none', display: 'grid', gap: '0.25rem' }}>
              {semelhantes.map((i) => (
                <li key={i.key}>
                  <button type="button" className="btn-link" style={{ textAlign: 'left', display: 'block' }} onClick={() => escolher(i)}>
                    {i.nome}
                  </button>
                </li>
              ))}
            </ul>
            Se for um deles, clique nele. Se não, siga com o produto novo.
          </div>
        )}
        {nomeNovo.trim() && !jaExiste && semelhantes.length === 0 && <small>Produto novo: entra na lista quando a solicitação for aberta.</small>}
      </div>
    </div>
  );
}
