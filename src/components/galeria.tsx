'use client';

import { useMemo, useState } from 'react';
import { fmtData, fmtDataHora } from '@/lib/tempo';
import { prioridadePorData } from '@/lib/prazos';
import { dataCampoParaMs } from '@/lib/tempo';
import { montarPlano, PECAS, PECAS_LISTA, PRIORIDADES, type Arq, type Peca, type Prioridade, type Produto, type Versao } from '@/lib/tipos';
import type { RascunhoEmail } from '@/lib/servico';
import { DocumentosProduto } from './documentos';
import { FichaLeitura, VersoesFicha } from './ficha';
import { baixarPng } from './pdfjs';
import { AvisoForaLeadTime, Capa, ChipPrioridade, EnviarArquivos, Erro, Modal, SelecaoPaises, urlArquivo, useCentral, VerNaTela, Visualizador } from './ui';

type Filtro = 'todas' | Peca | 'pais';
const SEM_PAIS = 'Sem país informado';

const vigentes = (p: Produto) => p.versoes.filter((v) => v.status !== 'substituida');
function capaDe(p: Produto, tipo?: Peca): Versao | undefined {
  const l = vigentes(p).filter((v) => !tipo || v.tipo === tipo);
  for (const t of PECAS_LISTA) {
    const v = [...l].reverse().find((x) => x.tipo === t && x.status === 'ativa') ?? [...l].reverse().find((x) => x.tipo === t);
    if (v) return v;
  }
  return undefined;
}
export function ultimoRevisor(v: Versao): string {
  if (v.status === 'inativa' && v.revisao) return `${v.revisao.nome} (revisão)`;
  return v.revisor?.nome ?? '—';
}
function ChipStatus({ v }: { v: Versao }) {
  const t = { ativa: 'Ativa', substituida: 'Substituída', inativa: 'Inativa para baixar' }[v.status];
  return <span className={`chip chip-${v.status}`}>{t}</span>;
}

