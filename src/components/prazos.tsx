'use client';

import { useState } from 'react';
import { leadTime } from '@/lib/prazos';
import { descreverPrazo, diaDe, feriados, fmtData, fmtDataHora, type Unidade } from '@/lib/tempo';
import { ETAPAS, ETAPAS_COM_PRAZO, type ConfigPrazos, type Prioridade } from '@/lib/tipos';
import { Erro, useCentral } from './ui';

const COLUNAS: { p: Prioridade; r: string }[] = [
  { p: 'baixa', r: 'Baixa' },
  { p: 'media', r: 'Média' },
  { p: 'alta', r: 'Alta' },
];
const LINHAS = ['resposta', ...ETAPAS_COM_PRAZO] as const;
const nomeLinha = (k: (typeof LINHAS)[number]) => (k === 'resposta' ? 'Primeira resposta (assumir)' : ETAPAS[k].nome);

export function TabelaPrazos() {
  const { estado, agora, acao, avisar } = useCentral();
  const cfg = estado.config;
  const [edicao, setEdicao] = useState<ConfigPrazos['etapas'] | null>(null);
  const [erro, setErro] = useState('');
  const ehPmo = estado.user.setor === 'pmo';
  const lt = leadTime(cfg, agora);
  const ano = diaDe(agora).y;

  async function salvar() {
    setErro('');
    try {
      await acao('salvarPrazos', { etapas: edicao });
      setEdicao(null);
      avisar('Tabela de prazos salva. Vale para as etapas que começarem a partir de agora.');
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <>
      <div className="linha entre" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>Prazos por etapa e prioridade</h1>
        {ehPmo && !edicao && (
          <button className="btn btn-primario" onClick={() => setEdicao(structuredClone(cfg.etapas))}>
            Editar prazos
          </button>
        )}
      </div>
      <p className="quando">
        {cfg.em ? `Última alteração em ${fmtDataHora(cfg.em)} por ${cfg.porNome}.` : 'Valores iniciais do procedimento SLA-GQ-001.'} Só o PMO edita. Expediente: segunda a
        sexta, das 7h às 17h, sem feriados nacionais.
      </p>
      <div className="tabela-rolagem">
        <table>
          <thead>
            <tr>
              <th>Etapa</th>
              {COLUNAS.map((c) => (
                <th key={c.p}>
                  <span className={`luz luz-${c.p}`} style={{ width: 10, height: 10, marginRight: 6 }} aria-hidden="true" />
                  {c.r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LINHAS.map((k) => (
              <tr key={k}>
                <th scope="row">{nomeLinha(k)}</th>
                {COLUNAS.map(({ p }) => {
                  const v = (edicao ?? cfg.etapas)[k][p];
                  if (!edicao) return <td key={p}>{descreverPrazo(v)}</td>;
                  const id = `pz-${k}-${p}`;
                  return (
                    <td key={p}>
                      <div className="linha" style={{ flexWrap: 'nowrap' }}>
                        <label className="sr-only" htmlFor={id}>
                          {nomeLinha(k)}, {p}: valor
                        </label>
                        <input
                          id={id}
                          type="number"
                          min={1}
                          max={999}
                          value={v.v}
                          style={{ width: 80 }}
                          onChange={(e) => {
                            const n = structuredClone(edicao);
                            n[k][p].v = Number(e.target.value);
                            setEdicao(n);
                          }}
                        />
                        <label className="sr-only" htmlFor={`${id}-u`}>
                          {nomeLinha(k)}, {p}: unidade
                        </label>
                        <select
                          id={`${id}-u`}
                          value={v.u}
                          onChange={(e) => {
                            const n = structuredClone(edicao);
                            n[k][p].u = e.target.value as Unidade;
                            setEdicao(n);
                          }}
                        >
                          {k === 'resposta' ? (
                            <option value="hu">horas úteis</option>
                          ) : (
                            <>
                              <option value="du">dias úteis</option>
                              <option value="dc">dias corridos</option>
                            </>
                          )}
                        </select>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr>
              <th scope="row">Lead time total, sem ajustes</th>
              {COLUNAS.map(({ p }) => {
                const l = lt.find((x) => x.prio === p)!;
                return (
                  <td key={p}>
                    <div>
                      <strong>Com etiqueta:</strong> {l.comEtiqueta.corridos} dias corridos, {l.comEtiqueta.uteis} dias úteis · conclui em {fmtData(l.comEtiqueta.fim)}
                    </div>
                    <div>
                      <strong>Sem etiqueta:</strong> {l.semEtiqueta.corridos} dias corridos, {l.semEtiqueta.uteis} dias úteis · conclui em {fmtData(l.semEtiqueta.fim)}
                    </div>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="ajuda">O lead time considera um pedido aberto agora. Mudar um prazo vale para as etapas que começarem depois da mudança.</p>
      {edicao && (
        <div className="linha" style={{ marginTop: 10 }}>
          <button className="btn btn-primario" onClick={salvar}>
            Salvar prazos
          </button>
          <button className="btn" onClick={() => setEdicao(null)}>
            Cancelar
          </button>
        </div>
      )}
      <Erro msg={erro} />

      <section className="secao" style={{ marginTop: 20 }}>
        <h3>Feriados nacionais de {ano}</h3>
        <ul className="lista-simples" style={{ maxWidth: 520 }}>
          {feriados(ano).map((f) => (
            <li key={f.data} className="linha entre">
              <span>{f.nome}</span>
              <span>{fmtData(Date.parse(`${f.data}T12:00:00-03:00`))}</span>
            </li>
          ))}
        </ul>
        <p className="ajuda">Carnaval e Corpus Christi contam como dia útil.</p>
      </section>
    </>
  );
}
