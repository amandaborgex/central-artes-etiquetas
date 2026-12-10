'use client';

import { useMemo, useState } from 'react';
import { dataCampoParaMs, fmtDataCampo } from '@/lib/tempo';
import { ETAPAS, ETAPAS_COM_PRAZO, PECAS, PRIORIDADES, PRIORIDADES_ORDEM, type Pedido, type Prioridade } from '@/lib/tipos';
import { preArteEditavel, preArtePendenteDoSetor, SECOES_PREARTE, situacaoPreArte } from '@/lib/prearte';
import { atrasado, ChipPrioridade, Prazo, semResposta, Trilha, useCentral } from './ui';

type Modo = 'geral' | 'fila' | 'minhas';

/** Exportação: ordena pela data de embarque; o resto, pelo prazo da etapa. */
function ordenar(a: Pedido, b: Pedido): number {
  const ea = a.exportacao && a.embarque ? dataCampoParaMs(a.embarque)! : Infinity;
  const eb = b.exportacao && b.embarque ? dataCampoParaMs(b.embarque)! : Infinity;
  if (ea !== eb) return ea - eb;
  return (a.prazoAte ?? Infinity) - (b.prazoAte ?? Infinity);
}

export function CartaoPedido({ p }: { p: Pedido }) {
  const { agora, abrirPedido, estado } = useCentral();
  const minhaPendente = preArtePendenteDoSetor(p, estado.user.setor);
  const paCompletas = preArteEditavel(p) ? situacaoPreArte(p).filter((s) => s.completa).length : null;
  const atr = atrasado(p, agora);
  const sem = semResposta(p, agora);
  const comentarios = p.comentarios.length;
  return (
    <button className={`pedido-cartao p-${p.prioridade}${atr ? ' atrasado' : ''}`} onClick={() => abrirPedido(p.id)}>
      <div className="titulo">{p.produto}</div>
      <div className="meta">
        {p.codigo} · {p.pecas.map((x) => PECAS[x]).join(', ')}
        {p.pais ? ` · ${p.pais}` : ''}
      </div>
      <div className="chips">
        <ChipPrioridade prio={p.prioridade} />
        {minhaPendente && <span className="chip chip-alerta">Pré-arte: falta a sua parte</span>}
        {paCompletas !== null && <span className="chip">Pré-arte {paCompletas}/{SECOES_PREARTE.length}</span>}
        {p.exportacao && <span className="chip">Exportação{p.embarque ? ` · embarque ${fmtDataCampo(p.embarque)}` : ''}</span>}
        {p.revisaoReg && <span className="chip chip-reg">Revisão do Regulatório</span>}
        {sem && <span className="chip chip-alerta">Sem resposta</span>}
        {p.assumidoPorNome && <span className="chip">Com {p.assumidoPorNome}</span>}
        {comentarios > 0 && <span className="chip">{comentarios} comentário{comentarios > 1 ? 's' : ''}</span>}
        {p.ajustes > 0 && <span className="chip">{p.ajustes} ajuste{p.ajustes > 1 ? 's' : ''}</span>}
        {p.devolucoes.length > 0 && <span className="chip">{p.devolucoes.length} devolução{p.devolucoes.length > 1 ? 'ões' : ''}</span>}
        {p.ncs.length > 0 && <span className="chip chip-alta">{p.ncs.length} NC</span>}
      </div>
      <Prazo p={p} agora={agora} />
    </button>
  );
}

