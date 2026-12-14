'use client';

import { useId, useState } from 'react';
import { IDIOMAS_SUGERIDOS, idiomasDosPaises, podeEditarIdiomas, type IdiomaPedido, type RequisitoPais } from '@/lib/idiomas';
import type { Pedido } from '@/lib/tipos';
import { fmtDataHora } from '@/lib/tempo';
import { Erro, useCentral } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Tela "Idiomas por país": consulta para todos; cadastro para Regulatório, Marketing e PMO. */
export function IdiomasPorPais() {
  const { estado } = useCentral();
  const cad = estado.idiomas;
  const pode = podeEditarIdiomas(estado.user.setor);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<RequisitoPais | 'novo' | null>(null);
  const linhas = cad.linhas.filter((l) => !busca || norm(`${l.pais} ${l.idiomas.join(' ')}`).includes(norm(busca)));
  const mudancas = [...cad.mudancas].reverse().slice(0, 30);
  const descr = (x: { idiomas: string[]; obs: string } | null) => (x ? x.idiomas.join(', ') || 'sem idioma' : 'fora do cadastro');

  return (
    <>
      <div className="linha entre" style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0 }}>Idiomas da etiqueta por país</h1>
        {pode && !editando && (
          <button className="btn btn-primario" onClick={() => setEditando('novo')}>
            Cadastrar país
          </button>
        )}
      </div>
      <p className="quando">
        Em que idioma a etiqueta ou o rótulo precisa sair para cada país. Quando uma solicitação é aberta para um país, ela já mostra os idiomas daqui para o
        Marketing. {pode ? 'Você pode editar: Regulatório, Marketing e PMO mantêm este cadastro.' : 'Regulatório, Marketing e PMO mantêm este cadastro.'}
      </p>
      {editando && <FormIdioma linha={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
      <div className="campo" style={{ maxWidth: 360 }}>
        <label htmlFor="busca-idioma">Buscar país ou idioma</label>
        <input id="busca-idioma" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="tabela-rolagem">
        <table>
          <thead>
            <tr>
              <th>País</th>
              <th>Idiomas da etiqueta</th>
              <th>Observação</th>
              <th>Última alteração</th>
              {pode && <th>Ações</th>}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.pais}>
                <th scope="row">{l.pais}</th>
                <td>{l.idiomas.length ? l.idiomas.join(', ') : <span className="chip chip-alerta">A confirmar</span>}</td>
                <td>{l.obs || '—'}</td>
                <td>{l.em ? `${fmtDataHora(l.em)} · ${l.nome}` : 'Planilha de exportação'}</td>
                {pode && (
                  <td>
                    <button className="btn btn-peq" onClick={() => setEditando(l)} aria-label={`Editar ${l.pais}`}>
                      Editar
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {!linhas.length && (
              <tr>
                <td colSpan={pode ? 5 : 4}>Nenhum país encontrado.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="ajuda">País que não está aqui sai na solicitação como “sem idioma cadastrado”: confirme com o Regulatório antes de criar a arte.</p>

      <section className="secao" style={{ marginTop: 20 }}>
        <h3>Histórico de mudanças</h3>
        {mudancas.length === 0 ? (
          <p className="ajuda">Nenhuma mudança desde a carga da planilha.</p>
        ) : (
          <ul className="lista-simples">
            {mudancas.map((m, i) => (
              <li key={i}>
                <strong>{m.pais}</strong>: {descr(m.antes)} → {descr(m.depois)}{' '}
                <span className="quando">
                  · {fmtDataHora(m.em)} · {m.nome}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function FormIdioma({ linha, aoFechar }: { linha: RequisitoPais | null; aoFechar: () => void }) {
  const { acao, avisar } = useCentral();
  const [pais, setPais] = useState(linha?.pais ?? '');
  const [idiomas, setIdiomas] = useState<string[]>(linha?.idiomas ?? []);
  const [outro, setOutro] = useState('');
  const [obs, setObs] = useState(linha?.obs ?? '');
  const [erro, setErro] = useState('');
  const id = useId();
  const opcoes = [...new Set([...IDIOMAS_SUGERIDOS, ...idiomas])];

  function alternar(x: string) {
    setIdiomas(idiomas.includes(x) ? idiomas.filter((y) => y !== x) : [...idiomas, x]);
  }
  async function salvar(remover = false) {
    setErro('');
    if (remover && !confirm(`Tirar ${linha?.pais} do cadastro? As solicitações já abertas guardam o que valia na abertura.`)) return;
    try {
      const extra = outro.trim();
      await acao('salvarIdioma', { pais, idiomas: extra ? [...idiomas, extra] : idiomas, obs, remover });
      avisar(remover ? `${pais} saiu do cadastro.` : `Idiomas de ${pais} salvos. Valem para as solicitações abertas a partir de agora.`);
      aoFechar();
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <section className="secao" aria-label={linha ? `Editar ${linha.pais}` : 'Cadastrar país'}>
      <h3>{linha ? `Editar ${linha.pais}` : 'Cadastrar país'}</h3>
      {!linha && (
        <div className="campo" style={{ maxWidth: 360 }}>
          <label htmlFor={`${id}-p`}>País (obrigatório)</label>
          <input id={`${id}-p`} value={pais} maxLength={60} onChange={(e) => setPais(e.target.value)} />
        </div>
      )}
      <fieldset className="campo">
        <legend>Idiomas da etiqueta (obrigatório)</legend>
        <div className="linha">
          {opcoes.map((x) => (
            <label key={x} className="linha" style={{ gap: 4 }}>
              <input type="checkbox" checked={idiomas.includes(x)} onChange={() => alternar(x)} />
              {x}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="campo" style={{ maxWidth: 360 }}>
        <label htmlFor={`${id}-o`}>Outro idioma (opcional)</label>
        <input id={`${id}-o`} value={outro} maxLength={40} onChange={(e) => setOutro(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor={`${id}-b`}>Observação (opcional)</label>
        <textarea id={`${id}-b`} value={obs} maxLength={500} rows={2} onChange={(e) => setObs(e.target.value)} />
      </div>
      <div className="linha">
        <button className="btn btn-primario" onClick={() => salvar()}>
          Salvar
        </button>
        <button className="btn" onClick={aoFechar}>
          Cancelar
        </button>
        {linha && (
          <button className="btn" onClick={() => salvar(true)}>
            Tirar do cadastro
          </button>
        )}
      </div>
      <Erro msg={erro} />
    </section>
  );
}

/** Quadro com os idiomas que a etiqueta precisa ter, para os países escolhidos. */
export function QuadroIdiomas({ itens, titulo = 'Idiomas da etiqueta' }: { itens: IdiomaPedido[]; titulo?: string }) {
  if (!itens.length) return null;
  const sem = itens.filter((x) => !x.idiomas.length);
  return (
    <div className="alerta alerta-info" role="note" style={{ marginTop: 8 }}>
      <strong>{titulo}:</strong>
      <ul className="lista-simples" style={{ marginTop: 4 }}>
        {itens.map((x) => (
          <li key={x.pais}>
            {x.pais}: <strong>{x.idiomas.length ? x.idiomas.join(', ') : 'sem idioma cadastrado'}</strong>
            {x.obs ? <span className="quando"> · {x.obs}</span> : null}
          </li>
        ))}
      </ul>
      {sem.length > 0 && <div className="ajuda">Confirme com o Regulatório o idioma de {sem.map((x) => x.pais).join(', ')} e atualize em “Idiomas por país”.</div>}
    </div>
  );
}

/** Na solicitação: os idiomas guardados na abertura e, se o cadastro mudou depois, o que vale hoje. */
export function IdiomasDoPedido({ p }: { p: Pedido }) {
  const { estado } = useCentral();
  const guardado = p.idiomasEtiqueta ?? [];
  if (!guardado.length) return null;
  const hoje = idiomasDosPaises(estado.idiomas, p.paises);
  const mudou = !p.concluidoEm && hoje.some((h) => (guardado.find((g) => g.pais === h.pais)?.idiomas.join('|') ?? '') !== h.idiomas.join('|'));
  return (
    <>
      <QuadroIdiomas itens={guardado} titulo="A etiqueta precisa sair em (cadastro na abertura)" />
      {mudou && (
        <div className="alerta alerta-aviso" role="note" style={{ marginTop: 8 }}>
          O cadastro de idiomas mudou depois da abertura. Hoje vale: {hoje.map((h) => `${h.pais}: ${h.idiomas.join(', ') || 'sem idioma cadastrado'}`).join('; ')}. Confirme com o
          Regulatório qual seguir.
        </div>
      )}
    </>
  );
}
