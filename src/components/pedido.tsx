'use client';

import { IdiomasDoPedido } from './idiomas';
import { useState } from 'react';
import { descreverPrazo, fmtData, fmtDataCampo, fmtDataHora } from '@/lib/tempo';
import { ETAPAS, GRAVIDADES, nomeSetor, PECAS, type Arq, type EtapaId, type Gravidade, type Pedido, type Peca } from '@/lib/tipos';
import { FichaTecnica } from './ficha';
import { PreArtePedido } from './prearte';
import { ChipPrioridade, EnviarArquivos, Erro, Modal, Prazo, semResposta, Trilha, urlArquivo, useCentral, VerNaTela } from './ui';

export function DetalhePedido({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const { estado, agora, abrirProduto } = useCentral();
  const p = estado.pedidos.find((x) => x.id === id);
  const [ver, setVer] = useState<Arq | null>(null);
  if (!p) {
    return (
      <Modal titulo="Solicitação" aoFechar={aoFechar} estreito>
        <p>Solicitação não encontrada.</p>
      </Modal>
    );
  }
  const prod = estado.produtos.find((x) => x.key === p.produtoKey);
  const naGaleria = prod?.versoes.filter((v) => v.status !== 'substituida') ?? [];
  const u = estado.user;
  const dono = ETAPAS[p.etapa].setor;
  const ehDono = p.etapa !== 'concluido' && u.setor === dono;

  return (
    <Modal
      titulo={`${p.produto} · ${p.codigo}`}
      subtitulo={`Aberta em ${fmtDataHora(p.criadoEm)} por ${p.criadoPorNome}${p.alteracao ? ' · alteração de arte existente' : ''}`}
      aoFechar={aoFechar}
      acoesCabeca={
        <a className="btn btn-peq" href={`/api/ficha-pdf?pedido=${p.id}`}>
          PDF da ficha com anexos
        </a>
      }
    >
      <section className="secao">
        <Trilha p={p} agora={agora} />
        <div className="linha" style={{ marginTop: 8 }}>
          <strong>Etapa: {ETAPAS[p.etapa].nome}</strong>
          {dono && <span className="ajuda">({nomeSetor(dono)})</span>}
          <Prazo p={p} agora={agora} />
          {semResposta(p, agora) && <span className="chip chip-alerta">Sem resposta</span>}
          {p.revisaoReg && <span className="chip chip-reg">Revisão do Regulatório</span>}
        </div>
      </section>

      <section className="secao">
        <h3>Dados</h3>
        <div className="dados">
          <Dado r="Prazo da etapa">{p.prazoAte ? `${fmtDataHora(p.prazoAte)}${p.prazoU ? ` (${descreverPrazo(p.prazoU)})` : ''}` : '—'}</Dado>
          <Dado r="Primeira resposta até">{p.respostaAte ? fmtDataHora(p.respostaAte) : '—'}</Dado>
          <Dado r="Quem assumiu">{p.assumidoPorNome ? `${p.assumidoPorNome} em ${fmtDataHora(p.assumidoEm!)}` : 'Ninguém ainda'}</Dado>
          <Dado r="Peças">{p.pecas.map((x) => PECAS[x]).join(', ')}</Dado>
          <Dado r="Prioridade">
            <ChipPrioridade prio={p.prioridade} />
          </Dado>
          <Dado r="Data limite do processo">{p.dataDesejada ? `${fmtDataCampo(p.dataDesejada)} (define a prioridade)` : '—'}</Dado>
          <Dado r="Exportação">{p.exportacao ? `Sim · embarque ${fmtDataCampo(p.embarque)}` : 'Não'}</Dado>
          <Dado r="Volumetria">{p.volumetria ? `${String(p.volumetria).replace('.', ',')} ml` : 'Não informada'}</Dado>
          <Dado r="Quantidade">{p.quantidade !== null ? `${p.quantidade.toLocaleString('pt-BR')} un.` : '—'}</Dado>
          <Dado r="Países">{p.pais || '—'}</Dado>
          <Dado r="Previsão de conclusão">{p.concluidoEm ? `Concluída em ${fmtData(p.concluidoEm)}` : p.previsaoFim ? fmtData(p.previsaoFim) : '—'}</Dado>
          <Dado r="Situação na galeria">
            {prod && prod.versoes.length ? (
              <button className="btn-link" onClick={() => abrirProduto(prod.key)}>
                {naGaleria.map((v) => `${PECAS[v.tipo]} v${v.n} ${v.status === 'ativa' ? 'ativa' : 'inativa'}`).join(', ') || 'Só versões substituídas'}
              </button>
            ) : (
              'Produto novo, ainda sem versão na galeria'
            )}
          </Dado>
          <Dado r="Ajustes">{p.ajustes}</Dado>
        </div>
        {p.descricao && <div className="pre">{p.descricao}</div>}
        {p.revisaoReg && (
          <div className="alerta alerta-aviso">
            Revisão pedida pelo Regulatório ({p.revisaoReg.nome}, {fmtDataHora(p.revisaoReg.em)}): {p.revisaoReg.motivo}
          </div>
        )}
        {p.anexos.length > 0 && <ListaArquivos titulo="Anexos da solicitação" arqs={p.anexos} aoVer={setVer} />}
        {p.devolucoes.length > 0 && (
          <>
            <h4>Devoluções</h4>
            <ul className="lista-simples">
              {p.devolucoes.map((d, i) => (
                <li key={i}>
                  <strong>
                    {ETAPAS[d.de].nome} → {ETAPAS[d.para].nome}
                  </strong>{' '}
                  <span className="quando">
                    {d.nome}, {fmtDataHora(d.em)}
                  </span>
                  <div>{d.justificativa}</div>
                </li>
              ))}
            </ul>
          </>
        )}
        {p.ncs.length > 0 && (
          <>
            <h4>Não conformidades</h4>
            <ul className="lista-simples">
              {p.ncs.map((n) => (
                <li key={n.id}>
                  <span className="chip chip-alta">{GRAVIDADES[n.gravidade]}</span> <strong>{nomeSetor(n.setor)}</strong>{' '}
                  <span className="quando">
                    {n.nome}, {fmtDataHora(n.em)}
                  </span>
                  <div>{n.descricao}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <IdiomasDoPedido p={p} />

      <AcoesEtapa p={p} ehDono={ehDono} />

      <PreArtePedido p={p} />

      <FichaTecnica p={p} aoVer={setVer} />

      <ArquivosVersoes p={p} aoVer={setVer} />

      <Comentarios p={p} />

      <section className="secao">
        <h3>Histórico</h3>
        <ul className="lista-simples">
          {[...p.historico].reverse().map((h, i) => (
            <li key={i}>
              <span className="quando">
                {fmtDataHora(h.em)} · {h.nome}
              </span>
              <div>
                <strong>{h.acao}</strong>
                {h.obs && <div className="ajuda">{h.obs}</div>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {ver && <VerNaTela arq={ver} aoFechar={() => setVer(null)} />}
    </Modal>
  );
}

function Dado({ r, children }: { r: string; children: React.ReactNode }) {
  return (
    <div>
      <span>{r}</span>
      {children}
    </div>
  );
}

/** `inativos`: arquivos que só podem ser vistos na tela (ex.: pré-arte depois que a arte chegou). */
export function ListaArquivos({
  titulo,
  arqs,
  aoVer,
  inativos,
  motivo,
}: {
  titulo?: string;
  arqs: Arq[];
  aoVer: (a: Arq) => void;
  inativos?: Set<string>;
  motivo?: string;
}) {
  const algum = arqs.some((a) => inativos?.has(a.id));
  return (
    <>
      {titulo && <h4>{titulo}</h4>}
      {algum && motivo && <p className="ajuda">{motivo}</p>}
      <ul className="lista-simples">
        {arqs.map((a) => (
          <li key={a.id} className="linha entre">
            <span>{a.nome}</span>
            <span className="linha">
              <button className="btn btn-peq" onClick={() => aoVer(a)}>
                Ver na tela
              </button>
              {inativos?.has(a.id) ? (
                <span className="ajuda">Inativa para baixar</span>
              ) : (
                <a className="btn btn-peq" href={urlArquivo(a, true)}>
                  Baixar
                </a>
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function useEnviar() {
  const { acao, avisar } = useCentral();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function rodar(comando: string, dados: Record<string, unknown>, ok?: string) {
    setErro('');
    setOcupado(true);
    try {
      await acao(comando, dados);
      if (ok) avisar(ok);
      return true;
    } catch (e) {
      setErro((e as Error).message);
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { erro, ocupado, rodar, setErro };
}

function AcoesEtapa({ p, ehDono }: { p: Pedido; ehDono: boolean }) {
  const { estado } = useCentral();
  const { erro, ocupado, rodar } = useEnviar();
  const [texto, setTexto] = useState('');
  const [preArte, setPreArte] = useState<Arq[]>([]);
  const [voltarPara, setVoltarPara] = useState<EtapaId | ''>('');
  const [justificativa, setJustificativa] = useState('');
  const [nc, setNc] = useState<{ setor: string; gravidade: Gravidade | ''; descricao: string }>({ setor: '', gravidade: '', descricao: '' });
  const [reprovando, setReprovando] = useState(false);

  if (p.etapa === 'concluido') return null;
  const dono = ETAPAS[p.etapa].setor;
  if (!ehDono) {
    return (
      <section className="secao">
        <h3>Ações da etapa</h3>
        <p className="ajuda">
          Só {nomeSetor(dono)} age na etapa “{ETAPAS[p.etapa].nome}”. {estado.user.setor === 'pcp' ? 'O PCP acompanha, ' : 'Você pode acompanhar e '}comentar.
        </p>
      </section>
    );
  }
  const anteriores = p.plano.slice(0, p.plano.indexOf(p.etapa));
  const decidir = (comando: string, decisao: string, ok: string, exigeTexto = false) =>
    rodar(comando, { id: p.id, decisao, descricao: texto }, ok).then((r) => r && setTexto(''));

  return (
    <section className="secao acoes-etapa" aria-label="Ações da etapa">
      <h3>Ações da etapa: {ETAPAS[p.etapa].nome}</h3>
      {!p.assumidoPor && (
        <p>
          <button className="btn btn-primario" disabled={ocupado} onClick={() => rodar('assumir', { id: p.id }, 'Você assumiu a etapa.')}>
            Assumir
          </button>{' '}
          <span className="ajuda" style={{ display: 'inline' }}>
            Registra a primeira resposta.
          </span>
        </p>
      )}

      {p.etapa === 'prearte' && (
        <>
          <p className="ajuda">Antes de enviar: todas as partes da pré-arte completas (cada setor preenche a sua) e a ficha técnica salva. Referências visuais podem ir junto.</p>
          <EnviarArquivos rotulo="Anexar referências ao enviar (opcional)" valor={preArte} aoMudar={setPreArte} />
          <Texto id="obs-pre" rotulo="Observação (opcional)" valor={texto} aoMudar={setTexto} />
          <button
            className="btn btn-primario"
            disabled={ocupado}
            onClick={() =>
              rodar('enviarRegulatorio', { id: p.id, preArte: preArte.map((a) => a.id), obs: texto }, 'Enviada ao Regulatório.').then((r) => {
                if (r) {
                  setPreArte([]);
                  setTexto('');
                }
              })
            }
          >
            Enviar ao Regulatório
          </button>
          {p.fichas.length === 0 && <p className="ajuda">O envio só é liberado depois de salvar a ficha ao menos uma vez.</p>}
        </>
      )}

      {(p.etapa === 'reg_prearte' || p.etapa === 'sauana' || p.etapa === 'reg_final') && (
        <>
          <Texto id="dec" rotulo="Descrição (obrigatória para pedir ajuste)" valor={texto} aoMudar={setTexto} />
          <div className="linha">
            <button
              className="btn btn-ok"
              disabled={ocupado}
              onClick={() =>
                decidir(
                  p.etapa === 'reg_prearte' ? 'regPreArte' : p.etapa === 'sauana' ? 'sauana' : 'regFinal',
                  'aprovar',
                  p.etapa === 'reg_final' ? 'Arte final aprovada: peças publicadas na galeria.' : 'Aprovado.',
                )
              }
            >
              {p.etapa === 'reg_final' ? 'Aprovar arte final' : 'Aprovar'}
            </button>
            <button
              className="btn btn-perigo"
              disabled={ocupado}
              onClick={() => decidir(p.etapa === 'reg_prearte' ? 'regPreArte' : p.etapa === 'sauana' ? 'sauana' : 'regFinal', 'ajuste', 'Ajuste pedido.', true)}
            >
              Pedir ajuste
            </button>
          </div>
          <p className="ajuda">
            {p.etapa === 'reg_prearte'
              ? 'Aprovar segue para a criação; o ajuste volta para a pré-arte.'
              : p.etapa === 'sauana'
                ? 'Aprovar segue para o Regulatório; o ajuste volta para a criação.'
                : 'Aprovar publica as peças como nova versão na galeria; o ajuste volta para a criação.'}
          </p>
        </>
      )}

      {p.etapa === 'criacao' && (
        <>
          <p className="ajuda">Anexe o arquivo final de cada peça em “Arquivos e versões”. As peças andam juntas.</p>
          <ul className="lista-simples">
            {p.pecas.map((x) => (
              <li key={x}>
                {PECAS[x]}: {p.arquivos[x] ? <strong>{p.arquivos[x]!.nome}</strong> : <span className="erro-campo">falta o arquivo</span>}
              </li>
            ))}
          </ul>
          <Texto id="obs-cri" rotulo="Observação (opcional)" valor={texto} aoMudar={setTexto} />
          <button
            className="btn btn-primario"
            disabled={ocupado}
            onClick={() => rodar('enviarSauana', { id: p.id, obs: texto }, 'Enviado para a aprovação da Sauana. As comparações por IA rodaram.').then((r) => r && setTexto(''))}
          >
            Enviar para a aprovação da Sauana
          </button>
        </>
      )}

      {p.etapa === 'suprimentos' && (
        <>
          <Texto id="obs-sup" rotulo="Observação (opcional)" valor={texto} aoMudar={setTexto} />
          <div className="linha">
            <button className="btn btn-ok" disabled={ocupado} onClick={() => decidir('suprimentos', 'concluida', 'Compra ou impressão concluída.')}>
              Concluída
            </button>
            <button className="btn" disabled={ocupado} onClick={() => decidir('suprimentos', 'sem_compra', 'Solicitação concluída sem compra.')}>
              Não precisa de compra
            </button>
          </div>
        </>
      )}

      {p.etapa === 'laboratorio' && (
        <>
          {!reprovando ? (
            <div className="linha">
              <button className="btn btn-ok" disabled={ocupado} onClick={() => decidir('laboratorio', 'aprovar', 'Etiquetas aprovadas. Solicitação concluída.')}>
                Aprovar etiquetas
              </button>
              <button className="btn btn-perigo" onClick={() => setReprovando(true)}>
                Reprovar e abrir NC
              </button>
            </div>
          ) : (
            <fieldset>
              <legend>Não conformidade</legend>
              <div className="grade-2">
                <div className="campo">
                  <label htmlFor="nc-setor">Setor responsável</label>
                  <select id="nc-setor" value={nc.setor} onChange={(e) => setNc({ ...nc, setor: e.target.value })}>
                    <option value="">Escolha…</option>
                    <option value="marketing">Marketing (volta para a criação)</option>
                    <option value="regulatorio">Regulatório (volta para a arte final)</option>
                    <option value="suprimentos">Suprimentos (volta para Suprimentos)</option>
                  </select>
                </div>
                <div className="campo">
                  <label htmlFor="nc-grav">Gravidade</label>
                  <select id="nc-grav" value={nc.gravidade} onChange={(e) => setNc({ ...nc, gravidade: e.target.value as Gravidade })}>
                    <option value="">Escolha…</option>
                    {Object.entries(GRAVIDADES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Texto id="nc-desc" rotulo="Descrição" valor={nc.descricao} aoMudar={(v) => setNc({ ...nc, descricao: v })} />
              <div className="linha">
                <button
                  className="btn btn-perigo"
                  disabled={ocupado}
                  onClick={() =>
                    rodar('laboratorio', { id: p.id, decisao: 'reprovar', nc }, 'NC aberta. A solicitação voltou para o setor responsável.').then((r) => {
                      if (r) {
                        setReprovando(false);
                        setNc({ setor: '', gravidade: '', descricao: '' });
                      }
                    })
                  }
                >
                  Reprovar e abrir NC
                </button>
                <button className="btn" onClick={() => setReprovando(false)}>
                  Cancelar
                </button>
              </div>
            </fieldset>
          )}
        </>
      )}

      {anteriores.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary>Voltar para uma etapa anterior</summary>
          <div className="campo" style={{ marginTop: 8 }}>
            <label htmlFor="voltar-para">Etapa</label>
            <select id="voltar-para" value={voltarPara} onChange={(e) => setVoltarPara(e.target.value as EtapaId)}>
              <option value="">Escolha…</option>
              {anteriores.map((e) => (
                <option key={e} value={e}>
                  {ETAPAS[e].nome}
                </option>
              ))}
            </select>
          </div>
          <Texto id="just" rotulo="Justificativa (obrigatória)" valor={justificativa} aoMudar={setJustificativa} />
          <button
            className="btn btn-perigo"
            disabled={ocupado}
            onClick={() =>
              rodar('voltar', { id: p.id, para: voltarPara, justificativa }, 'Solicitação devolvida.').then((r) => {
                if (r) {
                  setVoltarPara('');
                  setJustificativa('');
                }
              })
            }
          >
            Voltar a solicitação
          </button>
        </details>
      )}
      <div style={{ marginTop: 10 }}>
        <Erro msg={erro} />
      </div>
    </section>
  );
}

function Texto({ id, rotulo, valor, aoMudar }: { id: string; rotulo: string; valor: string; aoMudar: (v: string) => void }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <textarea id={id} value={valor} onChange={(e) => aoMudar(e.target.value)} />
    </div>
  );
}

function ArquivosVersoes({ p, aoVer }: { p: Pedido; aoVer: (a: Arq) => void }) {
  const { estado } = useCentral();
  const { erro, ocupado, rodar } = useEnviar();
  const podeAnexar = p.etapa === 'criacao' && estado.user.setor === 'marketing';
  const podeComparar = estado.user.setor !== null;
  return (
    <section className="secao">
      <h3>Arquivos e versões</h3>
      {p.pecas.map((x) => {
        const atual = p.arquivos[x];
        const hist = p.arqHist.filter((h) => h.peca === x);
        const comps = p.comparativos.filter((c) => c.peca === x);
        return (
          <div key={x} className="cartao" style={{ marginBottom: 10, boxShadow: 'none' }}>
            <div className="linha entre">
              <h4 style={{ margin: 0 }}>
                {PECAS[x]} {atual ? `· versão ${hist.length}` : ''}
              </h4>
              {atual && (
                <span className="linha">
                  <button className="btn btn-peq" onClick={() => aoVer(atual)}>
                    Ver na tela
                  </button>
                  <a className="btn btn-peq" href={urlArquivo(atual, true)}>
                    Baixar
                  </a>
                </span>
              )}
            </div>
            {atual ? <p>{atual.nome}</p> : <p className="ajuda">Sem arquivo ainda.</p>}
            {podeAnexar && <AnexarPeca pedido={p} peca={x} />}
            {podeComparar && atual && (
              <div className="linha" style={{ marginTop: 6 }}>
                <button className="btn btn-peq" disabled={ocupado} onClick={() => rodar('compararIA', { id: p.id, peca: x, tipo: 'prearte' }, 'Comparação feita.')}>
                  Comparar com a pré-arte (IA)
                </button>
                <button className="btn btn-peq" disabled={ocupado} onClick={() => rodar('compararIA', { id: p.id, peca: x, tipo: 'versoes' }, 'Comparação feita.')}>
                  Comparar com a versão anterior (IA)
                </button>
              </div>
            )}
            {hist.length > 1 && (
              <details style={{ marginTop: 6 }}>
                <summary>Versões desta peça no pedido ({hist.length})</summary>
                <ul className="lista-simples">
                  {[...hist].reverse().map((h) => (
                    <li key={h.v} className="linha entre">
                      <span>
                        v{h.v} · {h.arquivo.nome} <span className="quando">({h.nome}, {fmtDataHora(h.em)})</span>
                      </span>
                      <button className="btn btn-peq" onClick={() => aoVer(h.arquivo)}>
                        Ver na tela
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {comps.length > 0 && (
              <div style={{ marginTop: 8 }}>
                {[...comps].reverse().map((c) => (
                  <div key={c.id} className="alerta alerta-info">
                    <strong>{c.tipo === 'prearte' ? 'Conferência com a pré-arte e a ficha (IA)' : 'Comparativo de versões (IA)'}</strong>
                    <div className="quando">
                      {c.de} → {c.para} · {fmtDataHora(c.em)} · {c.nome}
                      {c.modelo === 'simulado' ? ' · modo simulado' : ''}
                    </div>
                    <div className="pre">{c.texto}</div>
                    <small>{estado.avisoIA}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <Erro msg={erro} />
    </section>
  );
}

function AnexarPeca({ pedido, peca }: { pedido: Pedido; peca: Peca }) {
  const { acao, avisar, enviarArquivo } = useCentral();
  const [ocupado, setOcupado] = useState(false);
  const id = `peca-${peca}`;
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setOcupado(true);
    try {
      const a = await enviarArquivo(f);
      await acao('anexarPeca', { id: pedido.id, peca, arquivo: a.id });
      avisar(`${PECAS[peca]}: arquivo anexado.`);
    } catch (err) {
      avisar((err as Error).message, 'erro');
    } finally {
      setOcupado(false);
    }
  }
  return (
    <div className="campo">
      <label htmlFor={id}>{pedido.arquivos[peca] ? `Enviar nova versão de ${PECAS[peca]}` : `Anexar arquivo final de ${PECAS[peca]}`}</label>
      <input id={id} type="file" onChange={escolher} disabled={ocupado} />
      {ocupado && <small role="status">Enviando…</small>}
    </div>
  );
}

function Comentarios({ p }: { p: Pedido }) {
  const { erro, ocupado, rodar } = useEnviar();
  const [t, setT] = useState('');
  return (
    <section className="secao">
      <h3>Comentários ({p.comentarios.length})</h3>
      <ul className="lista-simples">
        {p.comentarios.map((c) => (
          <li key={c.id}>
            <span className="quando">
              {c.nome} · {fmtDataHora(c.em)}
            </span>
            <div style={{ whiteSpace: 'pre-wrap' }}>{c.texto}</div>
          </li>
        ))}
      </ul>
      <div className="campo" style={{ marginTop: 8 }}>
        <label htmlFor={`com-${p.id}`}>Novo comentário</label>
        <textarea id={`com-${p.id}`} value={t} onChange={(e) => setT(e.target.value)} />
      </div>
      <button className="btn" disabled={ocupado} onClick={() => rodar('comentar', { id: p.id, texto: t }).then((r) => r && setT(''))}>
        Comentar
      </button>
      <Erro msg={erro} />
    </section>
  );
}