export function Painel() {
  const { estado, agora, acao, abrirPedido, avisar } = useCentral();
  const u = estado.user;
  const modoInicial: Modo = !u.setor ? 'minhas' : u.setor === 'pmo' || u.setor === 'pcp' ? 'geral' : 'fila';
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [farol, setFarol] = useState<Prioridade | 'atrasados' | null>(null);
  const [busca, setBusca] = useState('');
  const [soAtrasados, setSoAtrasados] = useState(false);

  const andamento = estado.pedidos.filter((p) => p.etapa !== 'concluido');
  const atrasados = andamento.filter((p) => atrasado(p, agora));
  const naGaleria = estado.produtos.filter((p) => p.versoes.length > 0).length;

  const base = useMemo(() => {
    let l = modo === 'minhas' ? estado.pedidos.filter((p) => p.criadoPor === u.email) : andamento;
    // Fila do setor: as etapas do setor e as pré-artes em que a parte dele ainda falta.
    if (modo === 'fila') l = l.filter((p) => ETAPAS[p.etapa].setor === u.setor || preArtePendenteDoSetor(p, u.setor));
    return l;
  }, [modo, estado.pedidos, andamento, u]);

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filtrados = base
    .filter((p) => {
      if (farol === 'atrasados' || soAtrasados) if (!atrasado(p, agora)) return false;
      if (farol && farol !== 'atrasados' && p.prioridade !== farol) return false;
      if (busca) {
        const q = norm(busca);
        if (![p.produto, p.codigo, p.pais].some((x) => norm(x).includes(q))) return false;
      }
      return true;
    })
    .sort(ordenar);

  return (
    <>
      <Avisos />
      <div className="contadores">
        <div className="contador">
          <b>{andamento.length}</b> em andamento
        </div>
        <div className="contador atraso">
          <b>{atrasados.length}</b> atrasados
        </div>
        <div className="contador">
          <b>{naGaleria}</b> produtos na galeria
        </div>
      </div>

      <div className="farois" role="group" aria-label="Filtrar por prioridade">
        {PRIORIDADES_ORDEM.map((pr) => {
          const l = base.filter((p) => p.prioridade === pr);
          const a = l.filter((p) => atrasado(p, agora)).length;
          return (
            <button key={pr} className="farol" aria-pressed={farol === pr} onClick={() => setFarol(farol === pr ? null : pr)}>
              <span className={`luz luz-${pr}`} aria-hidden="true" />
              <span>
                <strong>{PRIORIDADES[pr]}</strong>: {l.length} · {a} atrasado{a === 1 ? '' : 's'}
              </span>
            </button>
          );
        })}
        <button className="farol" aria-pressed={farol === 'atrasados'} onClick={() => setFarol(farol === 'atrasados' ? null : 'atrasados')}>
          <span className="luz luz-atraso" aria-hidden="true" />
          <strong>Atrasados: {base.filter((p) => atrasado(p, agora)).length}</strong>
        </button>
      </div>

      <div className="busca">
        <label className="sr-only" htmlFor="busca">
          Buscar por produto, código ou país
        </label>
        <input id="busca" type="search" placeholder="Buscar por produto, código ou país" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <label style={{ fontWeight: 400, display: 'inline-flex', gap: 6, margin: 0 }}>
          <input type="checkbox" checked={soAtrasados} onChange={(e) => setSoAtrasados(e.target.checked)} /> Só atrasados
        </label>
        <div className="linha" role="group" aria-label="Modo do painel" style={{ marginLeft: 'auto' }}>
          {u.setor && u.setor !== 'pmo' && u.setor !== 'pcp' && (
            <button className={`btn btn-peq${modo === 'fila' ? ' btn-primario' : ''}`} aria-pressed={modo === 'fila'} onClick={() => setModo('fila')}>
              Fila do setor
            </button>
          )}
          {u.setor && (
            <button className={`btn btn-peq${modo === 'geral' ? ' btn-primario' : ''}`} aria-pressed={modo === 'geral'} onClick={() => setModo('geral')}>
              Visão geral
            </button>
          )}
          <button className={`btn btn-peq${modo === 'minhas' ? ' btn-primario' : ''}`} aria-pressed={modo === 'minhas'} onClick={() => setModo('minhas')}>
            Minhas solicitações
          </button>
        </div>
      </div>

      {modo === 'geral' ? (
        PRIORIDADES_ORDEM.filter((pr) => !farol || farol === 'atrasados' || farol === pr).map((pr) => (
          <section className="faixa" key={pr} aria-label={PRIORIDADES[pr]}>
            <div className="faixa-titulo">
              <span className={`luz luz-${pr}`} aria-hidden="true" />
              <h3 style={{ margin: 0 }}>{PRIORIDADES[pr]}</h3>
            </div>
            <div className="colunas">
              {ETAPAS_COM_PRAZO.map((et) => {
                const l = filtrados.filter((p) => p.prioridade === pr && p.etapa === et);
                return (
                  <div className="coluna" key={et}>
                    <h4>
                      <span>{ETAPAS[et].nome}</span>
                      <span>{l.length}</span>
                    </h4>
                    {l.map((p) => (
                      <CartaoPedido key={p.id} p={p} />
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      ) : (
        PRIORIDADES_ORDEM.filter((pr) => !farol || farol === 'atrasados' || farol === pr).map((pr) => {
          const l = filtrados.filter((p) => p.prioridade === pr);
          return (
            <section className="faixa" key={pr} aria-label={PRIORIDADES[pr]}>
              <div className="faixa-titulo">
                <span className={`luz luz-${pr}`} aria-hidden="true" />
                <h3 style={{ margin: 0 }}>
                  {PRIORIDADES[pr]} ({l.length})
                </h3>
              </div>
              {l.length ? (
                <div className="quadro">
                  {l.map((p) => (
                    <CartaoPedido key={p.id} p={p} />
                  ))}
                </div>
              ) : (
                <p className="ajuda">Nada nesta faixa.</p>
              )}
            </section>
          );
        })
      )}

      <section className="secao">
        <h3>Onde estão as solicitações</h3>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Solicitação</th>
                <th>Produto</th>
                <th>Prioridade</th>
                <th>Fluxo</th>
                <th>Prazo</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={5}>Nenhuma solicitação.</td>
                </tr>
              )}
              {filtrados.map((p) => (
                <tr key={p.id} className="clicavel" onClick={() => abrirPedido(p.id)}>
                  <td>
                    <button className="btn-link" onClick={(e) => { e.stopPropagation(); abrirPedido(p.id); }}>
                      {p.codigo}
                    </button>
                  </td>
                  <td>{p.produto}</td>
                  <td>
                    <ChipPrioridade prio={p.prioridade} />
                  </td>
                  <td>
                    <Trilha p={p} agora={agora} />
                  </td>
                  <td>
                    <Prazo p={p} agora={agora} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );

  function Avisos() {
    if (!estado.avisos.length) return null;
    return (
      <section className="avisos" aria-label="Avisos">
        {estado.avisos.map((a) => (
          <div key={a.id} className={`aviso${a.setores.length === 1 && a.setores[0] === 'pcp' ? ' pcp' : ''}`} role="note">
            <div className="texto">
              <strong>{a.titulo}</strong>
              <div>{a.texto}</div>
              {a.pedidoId && estado.pedidos.some((p) => p.id === a.pedidoId) && (
                <button className="btn-link" onClick={() => abrirPedido(a.pedidoId)}>
                  Abrir solicitação
                </button>
              )}
            </div>
            <button
              className="btn btn-peq"
              onClick={() => acao('dispensarAviso', { id: a.id }).catch((e: Error) => avisar(e.message, 'erro'))}
              aria-label={`Dispensar aviso: ${a.titulo}`}
            >
              Dispensar
            </button>
          </div>
        ))}
      </section>
    );
  }
}
