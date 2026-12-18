'use client';

import { useEffect, useState } from 'react';
import { diferencasFicha, GRUPOS_FICHA, valorTexto, type MudancaFicha } from '@/lib/ficha';
import { fmtDataHora } from '@/lib/tempo';
import { ETAPAS, type Arq, type Campos, type FichaVersao, type Pedido } from '@/lib/tipos';
import { preArteInativa } from '@/lib/acesso-arquivo';
import { ListaArquivos } from './pedido';
import { EnviarArquivos, Erro, urlArquivo, useCentral } from './ui';

export function FichaTecnica({ p, aoVer }: { p: Pedido; aoVer: (a: Arq) => void }) {
  const { estado, acao, avisar } = useCentral();
  const atual = p.fichas.at(-1) ?? null;
  const podeEditar = estado.user.setor === 'marketing' && p.etapa !== 'concluido';
  const [editando, setEditando] = useState(false);
  const [campos, setCampos] = useState<Campos>({});
  const [anexos, setAnexos] = useState<Arq[]>([]);
  const [img, setImg] = useState<Arq[]>([]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (editando) return;
    setCampos(atual ? { ...atual.campos } : { ...(p.fichaBase ?? {}) });
    setAnexos(atual?.anexos ?? []);
    setImg(atual?.img ? [atual.img] : []);
  }, [atual, p.fichaBase, editando]);

  async function salvar() {
    setErro('');
    setSalvando(true);
    try {
      const r = await acao<{ v: number }>('salvarFicha', { id: p.id, campos, anexos: anexos.map((a) => a.id), img: img[0]?.id ?? null });
      avisar(`Ficha técnica salva: versão ${r.v}.`);
      setEditando(false);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="secao" aria-label="Ficha técnica">
      <div className="linha entre">
        <h3 style={{ margin: 0 }}>Ficha técnica</h3>
        <span className="linha">
          {atual && (
            <a className="btn btn-peq" href={`/api/ficha-pdf?pedido=${p.id}&v=${atual.v}`}>
              Baixar PDF da ficha com anexos
            </a>
          )}
          {podeEditar && !editando && (
            <button className="btn btn-peq btn-primario" onClick={() => setEditando(true)}>
              {atual ? 'Editar ficha' : 'Preencher ficha'}
            </button>
          )}
        </span>
      </div>
      <p className="quando">
        {atual ? `Versão ${atual.v} · ${fmtDataHora(atual.em)} · ${atual.nome} · Solicitação ${atual.pedido}` : `Ainda não salva · Solicitação ${p.codigo}`}
        {atual?.origem && <span className="chip" style={{ marginLeft: 8 }}>Preenchida pelo {atual.origem}</span>}
      </p>
      {!podeEditar && <p className="alerta alerta-info">Só o Marketing altera a ficha técnica.</p>}

      {editando ? (
        <FormFicha campos={campos} setCampos={setCampos} anexos={anexos} setAnexos={setAnexos} img={img} setImg={setImg}>
          <Erro msg={erro} />
          <div className="linha">
            <button className="btn btn-primario" onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar nova versão da ficha'}
            </button>
            <button className="btn" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </FormFicha>
      ) : atual ? (
        <FichaLeitura f={atual} aoVer={aoVer} />
      ) : (
        <p className="ajuda">
          {p.fichaBase && Object.keys(p.fichaBase).length > 2 ? 'Há uma ficha anterior do produto pronta para o Marketing revisar e salvar.' : 'O sistema de fichas não tem a ficha deste produto: o Marketing preenche aqui.'}
        </p>
      )}

      {p.fichas.length > 0 && <VersoesFicha fichas={p.fichas} />}
    </section>
  );
}

