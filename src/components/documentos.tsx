'use client';

import { useState } from 'react';
import { fimDoDiaCampo, fmtDataCampo, fmtDataHora } from '@/lib/tempo';
import { DOCS_LISTA, DOCS_PRODUTO, podeVerDocs, SETORES_DOCS, type Arq, type DocProduto, type Produto, type TipoDoc } from '@/lib/tipos';
import { EnviarArquivos, Erro, SelecaoPaises, urlArquivo, useCentral } from './ui';

const DIA = 86_400_000;

/** Situação da validade: vencido, vence em até 60 dias, ou em dia. */
function Validade({ d, agora }: { d: DocProduto; agora: number }) {
  if (!d.validade) return <span className="ajuda">Sem validade informada</span>;
  const fim = fimDoDiaCampo(d.validade) ?? 0;
  const dias = Math.ceil((fim - agora) / DIA);
  if (fim < agora)
    return (
      <span className="chip chip-alta" title="Validade vencida">
        Vencido em {fmtDataCampo(d.validade)}
      </span>
    );
  if (dias <= 60)
    return (
      <span className="chip chip-media" title="Vence em breve">
        Vence em {fmtDataCampo(d.validade)} ({dias} {dias === 1 ? 'dia' : 'dias'})
      </span>
    );
  return <span className="ajuda">Válido até {fmtDataCampo(d.validade)}</span>;
}

export function DocumentosProduto({ prod, aoVer }: { prod: Produto; aoVer: (a: Arq) => void }) {
  const { estado, agora } = useCentral();
  const [anexar, setAnexar] = useState(false);
  if (!podeVerDocs(estado.user.setor)) return null;
  const docs = prod.documentos ?? [];
  const pode = !!estado.user.setor && SETORES_DOCS.includes(estado.user.setor);

  return (
    <section className="secao">
      <div className="linha entre">
        <h3 style={{ margin: 0 }}>Documentos do produto</h3>
        {pode && !anexar && (
          <button className="btn btn-peq" onClick={() => setAnexar(true)}>
            Anexar documento
          </button>
        )}
      </div>
      <p className="ajuda">Dossiê, MSDS e CLV. Visíveis só para o Regulatório e o Comercial. Quem anexa: Regulatório.</p>
      {anexar && <FormDoc prod={prod} aoFechar={() => setAnexar(false)} />}

      {DOCS_LISTA.map((tipo) => {
        const doTipo = docs.filter((d) => d.tipo === tipo).sort((a, b) => b.em - a.em);
        const vig = doTipo.filter((d) => d.status === 'vigente');
        const antigos = doTipo.filter((d) => d.status !== 'vigente');
        return (
          <div key={tipo} className="cartao" style={{ marginTop: 10 }}>
            <strong>{DOCS_PRODUTO[tipo].nome}</strong>
            {vig.length === 0 ? (
              <p className="ajuda" style={{ margin: '4px 0 0' }}>
                Nenhum documento anexado.
              </p>
            ) : (
              <ul className="lista-simples">
                {vig.map((d) => (
                  <LinhaDoc key={d.id} d={d} agora={agora} aoVer={aoVer} />
                ))}
              </ul>
            )}
            {antigos.length > 0 && (
              <details>
                <summary>Versões anteriores ({antigos.length})</summary>
                <ul className="lista-simples">
                  {antigos.map((d) => (
                    <LinhaDoc key={d.id} d={d} agora={agora} aoVer={aoVer} />
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}

function LinhaDoc({ d, agora, aoVer }: { d: DocProduto; agora: number; aoVer: (a: Arq) => void }) {
  return (
    <li className="linha entre">
      <span>
        <b>v{d.n}</b> · {d.arquivo.nome}
        {d.paises.length > 0 && <> · {d.paises.join(', ')}</>}
        <br />
        <span className="quando">
          {fmtDataHora(d.em)} · {d.nome}
          {d.obs ? ` · ${d.obs}` : ''}
        </span>{' '}
        {d.status === 'vigente' ? <Validade d={d} agora={agora} /> : <span className="ajuda">Substituído</span>}
      </span>
      <span className="linha">
        <button className="btn btn-peq" onClick={() => aoVer(d.arquivo)}>
          Ver na tela
        </button>
        {d.status === 'vigente' ? (
          <a className="btn btn-peq" href={urlArquivo(d.arquivo, true)}>
            Baixar
          </a>
        ) : (
          <span className="ajuda">Só consulta</span>
        )}
      </span>
    </li>
  );
}

function FormDoc({ prod, aoFechar }: { prod: Produto; aoFechar: () => void }) {
  const { acao, avisar, agora } = useCentral();
  const [tipo, setTipo] = useState<TipoDoc | ''>('');
  const [arq, setArq] = useState<Arq[]>([]);
  const [paises, setPaises] = useState<string[]>([]);
  const [validade, setValidade] = useState('');
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const vencida = validade !== '' && (fimDoDiaCampo(validade) ?? Infinity) < agora;

  async function salvar() {
    setErro('');
    if (!tipo) return setErro('Escolha o tipo de documento.');
    if (!arq[0]) return setErro('Anexe o arquivo.');
    if (tipo === 'clv' && paises.length === 0) return setErro('Informe o país do certificado de livre venda.');
    setEnviando(true);
    try {
      const r = (await acao('anexarDocProduto', { key: prod.key, tipo, arquivo: arq[0].id, paises, validade, obs })) as { n: number };
      avisar(`${DOCS_PRODUTO[tipo].nome}: versão ${r.n} anexada.`);
      aoFechar();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="cartao" style={{ marginTop: 10 }}>
      <div className="campo">
        <label htmlFor="doc-tipo">Tipo de documento (obrigatório)</label>
        <select id="doc-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDoc)}>
          <option value="">Escolha…</option>
          {DOCS_LISTA.map((t) => (
            <option key={t} value={t}>
              {DOCS_PRODUTO[t].nome}
            </option>
          ))}
        </select>
        {tipo && <span className="ajuda">{DOCS_PRODUTO[tipo].ajuda} Um novo do mesmo tipo{DOCS_PRODUTO[tipo].porPais ? ' e dos mesmos países' : ''} substitui o anterior.</span>}
      </div>
      {tipo && DOCS_PRODUTO[tipo].porPais && <SelecaoPaises valor={paises} aoMudar={setPaises} rotulo="Países do certificado" obrigatorio />}
      <EnviarArquivos rotulo="Arquivo (obrigatório)" multiplo={false} valor={arq} aoMudar={setArq} />
      <div className="campo">
        <label htmlFor="doc-validade">Validade{tipo === 'clv' ? ' (recomendada)' : ' (opcional)'}</label>
        <input id="doc-validade" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
        {vencida && <span className="erro-campo">Esta data já passou: o documento vai aparecer como vencido.</span>}
      </div>
      <div className="campo">
        <label htmlFor="doc-obs">Observação (opcional)</label>
        <input id="doc-obs" type="text" maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} />
      </div>
      <Erro msg={erro} />
      <div className="linha">
        <button className="btn btn-primario" onClick={salvar} disabled={enviando}>
          {enviando ? 'Anexando…' : 'Anexar'}
        </button>
        <button className="btn" onClick={aoFechar}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
