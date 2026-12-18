'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ConsultaErp } from '@/lib/erp';
import { encadear, prazoDaEtapa, prioridadePorData } from '@/lib/prazos';
import { dataCampoParaMs, descreverPrazo, diasCorridosEntre, diasUteisEntre, fmtData } from '@/lib/tempo';
import { ETAPAS, montarPlano, PECAS, PECAS_FORMULARIO, PRIORIDADES, PRIORIDADES_ORDEM, type Arq, type Peca, type Prioridade } from '@/lib/tipos';
import { idiomasDosPaises } from '@/lib/idiomas';
import { QuadroIdiomas } from './idiomas';
import { CampoProduto } from './produto-campo';
import { noCatalogo } from '@/lib/produtos';
import { AvisoForaLeadTime, ChipPrioridade, EnviarArquivos, Erro, SelecaoPaises, useCentral } from './ui';

export function NovaSolicitacao({ aoCriar }: { aoCriar: (id: string) => void }) {
  const { estado, agora, acao, avisar } = useCentral();
  const [produto, setProduto] = useState('');
  const [produtoNovo, setProdutoNovo] = useState(false);
  const [volumetria, setVolumetria] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [paises, setPaises] = useState<string[]>([]);
  const [pecas, setPecas] = useState<Peca[]>([]);
  const [exportacao, setExportacao] = useState<boolean | null>(null);
  const [embarque, setEmbarque] = useState('');
  const [dataDesejada, setDataDesejada] = useState('');
  const [descricao, setDescricao] = useState('');
  const [anexos, setAnexos] = useState<Arq[]>([]);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const noCadastro = useMemo(() => noCatalogo(estado.catalogo, produto), [produto, estado.catalogo]);
  // Volumetria do ERP (simulado por enquanto): vem preenchida ao escolher o produto da lista.
  const [erp, setErp] = useState<ConsultaErp | null>(null);
  const [buscandoErp, setBuscandoErp] = useState(false);
  const [volDoErp, setVolDoErp] = useState(false);
  const chaveErp = noCadastro && !produtoNovo ? noCadastro.key : null;
  useEffect(() => {
    let vivo = true;
    setErp(null);
    if (!chaveErp) {
      if (volDoErp) {
        setVolumetria('');
        setVolDoErp(false);
      }
      return;
    }
    setBuscandoErp(true);
    acao<ConsultaErp>('consultarErp', { produto })
      .then((r) => {
        if (!vivo) return;
        setErp(r);
        if (r.encontrado && r.volumetria !== null && (volumetria === '' || volDoErp)) {
          setVolumetria(String(r.volumetria).replace('.', ','));
          setVolDoErp(true);
        }
      })
      .catch(() => vivo && setErp({ encontrado: false, fonte: 'ERP', motivo: 'Não foi possível consultar o ERP agora. Preencha à mão.' }))
      .finally(() => vivo && setBuscandoErp(false));
    return () => {
      vivo = false;
    };
    // Só quando o produto escolhido muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveErp]);
  const volNum = Number(volumetria.replace(',', '.'));
  const difereDoErp = erp?.encontrado && erp.volumetria !== null && volumetria !== '' && volNum !== erp.volumetria;
  const podeExportar = pecas.includes('rotulo') || pecas.includes('etiqueta');
  const ehExportacao = podeExportar && exportacao === true;
  const plano = montarPlano(pecas.length ? pecas : ['arte']);
  const embarqueMs = ehExportacao && embarque ? dataCampoParaMs(embarque) : null;
  const desejadaMs = dataDesejada ? dataCampoParaMs(dataDesejada) : null;
  // Mesma regra do servidor: a prioridade sai da data desejada (ou do embarque, se vier antes).
  const alvo = desejadaMs === null ? null : embarqueMs !== null ? Math.min(desejadaMs, embarqueMs) : desejadaMs;
  const calc = alvo === null ? null : prioridadePorData(estado.config, plano, agora, alvo);
  const prio: Prioridade | null = calc?.prioridade ?? null;
  const previsao = prio ? encadear(estado.config, plano, prio, agora) : null;
  const passaDoEmbarque = ehExportacao && embarqueMs !== null && previsao !== null && previsao > embarqueMs;
  const desejadaNoPassado = desejadaMs !== null && desejadaMs < agora;

  function alternarPeca(x: Peca) {
    setPecas((l) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]));
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    if (!produto.trim()) return setErro('Escolha o produto na lista ou use “Adicionar novo produto”.');
    if (!noCadastro && !produtoNovo) return setErro('Escolha o produto na lista ou use “Adicionar novo produto”.');
    if (!(Number(volumetria.replace(',', '.')) > 0)) return setErro('Informe a volumetria em ml.');
    if (!pecas.length) return setErro('Escolha pelo menos uma peça.');
    if (podeExportar && exportacao === null) return setErro('Responda se é para exportação.');
    if (ehExportacao && !paises.length) return setErro('Para exportação, informe o país.');
    if (ehExportacao && !embarque) return setErro('Para exportação, informe a data de embarque.');
    if (!dataDesejada) return setErro('Informe a data limite para todo o processo.');
    if (desejadaNoPassado) return setErro('A data limite não pode estar no passado.');
    setEnviando(true);
    try {
      const r = await acao<{
        id: string;
        codigo: string;
        prioridade: Prioridade;
      }>('criarPedido', {
        produto,
        produtoNovo: !noCadastro && produtoNovo,
        volumetria: Number(volumetria.replace(',', '.')),
        quantidade: quantidade === '' ? null : Number(quantidade),
        paises,
        pecas,
        exportacao: ehExportacao,
        embarque: ehExportacao ? embarque : null,
        dataDesejada,
        descricao,
        anexos: anexos.map((a) => a.id),
      });
      avisar(`Solicitação ${r.codigo} aberta com ${PRIORIDADES[r.prioridade].toLowerCase()}.`);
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

      <CampoProduto valor={produto} aoMudar={setProduto} novo={produtoNovo} aoMudarNovo={setProdutoNovo} />
      <div className="grade-2">
        <div className="campo">
          <label htmlFor="n-vol">Volumetria em ml ou g (obrigatório)</label>
          <input
            id="n-vol"
            type="text"
            inputMode="decimal"
            value={volumetria}
            onChange={(e) => {
              setVolumetria(e.target.value);
              setVolDoErp(false);
            }}
            placeholder={buscandoErp ? 'Buscando no ERP…' : 'Ex.: 250 ou 7,5'}
            aria-describedby="n-vol-erp"
          />
          <div id="n-vol-erp" aria-live="polite">
            {buscandoErp && <small>Buscando a volumetria no ERP…</small>}
            {!buscandoErp && erp?.encontrado && erp.volumetria !== null && !difereDoErp && (
              <small>
                <span className="chip">{erp.fonte}</span> {String(erp.volumetria).replace('.', ',')} {erp.unidade} · código {erp.codigo}
              </small>
            )}
            {!buscandoErp && difereDoErp && erp?.encontrado && (
              <div className="alerta alerta-aviso" style={{ marginTop: 6 }}>
                Diferente do {erp.fonte}: {String(erp.volumetria).replace('.', ',')} {erp.unidade}. Confira antes de enviar; a diferença fica registrada no histórico.{' '}
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setVolumetria(String(erp.volumetria).replace('.', ','));
                    setVolDoErp(true);
                  }}
                >
                  Usar a do ERP
                </button>
              </div>
            )}
            {!buscandoErp && erp?.encontrado && erp.volumetria === null && <small>O {erp.fonte} não tem a volumetria deste produto. Preencha à mão.</small>}
            {!buscandoErp && erp && !erp.encontrado && <small>{erp.motivo} Preencha à mão.</small>}
          </div>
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
      <QuadroIdiomas itens={idiomasDosPaises(estado.idiomas, paises)} titulo="A etiqueta precisa sair em" />

      <div className="campo" style={{ maxWidth: 360 }}>
        <label htmlFor="n-desejada">Data limite para todo o processo (obrigatória)</label>
        <small id="n-desejada-ajuda">Até quando tudo precisa estar pronto, da criação das peças à liberação final. A prioridade é calculada a partir desta data.</small>
        <input id="n-desejada" type="date" value={dataDesejada} onChange={(e) => setDataDesejada(e.target.value)} aria-describedby="n-desejada-ajuda" />
        {desejadaNoPassado && <div className="erro-campo">A data não pode estar no passado.</div>}
      </div>
      {calc && !calc.atende && !desejadaNoPassado && <AvisoForaLeadTime previsaoAlta={calc.previsoes.alta} agora={agora} />}

      <div className="cartao" style={{ boxShadow: 'none', marginBottom: '0.85rem' }} aria-live="polite">
        <strong>Prioridade:</strong>{' '}
        {prio && calc && !desejadaNoPassado ? (
          <>
            <ChipPrioridade prio={prio} />
            <div className="ajuda" style={{ marginTop: 6 }}>
              {calc.atende
                ? prio === 'baixa'
                  ? 'A data dá folga: segue os prazos normais.'
                  : `Com prioridade ${prio === 'media' ? 'média' : 'alta'} o processo termina a tempo; com uma prioridade menor, não.`
                : 'A data está fora do lead time: a solicitação abre como alta.'}
              {embarqueMs !== null && desejadaMs !== null && embarqueMs < desejadaMs && ' O embarque vem antes da data limite e foi usado no lugar dela.'}
            </div>
            <div className="ajuda">
              Previsão por prioridade: {PRIORIDADES_ORDEM.map((x) => `${PRIORIDADES[x].replace('Prioridade ', '')} ${fmtData(calc.previsoes[x])}`).join(' · ')}
            </div>
          </>
        ) : (
          <span className="ajuda" style={{ display: 'inline' }}>
            informe a data limite para calcular.
          </span>
        )}
      </div>

      <div className="campo">
        <label htmlFor="n-desc">Descreva a solicitação</label>
        <small>Criação ou alteração: o que precisa, referências, prazos especiais.</small>
        <textarea id="n-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>

      <EnviarArquivos rotulo="Anexos" valor={anexos} aoMudar={setAnexos} />

      {prio && previsao !== null && !desejadaNoPassado && (
        <div className={`alerta ${passaDoEmbarque || (calc && !calc.atende) ? 'alerta-erro' : 'alerta-info'}`} aria-live="polite">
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
      )}

      <Erro msg={erro} />
      <button className="btn btn-primario" type="submit" disabled={enviando}>
        {enviando ? 'Enviando…' : 'Abrir solicitação'}
      </button>
    </form>
  );
}
