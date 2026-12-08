'use client';

import { useMemo, useState } from 'react';
import { encadear, prazoDaEtapa } from '@/lib/prazos';
import { dataCampoParaMs, descreverPrazo, diasCorridosEntre, diasUteisEntre, fmtData } from '@/lib/tempo';
import { chaveProduto, ETAPAS, montarPlano, PECAS, PECAS_FORMULARIO, PRIORIDADES, PRIORIDADES_ORDEM, type Arq, type Peca, type Prioridade } from '@/lib/tipos';
import { EnviarArquivos, Erro, SelecaoPaises, useCentral } from './ui';

export function NovaSolicitacao({ aoCriar }: { aoCriar: (id: string) => void }) {
  const { estado, agora, acao, avisar } = useCentral();
  const [produto, setProduto] = useState('');
  const [volumetria, setVolumetria] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [paises, setPaises] = useState<string[]>([]);
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [exportacao, setExportacao] = useState<boolean | null>(null);
  const [embarque, setEmbarque] = useState('');
  const [prioridade, setPrioridade] = useState<Prioridade>('media');
  const [prioridadeTocada, setPrioridadeTocada] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [anexos, setAnexos] = useState<Arq[]>([]);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const existente = useMemo(() => {
    const k = chaveProduto(produto);
    return k ? estado.produtos.find((p) => p.key === k) : undefined;
  }, [produto, estado.produtos]);
  const podeExportar = pecas.includes('rotulo') || pecas.includes('etiqueta');
  const ehExportacao = podeExportar && exportacao === true;
  const prio: Prioridade = ehExportacao && !prioridadeTocada ? 'alta' : prioridade;

  const plano = montarPlano(pecas.length ? pecas : ['arte']);
  const previsao = encadear(estado.config, plano, prio, agora);
  const embarqueMs = embarque ? dataCampoParaMs(embarque) : null;
  const passaDoEmbarque = ehExportacao && embarqueMs !== null && previsao > embarqueMs;

  function alternarPeca(x: Peca) {
    setPecas((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (!produto.trim()) return setErro('Informe o nome do produto.');
    if (!(Number(volumetria.replace(',', '.')) > 0)) return setErro('Informe a volumetria em ml.');
    if (!pecas.length) return setErro('Escolha pelo menos uma peça.');
    if (podeExportar && exportacao === null) return setErro('Responda se é para exportação.');
    if (ehExportacao && !paises.length) return setErro('Para exportação, informe o país.');
    if (ehExportacao && !embarque) return setErro('Para exportação, informe a data de embarque.');
    setEnviando(true);
    try {
      const r = await acao<{ id: string; codigo: string }>('criarPedido', {
        produto,
        volumetria: Number(volumetria.replace(',', '.')),
        quantidade: quantidade === '' ? null : Number(quantidade),
        paises,
        pecas,
        exportacao: ehExportacao,
        embarque: ehExportacao ? embarque : null,
        prioridade: prio,
        descricao,
        anexos: anexos.map((a) => a.id),
      });
      avisar(`Solicitação ${r.codigo} aberta.`);
      aoCriar(r.id);
    } catch (err) {
      setErro((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="cartao" style={{ maxWidth: 900 }} noValidate>
      <h1>Nova solicitação</h1>
      <p className="ajuda">Para mudar uma arte que já está na galeria, use “Alteração da arte” na tela do produto.</p>

      <div className="grade-2">
        <div className="campo">
          <label htmlFor="n-produto">Nome do produto (obrigatório)</label>
          <input id="n-produto" type="text" value={produto} onChange={(e) => setProduto(e.target.value)} required aria-describedby="n-produto-ajuda" />
          <small id="n-produto-ajuda" aria-live="polite">
            {existente
              ? `Este produto já está na galeria (${existente.nome}). A ficha técnica atual dele vem preenchida para o Marketing.`
              : ' '}
          </small>
        </div>
        <div className="campo">
          <label htmlFor="n-vol">Volumetria em ml (obrigatório)</label>
          <input id="n-vol" type="text" inputMode="decimal" value={volumetria} onChange={(e) => setVolumetria(e.target.value)} placeholder="Ex.: 250 ou 7,5" />
        </div>
        <div className="campo">
          <label htmlFor="n-qtd">Quantidade em unidades (opcional)</label>
          <input id="n-qtd" type="number" min={0} step={1} value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
        </div>
      </div>

      <fieldset>
        <legend>Peças (pelo menos uma)</legend>
        <div className="opcoes">
          {PECAS_FORMULARIO.map((x) => (
            <label key={x}>
              <input type="checkbox" checked={pecas.includes(x)} onChange={() => alternarPeca(x)} /> {PECAS[x]}
            </label>
          ))}
        </div>
      </fieldset>

      {podeExportar && (
        <fieldset>
          <legend>É para exportação?</legend>
          <div className="opcoes">
            <label>
              <input type="radio" name="exp" checked={exportacao === true} onChange={() => setExportacao(true)} /> Sim
            </label>
            <label>
              <input type="radio" name="exp" checked={exportacao === false} onChange={() => setExportacao(false)} /> Não
            </label>
          </div>
          {ehExportacao && <small className="ajuda">País e data de embarque passam a ser obrigatórios, e a fila é ordenada pela data de embarque.</small>}
        </fieldset>
      )}

      <div className="grade-2">
        <SelecaoPaises valor={paises} aoMudar={setPaises} obrigatorio={ehExportacao} />
        {ehExportacao && (
          <div className="campo">
            <label htmlFor="n-emb">Data de embarque (obrigatório)</label>
            <input id="n-emb" type="date" value={embarque} onChange={(e) => setEmbarque(e.target.value)} />
          </div>
        )}
      </div>

      <fieldset>
        <legend>Prioridade</legend>
        <div className="opcoes">
          {PRIORIDADES_ORDEM.map((x) => (
            <label key={x}>
              <input
                type="radio"
                name="prio"
                checked={prio === x}
                onChange={() => {
                  setPrioridade(x);
                  setPrioridadeTocada(true);
                }}
              />
              <span className={`luz luz-${x}`} style={{ width: 12, height: 12 }} aria-hidden="true" /> {PRIORIDADES[x]}
            </label>
          ))}
        </div>
        {ehExportacao && !prioridadeTocada && <small className="ajuda">Sugerida alta por ser exportação.</small>}
      </fieldset>

      <div className="campo">
        <label htmlFor="n-desc">Descreva a solicitação</label>
        <small>Criação ou alteração: o que precisa, referências, prazos especiais.</small>
        <textarea id="n-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>

      <EnviarArquivos rotulo="Anexos" valor={anexos} aoMudar={setAnexos} />

      <div className={`alerta ${passaDoEmbarque ? 'alerta-erro' : 'alerta-info'}`} aria-live="polite">
        <strong>Estimativa (sem ajustes): conclusão em {fmtData(previsao)}</strong> · {diasCorridosEntre(agora, previsao)} dias corridos,{' '}
        {diasUteisEntre(agora, previsao)} dias úteis.
        <div className="ajuda" style={{ color: 'inherit' }}>
          {plano
            .filter((e) => e !== 'concluido')
            .map((e) => `${ETAPAS[e].nome}: ${descreverPrazo(prazoDaEtapa(estado.config, e, prio)!)}`)
            .join(' · ')}
        </div>
        {passaDoEmbarque && <div>Atenção: a previsão passa da data de embarque.</div>}
      </div>

      <Erro msg={erro} />
      <button className="btn btn-primario" type="submit" disabled={enviando}>
        {enviando ? 'Enviando…' : 'Abrir solicitação'}
      </button>
    </form>
  );
}
