'use client';

import { useState } from 'react';
import { calcular, type Filtro } from '@/lib/indicadores';
import { fmtData } from '@/lib/tempo';
import { ETAPAS, GRAVIDADES, SETORES, type Gravidade } from '@/lib/tipos';
import { useCentral } from './ui';

const n1 = (x: number | null) => (x === null ? '—' : x.toFixed(1).replace('.', ','));
/** Dias úteis com uma casa; abaixo de 1 dia, em horas de expediente. */
const dias = (x: number | null) => (x === null ? '—' : x < 1 ? `${Math.round(x * 10)} h` : `${n1(x)} d.u.`);

export function Indicadores() {
  const { estado, agora, acao, avisar, abrirPedido } = useCentral();
  const [f, setF] = useState<Filtro>({ fluxo: 'todos', dias: 90 });
  const ind = calcular(estado.pedidos, f, agora);
  const podeCapa = estado.user.setor === 'pmo' || estado.user.setor === 'regulatorio';
  const [capas, setCapas] = useState<Record<string, string>>({});

  async function salvarCapa(pedidoId: string, indice: number, k: string) {
    try {
      await acao('registrarCapa', { id: pedidoId, indice, capa: capas[k] ?? '' });
      avisar('CAPA registrada.');
    } catch (e) {
      avisar((e as Error).message, 'erro');
    }
  }
  function copiarLista() {
    const linhas = ind.descumprimentos.map(
      (d) =>
        `${d.codigo}\t${d.produto}\t${ETAPAS[d.etapa].nome}\tprazo ${fmtData(d.prazoAte)}\t${d.fim ? `saiu ${fmtData(d.fim)}` : 'em aberto'}\t${d.atrasoUteis} dias úteis de atraso\tCAPA ${d.capa ?? '-'}`,
    );
    navigator.clipboard.writeText(['Solicitação\tProduto\tEtapa\tPrazo\tSaída\tAtraso\tCAPA', ...linhas].join('\n')).then(
      () => avisar('Lista copiada.'),
      () => avisar('Não foi possível copiar.', 'erro'),
    );
  }

  return (
    <>
      <h1>Indicadores (SLA-GQ-001)</h1>
      <div className="busca">
        <div className="campo" style={{ margin: 0 }}>
          <label htmlFor="ind-fluxo">Fluxo</label>
          <select id="ind-fluxo" value={f.fluxo} onChange={(e) => setF({ ...f, fluxo: e.target.value as Filtro['fluxo'] })}>
            <option value="todos">Todos</option>
            <option value="exportacao">Exportação</option>
          </select>
        </div>
        <div className="campo" style={{ margin: 0 }}>
          <label htmlFor="ind-per">Período (abertura)</label>
          <select id="ind-per" value={String(f.dias)} onChange={(e) => setF({ ...f, dias: e.target.value === 'null' ? null : (Number(e.target.value) as 30 | 90 | 365) })}>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="365">Últimos 365 dias</option>
            <option value="null">Tudo</option>
          </select>
        </div>
        <span className="ajuda">{ind.pedidos} solicitações no filtro.</span>
      </div>

      <div className="kpis">
        <div className="cartao kpi">
          <span>AS · etapas fora do prazo</span>
          <b>{n1(ind.as.pct)}%</b>
          <small className="ajuda">
            {ind.as.atrasadas} de {ind.as.avaliadas} etapas avaliáveis
          </small>
        </div>
        <div className="cartao kpi">
          <span>NNC · não conformidades</span>
          <b>{ind.nnc.total}</b>
        </div>
        <div className="cartao kpi">
          <span>TEF · fluxo realizado × previsto</span>
          <b>
            {n1(ind.tef.realizadoMedio)} × {n1(ind.tef.previstoMedio)}
          </b>
          <small className="ajuda">dias corridos, média de {ind.tef.concluidos} concluídas</small>
        </div>
        <div className="cartao kpi">
          <span>Revisões de arte já fechada (Regulatório)</span>
          <b>{ind.revisoes}</b>
        </div>
        <div className="cartao kpi">
          <span>Voltas para revisão</span>
          <b>{ind.voltas.total}</b>
          <small className="ajuda">
            {(() => {
              const n = ind.voltas.solicitacoes.filter((s) => s.voltas > 0).length;
              return `em ${n} ${n === 1 ? 'solicitação' : 'solicitações'} (ajuste, devolução ou NC)`;
            })()}
          </small>
        </div>
        <div className="cartao kpi">
          <span>Em andamento agora</span>
          <b>{ind.parado.reduce((n, l) => n + l.agora, 0)}</b>
          <small className="ajuda">{ind.parado.reduce((n, l) => n + l.atrasadasAgora, 0)} com o prazo da etapa vencido</small>
        </div>
      </div>

      <section className="secao">
        <h3>Atraso por setor</h3>
        <p className="ajuda">
          Só as etapas que o setor executa. Tempo em dias úteis (expediente 7h-17h; 1 dia = 10 h), contado até a saída da etapa ou até agora.
        </p>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Setor</th>
                <th>Etapas</th>
                <th>Passagens</th>
                <th>% fora do prazo</th>
                <th>Tempo médio parado</th>
                <th>Atraso médio (quando atrasa)</th>
                <th>Devolveu para revisão</th>
                <th>Em andamento agora</th>
                <th>Atrasadas agora</th>
              </tr>
            </thead>
            <tbody>
              {ind.setores.map((s) => (
                <tr key={s.setor}>
                  <th scope="row">{SETORES[s.setor]}</th>
                  <td>{s.etapas.map((e) => ETAPAS[e].nome).join(', ')}</td>
                  <td>{s.passagens}</td>
                  <td>
                    <div className="linha" style={{ flexWrap: 'nowrap' }}>
                      <div className="barra" role="img" aria-label={`${n1(s.pct)}%`}>
                        <div style={{ width: `${s.pct}%` }} />
                      </div>
                      {n1(s.pct)}% <span className="ajuda">({s.atrasadas} de {s.avaliadas})</span>
                    </div>
                  </td>
                  <td>{dias(s.paradoMedio)}</td>
                  <td>{dias(s.atrasoMedio)}</td>
                  <td>{s.devolveu}</td>
                  <td>{s.emAndamento}</td>
                  <td>{s.atrasadasAgora > 0 ? <strong className="texto-atraso">{s.atrasadasAgora}</strong> : 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="secao">
        <h3>Solicitações em cada etapa e tempo parado</h3>
        <p className="ajuda">"Agora" mostra todas as solicitações em andamento, de qualquer período. As colunas de média e de revisão seguem o filtro acima.</p>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Etapa</th>
                <th>Setor</th>
                <th>Agora</th>
                <th>Prazo vencido agora</th>
                <th>Parado agora (média)</th>
                <th>Parada há mais tempo</th>
                <th>Tempo médio na etapa</th>
                <th>Devolveu para revisão</th>
                <th>Voltou para cá</th>
              </tr>
            </thead>
            <tbody>
              {ind.parado.map((l) => (
                <tr key={l.etapa}>
                  <th scope="row">{ETAPAS[l.etapa].nome}</th>
                  <td>{ETAPAS[l.etapa].setor ? SETORES[ETAPAS[l.etapa].setor!] : '—'}</td>
                  <td>{l.agora}</td>
                  <td>{l.atrasadasAgora > 0 ? <strong className="texto-atraso">{l.atrasadasAgora}</strong> : 0}</td>
                  <td>{dias(l.paradoAgoraMedio)}</td>
                  <td>
                    {l.maisAntigo ? (
                      <>
                        <button className="btn-link" onClick={() => abrirPedido(l.maisAntigo!.pedidoId)}>
                          {l.maisAntigo.codigo}
                        </button>{' '}
                        {l.maisAntigo.produto} · {dias(l.maisAntigo.dias)}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{dias(l.paradoMedio)}</td>
                  <td>{l.devolveu}</td>
                  <td>{l.recebeuDeVolta}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="secao">
        <h3>Voltas para revisão por solicitação</h3>
        <p className="ajuda">Conta cada vez que a solicitação saiu de uma etapa para uma igual ou anterior: ajuste pedido, devolução ou não conformidade.</p>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Solicitação</th>
                <th>Produto</th>
                <th>Voltas</th>
                <th>Ajustes pedidos</th>
                <th>NCs</th>
                <th>Caminho das voltas</th>
                <th>Etapa atual</th>
              </tr>
            </thead>
            <tbody>
              {ind.voltas.solicitacoes.length === 0 && (
                <tr>
                  <td colSpan={7}>Nenhuma solicitação voltou para revisão no filtro.</td>
                </tr>
              )}
              {ind.voltas.solicitacoes.map((s) => (
                <tr key={s.pedidoId}>
                  <td>
                    <button className="btn-link" onClick={() => abrirPedido(s.pedidoId)}>
                      {s.codigo}
                    </button>
                  </td>
                  <td>{s.produto}</td>
                  <td>
                    <strong>{s.voltas}</strong>
                  </td>
                  <td>{s.ajustes}</td>
                  <td>{s.ncs}</td>
                  <td>{s.detalhe.length ? s.detalhe.map((v) => `${ETAPAS[v.de].nome} → ${ETAPAS[v.para].nome} (${fmtData(v.em)})`).join('; ') : '—'}</td>
                  <td>{ETAPAS[s.etapaAtual].nome}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="secao">
        <h3>Por etapa</h3>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Etapa</th>
                <th>Avaliadas</th>
                <th>Atrasaram</th>
                <th>% fora do prazo</th>
                <th>TET médio (dias úteis)</th>
                <th>Prazo médio (dias úteis)</th>
              </tr>
            </thead>
            <tbody>
              {ind.porEtapa.map((l) => (
                <tr key={l.etapa}>
                  <th scope="row">{ETAPAS[l.etapa].nome}</th>
                  <td>{l.avaliadas}</td>
                  <td>{l.atrasadas}</td>
                  <td>
                    <div className="linha" style={{ flexWrap: 'nowrap' }}>
                      <div className="barra" role="img" aria-label={`${n1(l.pct)}%`}>
                        <div style={{ width: `${l.pct}%` }} />
                      </div>
                      {n1(l.pct)}%
                    </div>
                  </td>
                  <td>{n1(l.tetUteis)}</td>
                  <td>{n1(l.prazoMedioUteis)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="secao">
        <h3>NNC por setor e gravidade</h3>
        <div className="tabela-rolagem" style={{ maxWidth: 640 }}>
          <table>
            <thead>
              <tr>
                <th>Setor responsável</th>
                {(Object.keys(GRAVIDADES) as Gravidade[]).map((g) => (
                  <th key={g}>{GRAVIDADES[g]}</th>
                ))}
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {(['marketing', 'regulatorio', 'suprimentos'] as const).map((s) => {
                const r = ind.nnc.porSetor[s];
                return (
                  <tr key={s}>
                    <th scope="row">{SETORES[s]}</th>
                    <td>{r.leve}</td>
                    <td>{r.moderada}</td>
                    <td>{r.critica}</td>
                    <td>{r.leve + r.moderada + r.critica}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {ind.tef.lista.length > 0 && (
        <section className="secao">
          <h3>TEF por solicitação concluída</h3>
          <div className="tabela-rolagem" style={{ maxWidth: 720 }}>
            <table>
              <thead>
                <tr>
                  <th>Solicitação</th>
                  <th>Produto</th>
                  <th>Realizado (dias corridos)</th>
                  <th>Previsto (dias corridos)</th>
                </tr>
              </thead>
              <tbody>
                {ind.tef.lista.map((t) => (
                  <tr key={t.codigo}>
                    <td>{t.codigo}</td>
                    <td>{t.produto}</td>
                    <td>{t.realizado}</td>
                    <td>{t.previsto}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="secao">
        <div className="linha entre">
          <h3 style={{ margin: 0 }}>Descumprimentos de SLA em exportação (para CAPA)</h3>
          <button className="btn btn-peq" onClick={copiarLista} disabled={!ind.descumprimentos.length}>
            Copiar lista
          </button>
        </div>
        <div className="tabela-rolagem" style={{ marginTop: 8 }}>
          <table>
            <thead>
              <tr>
                <th>Solicitação</th>
                <th>Produto</th>
                <th>Etapa</th>
                <th>Prazo</th>
                <th>Saída</th>
                <th>Atraso</th>
                <th>CAPA</th>
              </tr>
            </thead>
            <tbody>
              {ind.descumprimentos.length === 0 && (
                <tr>
                  <td colSpan={7}>Nenhum descumprimento no filtro.</td>
                </tr>
              )}
              {ind.descumprimentos.map((d) => {
                const k = `${d.pedidoId}-${d.indice}`;
                return (
                  <tr key={k}>
                    <td>
                      <button className="btn-link" onClick={() => abrirPedido(d.pedidoId)}>
                        {d.codigo}
                      </button>
                    </td>
                    <td>{d.produto}</td>
                    <td>{ETAPAS[d.etapa].nome}</td>
                    <td>{fmtData(d.prazoAte)}</td>
                    <td>{d.fim ? fmtData(d.fim) : 'Em aberto'}</td>
                    <td>{d.atrasoUteis} dias úteis</td>
                    <td>
                      {podeCapa ? (
                        <div className="linha" style={{ flexWrap: 'nowrap' }}>
                          <label className="sr-only" htmlFor={`capa-${k}`}>
                            Número da CAPA para {d.codigo}, {ETAPAS[d.etapa].nome}
                          </label>
                          <input id={`capa-${k}`} type="text" style={{ width: 120 }} defaultValue={d.capa ?? ''} onChange={(e) => setCapas({ ...capas, [k]: e.target.value })} />
                          <button className="btn btn-peq" onClick={() => salvarCapa(d.pedidoId, d.indice, k)}>
                            Salvar
                          </button>
                        </div>
                      ) : (
                        (d.capa ?? '—')
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