export function Galeria() {
  const { estado, abrirProduto } = useCentral();
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busca, setBusca] = useState('');
  const [modo, setModo] = useState<'cartoes' | 'lista'>('cartoes');
  const [substituidas, setSubstituidas] = useState(false);
  const [pais, setPais] = useState('');
  const [carregar, setCarregar] = useState(false);
  const [ver, setVer] = useState<Arq | null>(null);

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const produtos = estado.produtos.filter((p) => p.versoes.length > 0).sort((a, b) => a.nome.localeCompare(b.nome));
  const buscados = produtos.filter((p) => !busca || norm(p.nome).includes(norm(busca)) || p.versoes.some((v) => v.pedido && norm(v.pedido).includes(norm(busca))));

  const contagem = (f: Filtro) => {
    if (f === 'todas') return buscados.length;
    if (f === 'pais') return new Set(buscados.flatMap((p) => vigentes(p).flatMap((v) => (v.paises.length ? v.paises : [SEM_PAIS])))).size;
    return buscados.filter((p) => vigentes(p).some((v) => v.tipo === f)).length;
  };
  const tipo = filtro !== 'todas' && filtro !== 'pais' ? filtro : undefined;
  const lista = buscados.filter((p) => !tipo || vigentes(p).some((v) => v.tipo === tipo));

  const grupos = useMemo(() => {
    const m = new Map<string, Produto[]>();
    for (const p of buscados)
      for (const v of vigentes(p))
        for (const ps of v.paises.length ? v.paises : [SEM_PAIS]) {
          const l = m.get(ps) ?? [];
          if (!l.includes(p)) l.push(p);
          m.set(ps, l);
        }
    return [...m.entries()].sort(([a], [b]) => (a === SEM_PAIS ? 1 : b === SEM_PAIS ? -1 : a.localeCompare(b)));
  }, [buscados]);

  const linhas = lista.flatMap((p) =>
    p.versoes.filter((v) => (substituidas || v.status !== 'substituida') && (!tipo || v.tipo === tipo)).map((v) => ({ p, v })),
  );

  return (
    <>
      <div className="linha entre" style={{ marginBottom: 10 }}>
        <h1 style={{ margin: 0 }}>Galeria por produto</h1>
        {estado.user.setor === 'pmo' && (
          <button className="btn btn-primario" onClick={() => setCarregar(true)}>
            Carregar arte antiga
          </button>
        )}
      </div>
      <div className="filtros" role="group" aria-label="Filtrar galeria">
        {(['todas', 'arte', 'rotulo', 'etiqueta', 'serigrafia', 'pais'] as Filtro[]).map((f) => (
          <button key={f} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {f === 'todas' ? 'Todas' : f === 'pais' ? 'País' : PECAS[f]} ({contagem(f)})
          </button>
        ))}
      </div>
      <div className="busca">
        <label className="sr-only" htmlFor="busca-gal">
          Buscar produto
        </label>
        <input id="busca-gal" type="search" placeholder="Buscar produto ou solicitação" value={busca} onChange={(e) => setBusca(e.target.value)} />
        {filtro === 'pais' && (
          <>
            <label htmlFor="sel-pais" className="sr-only">
              País
            </label>
            <select id="sel-pais" value={pais} onChange={(e) => setPais(e.target.value)} style={{ maxWidth: 260 }}>
              <option value="">Todos os países</option>
              {grupos.map(([g]) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </>
        )}
        {filtro !== 'pais' && (
          <div className="linha" role="group" aria-label="Visualização" style={{ marginLeft: 'auto' }}>
            <button className={`btn btn-peq${modo === 'cartoes' ? ' btn-primario' : ''}`} aria-pressed={modo === 'cartoes'} onClick={() => setModo('cartoes')}>
              Cartões
            </button>
            <button className={`btn btn-peq${modo === 'lista' ? ' btn-primario' : ''}`} aria-pressed={modo === 'lista'} onClick={() => setModo('lista')}>
              Lista
            </button>
          </div>
        )}
      </div>

      {produtos.length === 0 && <p className="ajuda">A galeria ainda está vazia. As peças entram quando o Regulatório aprova a arte final, ou pelo PMO em “Carregar arte antiga”.</p>}

      {filtro === 'pais' ? (
        grupos
          .filter(([g]) => !pais || g === pais)
          .map(([g, ps]) => (
            <section key={g} className="secao">
              <h3>
                {g} ({ps.length})
              </h3>
              <div className="galeria-cartoes">
                {ps.map((p) => (
                  <CartaoProduto key={p.key} p={p} pais={g} />
                ))}
              </div>
            </section>
          ))
      ) : modo === 'cartoes' ? (
        <div className="galeria-cartoes">
          {lista.map((p) => (
            <CartaoProduto key={p.key} p={p} tipo={tipo} />
          ))}
        </div>
      ) : (
        <>
          <label style={{ fontWeight: 400, display: 'inline-flex', gap: 6, marginBottom: 8 }}>
            <input type="checkbox" checked={substituidas} onChange={(e) => setSubstituidas(e.target.checked)} /> Mostrar versões substituídas
          </label>
          <div className="tabela-rolagem">
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Peça</th>
                  <th>Versão</th>
                  <th>Países</th>
                  <th>Status</th>
                  <th>Atualizada</th>
                  <th>Último revisor</th>
                  <th>Solicitação</th>
                  <th>
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ p, v }) => (
                  <tr key={`${p.key}-${v.tipo}-${v.n}`}>
                    <td>
                      <button className="btn-link" onClick={() => abrirProduto(p.key)}>
                        {p.nome}
                      </button>
                    </td>
                    <td>{PECAS[v.tipo]}</td>
                    <td>v{v.n}</td>
                    <td>{v.paises.join(', ') || '—'}</td>
                    <td>
                      <ChipStatus v={v} />
                    </td>
                    <td>{fmtData(v.revisao && v.status === 'inativa' ? v.revisao.em : v.em)}</td>
                    <td>{ultimoRevisor(v)}</td>
                    <td>{v.pedido ?? 'Arte antiga'}</td>
                    <td>
                      <span className="linha">
                        <button className="btn btn-peq" onClick={() => setVer(v.arquivo)}>
                          Ver
                        </button>
                        {v.status === 'ativa' ? (
                          <a className="btn btn-peq" href={urlArquivo(v.arquivo, true)}>
                            Baixar
                          </a>
                        ) : (
                          <span className="ajuda">{v.status === 'inativa' ? 'Inativa para baixar' : 'Só consulta'}</span>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {carregar && <CarregarArteAntiga aoFechar={() => setCarregar(false)} />}
      {ver && <VerNaTela arq={ver} aoFechar={() => setVer(null)} />}
    </>
  );
}

function CartaoProduto({ p, tipo, pais }: { p: Produto; tipo?: Peca; pais?: string }) {
  const { abrirProduto } = useCentral();
  const capa = capaDe(p, tipo);
  const vs = vigentes(p).filter((v) => !pais || (pais === SEM_PAIS ? v.paises.length === 0 : v.paises.includes(pais)));
  return (
    <button className="produto-cartao" onClick={() => abrirProduto(p.key)}>
      <Capa arq={capa?.arquivo ?? null} />
      <div className="info">
        <strong>{p.nome}</strong>
        <div className="chips">
          {vs.map((v) => (
            <span key={`${v.tipo}-${v.n}`} className={`chip chip-${v.status}`}>
              {PECAS[v.tipo]} v{v.n}
              {v.paises.length ? ` · ${v.paises.join(', ')}` : ''}
              {v.status === 'inativa' ? ' · inativa' : ''}
            </span>
          ))}
        </div>
      </div>
    </button>
  );
}

function CarregarArteAntiga({ aoFechar }: { aoFechar: () => void }) {
  const { acao, avisar } = useCentral();
  const [produto, setProduto] = useState('');
  const [peca, setPeca] = useState<Peca | ''>('');
  const [paises, setPaises] = useState<string[]>([]);
  const [arq, setArq] = useState<Arq[]>([]);
  const [erro, setErro] = useState('');
  async function salvar() {
    setErro('');
    try {
      await acao('carregarArteAntiga', { produto, peca, paises, arquivo: arq[0]?.id });
      avisar('Arte antiga carregada na galeria como versão ativa.');
      aoFechar();
    } catch (e) {
      setErro((e as Error).message);
    }
  }
  return (
    <Modal titulo="Carregar arte antiga" aoFechar={aoFechar} estreito>
      <div className="campo">
        <label htmlFor="aa-prod">Produto</label>
        <input id="aa-prod" type="text" value={produto} onChange={(e) => setProduto(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor="aa-peca">Peça</label>
        <select id="aa-peca" value={peca} onChange={(e) => setPeca(e.target.value as Peca)}>
          <option value="">Escolha…</option>
          {PECAS_LISTA.map((x) => (
            <option key={x} value={x}>
              {PECAS[x]}
            </option>
          ))}
        </select>
      </div>
      <SelecaoPaises valor={paises} aoMudar={setPaises} />
      <EnviarArquivos rotulo="Arquivo" multiplo={false} valor={arq} aoMudar={setArq} />
      <Erro msg={erro} />
      <button className="btn btn-primario" onClick={salvar}>
        Carregar na galeria
      </button>
    </Modal>
  );
}

// ---------- tela do produto ----------

export function TelaProduto({ chave, aoFechar }: { chave: string; aoFechar: () => void }) {
  const { estado, abrirPedido, acao, avisar } = useCentral();
  const prod = estado.produtos.find((p) => p.key === chave);
  const [sel, setSel] = useState<string | null>(null);
  const [ver, setVer] = useState<Arq | null>(null);
  const [alterar, setAlterar] = useState(false);
  const [email, setEmail] = useState<RascunhoEmail | null>(null);
  const [comentario, setComentario] = useState('');
  const [erro, setErro] = useState('');
  if (!prod)
    return (
      <Modal titulo="Produto" aoFechar={aoFechar} estreito>
        <p>Produto não encontrado.</p>
      </Modal>
    );
  const versoesOrd = [...prod.versoes].sort((a, b) => (a.status === 'substituida' ? 1 : 0) - (b.status === 'substituida' ? 1 : 0) || b.em - a.em);
  const chaveV = (v: Versao) => `${v.tipo}-${v.n}`;
  const atual = versoesOrd.find((v) => chaveV(v) === sel) ?? capaDe(prod) ?? versoesOrd[0];
  const pedidos = estado.pedidos.filter((p) => p.produtoKey === prod.key);
  const ficha = prod.fichas.at(-1);

  const preArtes = prod.fichas.flatMap((f) => f.anexos.map((a) => ({ a, origem: `Pré-arte · ficha v${f.v}${f.pedido ? ` · ${f.pedido}` : ''}` })));
  const emAprovacao = pedidos
    .filter((p) => p.etapa !== 'concluido')
    .flatMap((p) => p.pecas.flatMap((x) => (p.arquivos[x] ? [{ a: p.arquivos[x]!, origem: `${PECAS[x]} em aprovação · ${p.codigo}` }] : [])));
  const anexosPedidos = pedidos.flatMap((p) => p.anexos.map((a) => ({ a, origem: `Anexo da solicitação ${p.codigo}` })));
  const pecasGaleria = versoesOrd.map((v) => ({ a: v.arquivo, origem: `${PECAS[v.tipo]} v${v.n} · ${{ ativa: 'ativa', substituida: 'substituída', inativa: 'inativa' }[v.status]}`, v }));
  const vistos = new Set<string>();
  const todos: { a: Arq; origem: string; v?: Versao }[] = [...pecasGaleria, ...preArtes, ...emAprovacao, ...anexosPedidos];
  const anexos = todos.filter((x) => {
    const k = x.a.id + x.origem;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });

  const comentarios = [
    ...prod.comentarios.map((c) => ({ ...c, origem: 'Produto' })),
    ...pedidos.flatMap((p) => p.comentarios.map((c) => ({ ...c, origem: p.codigo }))),
  ].sort((a, b) => b.em - a.em);

  const historico = [
    ...prod.versoes.map((v) => ({ em: v.em, t: `${PECAS[v.tipo]} v${v.n} entrou na galeria${v.pedido ? ` (${v.pedido})` : ' (arte antiga)'}`, quem: v.revisor?.nome ?? v.nome })),
    ...prod.versoes.flatMap((v) => (v.revisao ? [{ em: v.revisao.em, t: `${PECAS[v.tipo]} v${v.n} em revisão pelo Regulatório: ${v.revisao.motivo}`, quem: v.revisao.nome }] : [])),
    ...prod.fichas.map((f) => ({ em: f.em, t: `Ficha técnica v${f.v}${f.pedido ? ` (${f.pedido})` : ''}`, quem: f.nome })),
    ...pedidos.flatMap((p) => p.historico.map((h) => ({ em: h.em, t: `${p.codigo}: ${h.acao}`, quem: h.nome }))),
  ].sort((a, b) => b.em - a.em);

  async function comentar() {
    setErro('');
    try {
      await acao('comentarProduto', { key: prod!.key, texto: comentario });
      setComentario('');
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <Modal
      titulo={prod.nome}
      subtitulo={`${prod.versoes.length} versões · ${prod.fichas.length} versões da ficha`}
      aoFechar={aoFechar}
      acoesCabeca={
        <>
          <a className="btn btn-peq" href={`/api/ficha-pdf?produto=${encodeURIComponent(prod.key)}`}>
            Baixar PDF da ficha com anexos
          </a>
          <button className="btn btn-peq btn-primario" onClick={() => setAlterar(true)}>
            Alteração da arte
          </button>
        </>
      }
    >
      {atual && (
        <section className="secao">
          <div className="linha entre" style={{ marginBottom: 8 }}>
            <div className="campo" style={{ margin: 0, minWidth: 260 }}>
              <label htmlFor="sel-versao">Versão exibida</label>
              <select id="sel-versao" value={chaveV(atual)} onChange={(e) => setSel(e.target.value)}>
                {versoesOrd.map((v) => (
                  <option key={chaveV(v)} value={chaveV(v)}>
                    {PECAS[v.tipo]} v{v.n}
                    {v.paises.length ? ` (${v.paises.join(', ')})` : ''} · {{ ativa: 'ativa', substituida: 'substituída', inativa: 'inativa' }[v.status]}
                  </option>
                ))}
              </select>
            </div>
            <div className="linha">
              <ChipStatus v={atual} />
              {atual.status === 'ativa' ? (
                <>
                  <a className="btn btn-peq" href={urlArquivo(atual.arquivo, true)}>
                    Baixar arquivo
                  </a>
                  <button
                    className="btn btn-peq"
                    onClick={() => baixarPng(urlArquivo(atual.arquivo), atual.arquivo.tipo, atual.arquivo.nome).catch(() => avisar('Este formato não gera PNG.', 'erro'))}
                    disabled={!atual.arquivo.tipo.startsWith('image/') && atual.arquivo.tipo !== 'application/pdf'}
                  >
                    Baixar imagem (PNG)
                  </button>
                </>
              ) : (
                <span className="alerta alerta-aviso" style={{ margin: 0 }}>
                  {atual.status === 'inativa' ? `Inativa para baixar: ${atual.revisao?.motivo ?? 'em revisão pelo Regulatório'}` : 'Versão substituída: só para consulta'}
                </span>
              )}
            </div>
          </div>
          <Visualizador arq={atual.arquivo} maxPaginas={3} />
          <p className="quando" style={{ marginTop: 6 }}>
            {atual.pedido ? `Solicitação ${atual.pedido}` : 'Arte antiga'} · {fmtDataHora(atual.em)} · Último revisor: {ultimoRevisor(atual)}
          </p>
        </section>
      )}

      <section className="secao">
        <h3>Anexos do produto</h3>
        <ul className="lista-simples">
          {anexos.map((x, i) => {
            const bloqueado = x.v !== undefined && x.v.status !== 'ativa';
            return (
              <li key={i} className="linha entre">
                <span>
                  {x.a.nome} <span className="quando">· {x.origem}</span>
                </span>
                <span className="linha">
                  <button className="btn btn-peq" onClick={() => setVer(x.a)}>
                    Ver na tela
                  </button>
                  {bloqueado ? (
                    <span className="ajuda">{x.v!.status === 'inativa' ? 'Inativa para baixar' : 'Só consulta'}</span>
                  ) : (
                    <a className="btn btn-peq" href={urlArquivo(x.a, true)}>
                      Baixar
                    </a>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <DocumentosProduto prod={prod} aoVer={setVer} />

      <section className="secao">
        <h3>Ficha técnica atual</h3>
        {ficha ? (
          <>
            <p className="quando">
              Versão {ficha.v} · {fmtDataHora(ficha.em)} · {ficha.nome}
              {ficha.pedido ? ` · Solicitação ${ficha.pedido}` : ''}
            </p>
            <FichaLeitura f={ficha} aoVer={setVer} />
            <VersoesFicha fichas={prod.fichas} />
          </>
        ) : (
          <p className="ajuda">Sem ficha técnica registrada para este produto.</p>
        )}
      </section>

      <section className="secao">
        <h3>Versões da arte</h3>
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr>
                <th>Peça</th>
                <th>Versão</th>
                <th>Países</th>
                <th>Status</th>
                <th>Data</th>
                <th>Autor</th>
                <th>Último revisor</th>
                <th>Solicitação</th>
              </tr>
            </thead>
            <tbody>
              {versoesOrd.map((v) => (
                <tr key={chaveV(v)} className="clicavel" onClick={() => setSel(chaveV(v))}>
                  <td>{PECAS[v.tipo]}</td>
                  <td>v{v.n}</td>
                  <td>{v.paises.join(', ') || '—'}</td>
                  <td>
                    <ChipStatus v={v} />
                  </td>
                  <td>{fmtData(v.em)}</td>
                  <td>{v.nome}</td>
                  <td>{ultimoRevisor(v)}</td>
                  <td>
                    {v.pedidoId && estado.pedidos.some((p) => p.id === v.pedidoId) ? (
                      <button className="btn-link" onClick={(e) => { e.stopPropagation(); abrirPedido(v.pedidoId); }}>
                        {v.pedido}
                      </button>
                    ) : (
                      v.pedido ?? 'Arte antiga'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="secao">
        <h3>Comentários ({comentarios.length})</h3>
        <ul className="lista-simples">
          {comentarios.map((c) => (
            <li key={c.id}>
              <span className="quando">
                {c.nome} · {fmtDataHora(c.em)} · {c.origem}
              </span>
              <div style={{ whiteSpace: 'pre-wrap' }}>{c.texto}</div>
            </li>
          ))}
        </ul>
        <div className="campo" style={{ marginTop: 8 }}>
          <label htmlFor="com-prod">Comentário sobre o produto</label>
          <textarea id="com-prod" value={comentario} onChange={(e) => setComentario(e.target.value)} />
        </div>
        <Erro msg={erro} />
        <button className="btn" onClick={comentar}>
          Comentar
        </button>
      </section>

      <section className="secao">
        <h3>Histórico</h3>
        <ul className="lista-simples">
          {historico.map((h, i) => (
            <li key={i}>
              <span className="quando">
                {fmtDataHora(h.em)} · {h.quem}
              </span>
              <div>{h.t}</div>
            </li>
          ))}
        </ul>
      </section>
      {ver && <VerNaTela arq={ver} aoFechar={() => setVer(null)} />}
      {alterar && (
        <AlteracaoArte
          prod={prod}
          aoFechar={() => setAlterar(false)}
          aoCriar={(id, e) => {
            setAlterar(false);
            if (e) setEmail(e);
            else abrirPedido(id);
          }}
        />
      )}
      {email && <JanelaEmail email={email} aoFechar={() => setEmail(null)} />}
    </Modal>
  );
}

function AlteracaoArte({ prod, aoFechar, aoCriar }: { prod: Produto; aoFechar: () => void; aoCriar: (id: string, e: RascunhoEmail | null) => void }) {
  const { estado, agora, acao, avisar } = useCentral();
  const tipos = PECAS_LISTA.filter((t) => vigentes(prod).some((v) => v.tipo === t));
  const [descricao, setDescricao] = useState('');
  const [dataDesejada, setDataDesejada] = useState('');
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [anexo, setAnexo] = useState<Arq[]>([]);
  const [erro, setErro] = useState('');
  const peloReg = estado.user.setor === 'regulatorio' || estado.user.setor === 'pmo';
  // Mesma regra do servidor: a prioridade sai da data desejada.
  const alvo = dataDesejada ? dataCampoParaMs(dataDesejada) : null;
  const noPassado = alvo !== null && alvo < agora;
  const calc = alvo !== null && pecas.length ? prioridadePorData(estado.config, montarPlano(pecas, true), agora, alvo) : null;
  async function enviar() {
    setErro('');
    try {
      const r = await acao<{ id: string; codigo: string; prioridade: Prioridade; email: RascunhoEmail | null }>('alteracaoArte', {
        key: prod.key,
        descricao,
        dataDesejada,
        pecas,
        anexo: anexo[0]?.id ?? null,
      });
      avisar(`Solicitação ${r.codigo} aberta na Criação das peças, com ${PRIORIDADES[r.prioridade].toLowerCase()}.`);
      aoCriar(r.id, r.email);
    } catch (e) {
      setErro((e as Error).message);
    }
  }
  return (
    <Modal titulo={`Alteração da arte: ${prod.nome}`} aoFechar={aoFechar} estreito>
      <p className="ajuda">Cria uma solicitação que começa direto na Criação das peças (Marketing), com a ficha técnica atual do produto e os países das versões alteradas. Não passa pela pré-arte nem pelo Reg. pré-arte.</p>
      {peloReg && (
        <div className="alerta alerta-aviso">
          Pedida pelo {estado.user.setor === 'pmo' ? 'PMO' : 'Regulatório'}: as versões ativas das peças marcadas ficam inativas para baixar, e os setores e o PCP recebem
          aviso.
        </div>
      )}
      <div className="campo">
        <label htmlFor="alt-desc">Descrição da alteração (obrigatória)</label>
        <textarea id="alt-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>
      <fieldset>
        <legend>Peças que mudam</legend>
        <div className="opcoes">
          {tipos.map((t) => (
            <label key={t}>
              <input type="checkbox" checked={pecas.includes(t)} onChange={() => setPecas((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]))} /> {PECAS[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="campo">
        <label htmlFor="alt-data">Quando deseja o processo todo concluído? (obrigatório)</label>
        <small id="alt-data-ajuda">A prioridade é definida automaticamente por esta data.</small>
        <input id="alt-data" type="date" value={dataDesejada} onChange={(e) => setDataDesejada(e.target.value)} aria-describedby="alt-data-ajuda" />
        {noPassado && <div className="erro-campo">A data não pode estar no passado.</div>}
      </div>
      {calc && !calc.atende && !noPassado && <AvisoForaLeadTime previsaoAlta={calc.previsoes.alta} agora={agora} />}
      <p aria-live="polite">
        <strong>Prioridade:</strong>{' '}
        {calc && !noPassado ? (
          <>
            <ChipPrioridade prio={calc.prioridade} />
            <span className="ajuda">
              Previsão de conclusão: {fmtData(calc.previsoes[calc.prioridade])}
            </span>
          </>
        ) : (
          <span className="ajuda" style={{ display: 'inline' }}>
            {pecas.length ? 'informe a data desejada para calcular.' : 'escolha as peças e a data desejada para calcular.'}
          </span>
        )}
      </p>
      <EnviarArquivos rotulo="Anexo (opcional)" multiplo={false} valor={anexo} aoMudar={setAnexo} />
      <Erro msg={erro} />
      <button className="btn btn-primario" onClick={enviar}>
        Pedir alteração
      </button>
    </Modal>
  );
}

function JanelaEmail({ email, aoFechar }: { email: RascunhoEmail; aoFechar: () => void }) {
  const { avisar } = useCentral();
  const mailto = `mailto:${email.destinatarios.join(',')}?subject=${encodeURIComponent(email.assunto)}&body=${encodeURIComponent(email.mensagem)}`;
  const copiar = (t: string, ok: string) =>
    navigator.clipboard.writeText(t).then(
      () => avisar(ok),
      () => avisar('Não foi possível copiar.', 'erro'),
    );
  const envio = email.envio;
  const enviado = envio?.ok === true;
  return (
    <Modal titulo={enviado ? 'E-mail enviado aos envolvidos' : 'Avisar os envolvidos por e-mail'} aoFechar={aoFechar} estreito>
      {enviado && envio?.modo === 'smtp' && (
        <div className="alerta alerta-ok" role="status">
          <strong>Enviado automaticamente</strong> para {email.destinatarios.length} pessoas, inclusive o PCP. Não é preciso fazer mais nada.
        </div>
      )}
      {enviado && envio?.modo === 'teste' && (
        <div className="alerta alerta-aviso" role="status">
          <strong>Modo de teste:</strong> o e-mail foi registrado e enviado automaticamente na simulação, mas não saiu de verdade, porque o servidor de e-mail
          ainda não foi configurado. O PMO vê os registros na aba Equipe.
        </div>
      )}
      {envio && !envio.ok && (
        <div className="alerta alerta-erro" role="alert">
          <strong>O envio automático falhou.</strong> {envio.erro}
        </div>
      )}
      {!envio && <p className="ajuda">Os avisos já aparecem na Central. Este e-mail leva a notícia para fora dela, inclusive ao PCP.</p>}
      <div className="campo">
        <span style={{ fontWeight: 600 }}>Para</span>
        <div className="pre">{email.destinatarios.join(', ') || 'Ninguém cadastrado nos setores.'}</div>
      </div>
      <div className="campo">
        <span style={{ fontWeight: 600 }}>Assunto</span>
        <div className="pre">{email.assunto}</div>
      </div>
      <div className="campo">
        <span style={{ fontWeight: 600 }}>Mensagem</span>
        <div className="pre">{email.mensagem}</div>
      </div>
      {enviado ? (
        <button className="btn btn-primario" onClick={aoFechar}>
          Fechar
        </button>
      ) : (
        <div className="linha">
          <a className="btn btn-primario" href={mailto}>
            Abrir no meu e-mail
          </a>
          <button className="btn" onClick={() => copiar(email.destinatarios.join(', '), 'E-mails copiados.')}>
            Copiar e-mails
          </button>
          <button className="btn" onClick={() => copiar(`${email.assunto}\n\n${email.mensagem}`, 'Mensagem copiada.')}>
            Copiar mensagem
          </button>
        </div>
      )}
    </Modal>
  );
}
