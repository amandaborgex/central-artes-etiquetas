'use client';

import { resumoIdiomas } from '@/lib/idiomas';
import { useState } from 'react';
import { valorTexto } from '@/lib/ficha';
import { faltandoNaParte, preArteEditavel, situacaoPreArte, type CampoPreArte, type SecaoPreArte } from '@/lib/prearte';
import { fmtDataHora } from '@/lib/tempo';
import type { Campos, Pedido } from '@/lib/tipos';
import { Erro, useCentral } from './ui';

/** Pré-arte: formulário com uma parte por setor. Cada setor edita só a sua. */
export function PreArtePedido({ p }: { p: Pedido }) {
  const { estado } = useCentral();
  const sit = situacaoPreArte(p);
  const editavel = preArteEditavel(p);
  const completas = sit.filter((s) => s.completa).length;
  const temAlguma = sit.some((s) => s.atual);
  // Alteração de arte começa na criação, sem pré-arte: só mostra se houver algo ou se estiver na pré-arte (solicitações antigas).
  if (p.alteracao && !temAlguma && !editavel) return null;

  return (
    <section className="secao" aria-labelledby={`pa-${p.id}`}>
      <div className="linha entre">
        <h3 id={`pa-${p.id}`} style={{ margin: 0 }}>
          Pré-arte
        </h3>
        <span className={`chip ${completas === sit.length ? 'chip-baixa' : 'chip-media'}`}>
          {completas} de {sit.length} setores completos
        </span>
      </div>
      <p className="ajuda">
        Cada setor preenche o que é de sua responsabilidade, para a arte sair certa e sem ajustes. O Marketing só envia ao Regulatório com todas as partes completas.
        {!editavel && ' A pré-arte está travada: a arte já chegou ou a solicitação passou das etapas de pré-arte.'}
      </p>
      {sit.map((s) => (
        <ParteSetor key={s.secao.setor} p={p} secao={s.secao} minha={estado.user.setor === s.secao.setor} editavel={editavel} />
      ))}
    </section>
  );
}

function ParteSetor({ p, secao, minha, editavel }: { p: Pedido; secao: SecaoPreArte; minha: boolean; editavel: boolean }) {
  const { acao, avisar } = useCentral();
  const versoes = p.preArte?.[secao.setor] ?? [];
  const atual = versoes.at(-1) ?? null;
  const faltam = faltandoNaParte(secao, atual?.campos);
  const [editando, setEditando] = useState(false);
  const [campos, setCampos] = useState<Campos>({});
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const podeEditar = minha && editavel;

  function abrir() {
    const c: Campos = { ...(atual?.campos ?? {}) };
    // O Comercial já começa com os idiomas do cadastro por país (pode mudar).
    if (secao.setor === 'comercial' && !c.idiomas && p.idiomasEtiqueta?.length) c.idiomas = resumoIdiomas(p.idiomasEtiqueta).join(', ');
    setCampos(c);
    setErro('');
    setEditando(true);
  }
  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      const r = await acao<{ v: number; faltam: string[] }>('salvarPreArte', { id: p.id, campos });
      avisar(r.faltam.length ? `Parte salva (versão ${r.v}). Ainda falta: ${r.faltam.join(', ')}.` : `Parte do ${secao.titulo} completa (versão ${r.v}).`);
      setEditando(false);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  const situacao = !atual ? (
    <span className="chip chip-alta">Pendente</span>
  ) : faltam.length ? (
    <span className="chip chip-media">Incompleta</span>
  ) : (
    <span className="chip chip-baixa">Completa</span>
  );

  return (
    <div className="cartao" style={{ marginTop: 10, borderLeft: minha ? '4px solid var(--marinho-700)' : undefined }}>
      <div className="linha entre">
        <span>
          <strong>{secao.titulo}</strong> {situacao} {minha && <span className="ajuda" style={{ display: 'inline' }}>· sua parte</span>}
        </span>
        {podeEditar && !editando && (
          <button className="btn btn-peq btn-primario" onClick={abrir}>
            {atual ? 'Editar a minha parte' : 'Preencher a minha parte'}
          </button>
        )}
      </div>
      <p className="ajuda" style={{ margin: '2px 0 6px' }}>
        {secao.ajuda}
        {atual && ` Versão ${atual.v} · ${atual.nome} · ${fmtDataHora(atual.em)}.`}
        {atual && faltam.length > 0 && ` Falta: ${faltam.join(', ')}.`}
      </p>

      {editando ? (
        <div>
          <div className="grade-2">
            {secao.campos.map((c) => (
              <Entrada key={c.k} c={c} id={`pa-${p.id}-${c.k}`} v={campos[c.k]} muda={(v) => setCampos({ ...campos, [c.k]: v })} />
            ))}
          </div>
          <Erro msg={erro} />
          <div className="linha">
            <button className="btn btn-primario" onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar a minha parte'}
            </button>
            <button className="btn" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : atual ? (
        <dl className="dados">
          {secao.campos.map((c) => (
            <div key={c.k}>
              <dt>{c.rotulo}</dt>
              <dd style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{valorTexto(c, atual.campos[c.k]) || '—'}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="ajuda" style={{ margin: 0 }}>
          {minha ? (editavel ? 'Ainda não preenchida. Clique em "Preencher a minha parte".' : 'Não foi preenchida.') : `Aguardando ${secao.titulo}.`}
        </p>
      )}
    </div>
  );
}

function Entrada({ c, id, v, muda }: { c: CampoPreArte; id: string; v: Campos[string] | undefined; muda: (v: string | string[]) => void }) {
  const rotulo = `${c.rotulo}${c.obrigatorio ? ' (obrigatório)' : ''}`;
  if (c.tipo === 'multi') {
    const lista = Array.isArray(v) ? v : [];
    return (
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 0.8rem', gridColumn: '1 / -1' }}>
        <legend style={{ fontSize: '0.9rem', padding: 0 }}>{rotulo}</legend>
        <div className="opcoes">
          {c.opcoes!.map((o) => (
            <label key={o}>
              <input type="checkbox" checked={lista.includes(o)} onChange={() => muda(lista.includes(o) ? lista.filter((x) => x !== o) : [...lista, o])} /> {o}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (c.tipo === 'simnao')
    return (
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 0.8rem' }}>
        <legend style={{ fontSize: '0.9rem', padding: 0 }}>{rotulo}</legend>
        <div className="opcoes">
          {(
            [
              ['sim', 'Sim'],
              ['nao', 'Não'],
            ] as const
          ).map(([val, r]) => (
            <label key={val}>
              <input type="radio" name={id} checked={v === val} onChange={() => muda(val)} /> {r}
            </label>
          ))}
        </div>
      </fieldset>
    );
  return (
    <div className="campo" style={c.tipo === 'longo' ? { gridColumn: '1 / -1' } : undefined}>
      <label htmlFor={id}>{rotulo}</label>
      {c.tipo === 'longo' ? (
        <textarea id={id} rows={3} value={typeof v === 'string' ? v : ''} onChange={(e) => muda(e.target.value)} />
      ) : (
        <input id={id} type="text" value={typeof v === 'string' ? v : ''} onChange={(e) => muda(e.target.value)} />
      )}
    </div>
  );
}