function FormFicha({
  campos,
  setCampos,
  anexos,
  setAnexos,
  img,
  setImg,
  children,
}: {
  campos: Campos;
  setCampos: (c: Campos) => void;
  anexos: Arq[];
  setAnexos: (a: Arq[]) => void;
  img: Arq[];
  setImg: (a: Arq[]) => void;
  children: React.ReactNode;
}) {
  const muda = (k: string, v: string | string[]) => setCampos({ ...campos, [k]: v });
  return (
    <div>
      {GRUPOS_FICHA.map((g) => (
        <fieldset key={g.id}>
          <legend>{g.titulo}</legend>
          <div className={g.campos.length > 1 ? 'grade-2' : ''}>
            {g.campos.map((c) => {
              const id = `ficha-${c.k}`;
              const v = campos[c.k];
              if (c.tipo === 'multi')
                return (
                  <fieldset key={c.k} style={{ border: 0, padding: 0, margin: '0 0 0.8rem' }}>
                    <legend style={{ fontSize: '0.9rem', padding: 0 }}>{c.rotulo}</legend>
                    <div className="opcoes">
                      {c.opcoes!.map((o) => {
                        const lista = Array.isArray(v) ? v : [];
                        return (
                          <label key={o}>
                            <input type="checkbox" checked={lista.includes(o)} onChange={() => muda(c.k, lista.includes(o) ? lista.filter((x) => x !== o) : [...lista, o])} /> {o}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              if (c.tipo === 'simnao')
                return (
                  <fieldset key={c.k} style={{ border: 0, padding: 0, margin: '0 0 0.8rem' }}>
                    <legend style={{ fontSize: '0.9rem', padding: 0 }}>{c.rotulo}</legend>
                    <div className="opcoes">
                      {[
                        ['sim', 'Sim'],
                        ['nao', 'Não'],
                      ].map(([val, r]) => (
                        <label key={val}>
                          <input type="radio" name={id} checked={v === val} onChange={() => muda(c.k, val!)} /> {r}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                );
              return (
                <div className="campo" key={c.k} style={c.tipo === 'longo' ? { gridColumn: '1 / -1' } : undefined}>
                  <label htmlFor={id}>{c.rotulo}</label>
                  {c.tipo === 'longo' ? (
                    <textarea id={id} value={typeof v === 'string' ? v : ''} onChange={(e) => muda(c.k, e.target.value)} />
                  ) : (
                    <input id={id} type="text" value={typeof v === 'string' ? v : ''} onChange={(e) => muda(c.k, e.target.value)} />
                  )}
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}
      <fieldset>
        <legend>Anexos de referência e imagem 3D</legend>
        <EnviarArquivos rotulo="Anexos de referência" ajuda="Esboço, referência, texto…" valor={anexos} aoMudar={setAnexos} />
        <EnviarArquivos rotulo="Imagem 3D" multiplo={false} aceita="image/*" valor={img} aoMudar={setImg} />
      </fieldset>
      {children}
    </div>
  );
}

export function FichaLeitura({ f, aoVer }: { f: FichaVersao; aoVer: (a: Arq) => void }) {
  const { estado } = useCentral();
  return (
    <div>
      {GRUPOS_FICHA.map((g) => (
        <div key={g.id} style={{ marginBottom: 10 }}>
          <h4>{g.titulo}</h4>
          <div className="dados">
            {g.campos.map((c) => (
              <div key={c.k} style={c.tipo === 'longo' ? { gridColumn: '1 / -1' } : undefined}>
                <span>{c.rotulo}</span>
                <div style={{ whiteSpace: 'pre-wrap' }}>{valorTexto(c, f.campos[c.k]) || '—'}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
      {f.anexos.length > 0 && (
        <ListaArquivos
          titulo="Anexos de referência"
          arqs={f.anexos}
          aoVer={aoVer}
          inativos={new Set(f.anexos.filter((a) => preArteInativa(estado.pedidos, estado.produtos, a.id)).map((a) => a.id))}
          motivo="A arte já chegou: os anexos de referência ficam só para consulta na tela."
        />
      )}
      {f.img && (
        <>
          <h4>Imagem 3D</h4>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urlArquivo(f.img)} alt={`Imagem 3D: ${f.img.nome}`} style={{ maxWidth: 260, maxHeight: 260, border: '1px solid var(--borda)', borderRadius: 8 }} />
        </>
      )}
    </div>
  );
}

export function Mudancas({ l }: { l: MudancaFicha[] }) {
  if (!l.length) return <p className="ajuda">Sem mudanças.</p>;
  return (
    <ul style={{ margin: '0.3rem 0', paddingLeft: '1.2rem' }}>
      {l.map((m, i) => (
        <li key={i}>
          {m.tipo === 'campo' ? (
            <>
              <strong>{m.rotulo}</strong> <span className="quando">({m.grupo})</span>: {m.antes ? <span className="antes">{m.antes}</span> : <em>vazio</em>} →{' '}
              {m.depois ? <span className="depois">{m.depois}</span> : <em>vazio</em>}
            </>
          ) : m.tipo === 'anexo' ? (
            <>
              Anexo {m.acao === 'incluido' ? 'incluído' : 'removido'}: <span className={m.acao === 'incluido' ? 'depois' : 'antes'}>{m.nome}</span>
            </>
          ) : (
            <>
              <strong>Imagem 3D</strong>: {m.antes ? <span className="antes">{m.antes}</span> : <em>nenhuma</em>} → {m.depois ? <span className="depois">{m.depois}</span> : <em>nenhuma</em>}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function VersoesFicha({ fichas }: { fichas: FichaVersao[] }) {
  return (
    <details style={{ marginTop: 10 }}>
      <summary>Versões da ficha ({fichas.length}) e o que mudou</summary>
      <ul className="lista-simples">
        {[...fichas].reverse().map((f) => {
          const i = fichas.indexOf(f);
          const antes = i > 0 ? fichas[i - 1]! : null;
          return (
            <li key={f.v}>
              <strong>Versão {f.v}</strong>{' '}
              <span className="quando">
                {fmtDataHora(f.em)} · {f.nome}
                {f.etapa ? ` · ${ETAPAS[f.etapa].nome}` : ''}
                {f.pedido ? ` · ${f.pedido}` : ''}
              </span>
              <Mudancas l={diferencasFicha(antes, f)} />
            </li>
          );
        })}
      </ul>
    </details>
  );
}
