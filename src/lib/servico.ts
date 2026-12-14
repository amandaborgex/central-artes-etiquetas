// Regras do processo MKT-FLX-001-01. Toda ação passa por aqui, no servidor, com o usuário
// resolvido pelo cadastro: as permissões valem aqui, não só na tela.
import { limparCampos } from './ficha';
import type { Correio, RegistroEmail, ResultadoEnvio } from './correio';
import { idiomasDosPaises, idiomasIniciais, ordenar as ordenarIdiomas, paisesDisponiveis, podeEditarIdiomas, type CadastroIdiomas, type IdiomaPedido } from './idiomas';
import { faltandoNaParte, limparParte, preArteEditavel, secaoDoSetor, SETORES_PREARTE, situacaoPreArte } from './prearte';
import { AVISO_IA, type Comparador } from './ia';
import { montarCatalogo, type ItemCatalogo } from './produtos';
import { erpPadrao, type ConsultaErp, type Erp } from './erp';
import { encadear, prazoDaEtapa, previsaoPedido, prazosIniciais, prioridadePorData } from './prazos';
import type { ArquivoMeta, Repo } from './repo';
import { aplicarPrazo, dataCampoParaMs, diaDe, fmtData, fmtDataCampo, fimDoDiaCampo, type Prazo } from './tempo';
import {
  chavePaises,
  chaveProduto,
  ETAPA_DA_NC,
  ETAPAS,
  ETAPAS_COM_PRAZO,
  GRAVIDADES,
  montarPlano,
  nomeSetor,

  PECAS,
  PECAS_FORMULARIO,
  PECAS_LISTA,
  PRIORIDADES,
  SETORES,
  type Arq,
  type Aviso,
  type Campos,
  type ConfigPrazos,
  type EtapaId,
  type FichaVersao,
  type Gravidade,
  type Peca,
  type Pedido,
  type Pessoa,
  type Prioridade,
  type Produto,
  type Setor,
  type Usuario,
  type Versao,
  DOCS_LISTA,
  DOCS_PRODUTO,
  SETORES_DOCS,
  SETORES_VEEM_DOCS,
  podeVerDocs,
  type DocProduto,
  type TipoDoc,
  DIAS_AVISO_VALIDADE,
  type FaseValidade,
} from './tipos';

export class ErroRegra extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export type Ctx = {
  repo: Repo;
  user: Usuario;
  agora: number;
  ia: Comparador;
  correio: Correio;
  novoId: () => string;
  /** ERP para os dados do produto. Sem ele, vale o simulado. */
  erp?: Erp;
};

// ---------- utilitários ----------

function texto(v: unknown, max = 5000): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function exigir(cond: unknown, msg: string, status = 400): asserts cond {
  if (!cond) throw new ErroRegra(msg, status);
}
function ehSetor(v: unknown): v is Setor {
  return typeof v === 'string' && v in SETORES;
}
function arq(m: ArquivoMeta): Arq {
  return { id: m.id, nome: m.nome, tipo: m.tipo, tamanho: m.tamanho };
}

export async function lerConfig(repo: Repo): Promise<ConfigPrazos> {
  return (await repo.get<ConfigPrazos>('config', 'prazos')) ?? prazosIniciais();
}

export async function lerIdiomas(repo: Repo): Promise<CadastroIdiomas> {
  return (await repo.get<CadastroIdiomas>('config', 'idiomas')) ?? idiomasIniciais();
}

/** Países válidos: os da lista fixa e os do cadastro de idiomas. */
async function paisesDe(ctx: Ctx, v: unknown): Promise<string[]> {
  if (!Array.isArray(v)) return [];
  const validos = paisesDisponiveis(await lerIdiomas(ctx.repo));
  return [...new Set(v.filter((x): x is string => typeof x === 'string' && validos.includes(x)))];
}

/** Guarda na solicitação os idiomas exigidos pelos países (como estavam no cadastro na abertura). */
async function registrarIdiomas(ctx: Ctx, p: Pedido) {
  if (!p.paises.length) return;
  const l: IdiomaPedido[] = idiomasDosPaises(await lerIdiomas(ctx.repo), p.paises);
  p.idiomasEtiqueta = l;
  const com = l.filter((x) => x.idiomas.length);
  const sem = l.filter((x) => !x.idiomas.length).map((x) => x.pais);
  hist(
    p,
    ctx,
    'Idiomas da etiqueta conforme o cadastro',
    [com.map((x) => `${x.pais}: ${x.idiomas.join(', ')}`).join('; '), sem.length ? `Sem idioma cadastrado: ${sem.join(', ')}.` : ''].filter(Boolean).join('. '),
  );
}

export function podeVerPedido(user: Usuario, p: Pedido): boolean {
  return user.setor !== null || p.criadoPor === user.email;
}

async function carregarPedido(ctx: Ctx, id: unknown): Promise<Pedido> {
  const p = typeof id === 'string' ? await ctx.repo.get<Pedido>('pedido', id) : null;
  // Pedido de outra pessoa, para quem não tem setor, responde igual a inexistente.
  exigir(p && podeVerPedido(ctx.user, p), 'Solicitação não encontrada.', 404);
  return p;
}

async function salvarPedido(ctx: Ctx, p: Pedido) {
  await ctx.repo.put('pedido', p.id, p);
}

/** Arquivos enviados: precisam existir; quem não tem setor só usa os que ele mesmo enviou. */
async function resolverArquivos(ctx: Ctx, ids: unknown): Promise<ArquivoMeta[]> {
  if (ids === undefined || ids === null) return [];
  exigir(Array.isArray(ids), 'Lista de anexos inválida.');
  const out: ArquivoMeta[] = [];
  for (const id of ids.slice(0, 50)) {
    const m = typeof id === 'string' ? await ctx.repo.get<ArquivoMeta>('arquivo', id) : null;
    exigir(m, 'Anexo não encontrado. Envie o arquivo de novo.');
    exigir(ctx.user.setor !== null || m.por === ctx.user.email, 'Anexo não encontrado. Envie o arquivo de novo.');
    out.push(m);
  }
  return out;
}
async function resolverArquivo(ctx: Ctx, id: unknown): Promise<ArquivoMeta> {
  const [m] = await resolverArquivos(ctx, [id]);
  exigir(m, 'Anexe o arquivo.');
  return m;
}

function hist(p: Pedido, ctx: Ctx, acao: string, obs?: string) {
  p.historico.push({ em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, acao, ...(obs ? { obs } : {}) });
}

/** Sai da etapa atual (grava o fim) e entra na nova (grava início, prazo, data limite e limite de resposta). */
function entrarEtapa(p: Pedido, etapa: EtapaId, ctx: Ctx, cfg: ConfigPrazos) {
  const aberto = p.etapas.at(-1);
  if (aberto && aberto.fim === null) aberto.fim = ctx.agora;
  p.etapa = etapa;
  p.etapaDesde = ctx.agora;
  p.assumidoPor = null;
  p.assumidoPorNome = null;
  p.assumidoEm = null;
  if (etapa === 'concluido') {
    p.prazoAte = null;
    p.prazoU = null;
    p.respostaAte = null;
    p.previsaoFim = null;
    p.concluidoEm = ctx.agora;
    return;
  }
  const prazo = prazoDaEtapa(cfg, etapa, p.prioridade) as Prazo;
  p.prazoU = prazo;
  p.prazoAte = aplicarPrazo(ctx.agora, prazo);
  p.respostaAte = aplicarPrazo(ctx.agora, cfg.etapas.resposta[p.prioridade]);
  p.etapas.push({
    etapa,
    inicio: ctx.agora,
    fim: null,
    prazo,
    prazoAte: p.prazoAte,
    respostaAte: p.respostaAte,
    assumidoEm: null,
    capa: null,
  });
  p.previsaoFim = previsaoPedido(cfg, p, ctx.agora);
}

function proximaEtapa(p: Pedido): EtapaId {
  const i = p.plano.indexOf(p.etapa);
  return p.plano[i + 1] ?? 'concluido';
}

/** Só o setor dono da etapa age nela. */
function exigirSetorDaEtapa(p: Pedido, ctx: Ctx, etapas: EtapaId[]) {
  exigir(p.etapa !== 'concluido', 'Esta solicitação já foi concluída.', 409);
  exigir(etapas.includes(p.etapa), `Esta ação não vale na etapa "${ETAPAS[p.etapa].nome}".`, 409);
  const dono = ETAPAS[p.etapa].setor;
  exigir(ctx.user.setor === dono, `Só ${nomeSetor(dono)} age na etapa "${ETAPAS[p.etapa].nome}".`, 403);
}

function exigirSetor(ctx: Ctx, setores: Setor[], msg: string) {
  exigir(ctx.user.setor && setores.includes(ctx.user.setor), msg, 403);
}

function codigoDoDia(agora: number): string {
  const d = diaDe(agora);
  return `MA-${String(d.y).slice(2)}${String(d.m + 1).padStart(2, '0')}${String(d.d).padStart(2, '0')}-`;
}
async function novoCodigo(ctx: Ctx): Promise<string> {
  const existentes = new Set((await ctx.repo.list<Pedido>('pedido')).map((p) => p.codigo));
  const base = codigoDoDia(ctx.agora);
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let s = '';
    for (let i = 0; i < 4; i++) s += letras[Math.floor(Math.random() * letras.length)];
    if (!existentes.has(base + s)) return base + s;
  }
}

async function carregarProduto(ctx: Ctx, key: string): Promise<Produto | null> {
  return ctx.repo.get<Produto>('produto', key);
}
function produtoNovo(key: string, nome: string): Produto {
  return { key, nome, versoes: [], fichas: [], comentarios: [], documentos: [] };
}

function fichaAtual(p: Pedido): FichaVersao | null {
  return p.fichas.at(-1) ?? null;
}

async function novoAviso(ctx: Ctx, a: Omit<Aviso, 'id' | 'em' | 'por' | 'nome' | 'dispensadoPor'>) {
  const aviso: Aviso = { id: ctx.novoId(), em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, dispensadoPor: [], ...a };
  await ctx.repo.put('aviso', aviso.id, aviso);
}

const TODOS_OS_SETORES: Setor[] = ['marketing', 'regulatorio', 'suprimentos', 'laboratorio', 'pmo', 'pcp', 'comercial'];

// ---------- comandos ----------

export async function criarPedido(ctx: Ctx, e: Record<string, unknown>) {
  const produto = texto(e.produto, 120);
  exigir(produto, 'Informe o nome do produto.');
  const volumetria = Number(e.volumetria);
  exigir(Number.isFinite(volumetria) && volumetria > 0, 'Informe a volumetria em ml.');
  let quantidade: number | null = null;
  if (e.quantidade !== undefined && e.quantidade !== null && e.quantidade !== '') {
    quantidade = Number(e.quantidade);
    exigir(Number.isInteger(quantidade) && quantidade >= 0, 'A quantidade deve ser um número inteiro de unidades.');
  }
  const paises = await paisesDe(ctx, e.paises);
  const pecas = Array.isArray(e.pecas) ? PECAS_FORMULARIO.filter((x) => (e.pecas as unknown[]).includes(x)) : [];
  exigir(pecas.length > 0, 'Escolha pelo menos uma peça.');
  const podeExportar = pecas.includes('rotulo') || pecas.includes('etiqueta');
  const exportacao = podeExportar && e.exportacao === true;
  let embarque: string | null = null;
  if (exportacao) {
    exigir(paises.length > 0, 'Para exportação, informe o país.');
    embarque = texto(e.embarque, 10);
    exigir(dataCampoParaMs(embarque) !== null, 'Para exportação, informe a data de embarque.');
  }
  const dataDesejada = texto(e.dataDesejada, 10);
  const alvoDesejado = dataCampoParaMs(dataDesejada);
  exigir(alvoDesejado !== null, 'Informe a data limite para todo o processo.');
  exigir(alvoDesejado >= ctx.agora, 'A data limite não pode estar no passado.');
  const descricao = texto(e.descricao);
  const anexos = (await resolverArquivos(ctx, e.anexos)).map(arq);

  const cfg = await lerConfig(ctx.repo);
  // A prioridade não é escolhida: sai da data desejada (e do embarque, quando for antes dela).
  const planoPrevisto = montarPlano(pecas);
  const embarqueMs = embarque ? dataCampoParaMs(embarque) : null;
  const alvo = embarqueMs !== null ? Math.min(alvoDesejado, embarqueMs) : alvoDesejado;
  const calc = prioridadePorData(cfg, planoPrevisto, ctx.agora, alvo);
  const prioridade = calc.prioridade;
  const key = chaveProduto(produto);
  exigir(key, 'Nome do produto inválido.');
  const existente = await carregarProduto(ctx, key);
  // O produto vem da lista (catálogo). Nome que não está nela só entra marcado como produto novo,
  // para o mesmo produto não ser cadastrado várias vezes (pedido da PO, 2026-12-14).
  const anterior = existente ? null : (await ctx.repo.list<Pedido>('pedido')).find((x) => x.produtoKey === key);
  exigir(existente || anterior || e.produtoNovo === true, 'Escolha o produto na lista ou cadastre um produto novo.');
  const ultimaFicha = existente?.fichas.at(-1);
  const fichaBase: Campos = ultimaFicha ? { ...ultimaFicha.campos } : { nome: produto, volume: `${String(volumetria).replace('.', ',')} ml` };

  const plano = planoPrevisto;
  const p: Pedido = {
    id: ctx.novoId(),
    codigo: await novoCodigo(ctx),
    produto: existente?.nome ?? anterior?.produto ?? produto,
    produtoKey: key,
    volumetria,
    quantidade,
    paises,
    pais: paises.join(', '),
    pecas,
    tipo: pecas.join('+'),
    exportacao,
    fluxo: exportacao ? 'exportacao' : 'arte',
    embarque,
    dataDesejada,
    descricao,
    prioridade,
    anexos,
    criadoEm: ctx.agora,
    criadoPor: ctx.user.email,
    criadoPorNome: ctx.user.nome,
    plano,
    etapa: 'prearte',
    etapaDesde: ctx.agora,
    prazoAte: null,
    prazoU: null,
    respostaAte: null,
    assumidoPor: null,
    assumidoPorNome: null,
    assumidoEm: null,
    etapas: [],
    historico: [],
    comentarios: [],
    devolucoes: [],
    ncs: [],
    ajustes: 0,
    fichaBase,
    fichas: [],
    arquivos: {},
    arqHist: [],
    comparativos: [],
    alteracao: false,
    revisaoReg: null,
    previsaoInicial: encadear(cfg, plano, prioridade, ctx.agora),
    previsaoFim: null,
    concluidoEm: null,
  };
  entrarEtapa(p, 'prearte', ctx, cfg);
  hist(p, ctx, 'Solicitação aberta', descricao || undefined);
  const doErp = await consultarErp(ctx, { produto: p.produto });
  if (doErp.encontrado && doErp.volumetria !== null && doErp.volumetria !== volumetria)
    hist(p, ctx, 'Volumetria diferente do ERP', `${doErp.fonte}: ${fmtNum(doErp.volumetria)} ${doErp.unidade}. Informada: ${fmtNum(volumetria)}.`);
  await registrarIdiomas(ctx, p);
  // Cada setor da pré-arte é avisado para preencher a sua parte.
  await novoAviso(ctx, {
    titulo: `Pré-arte para preencher: ${p.produto}`,
    texto: `Solicitação ${p.codigo}. Preencha a parte do seu setor na pré-arte para a arte não precisar de ajustes.`,
    pedidoId: p.id,
    produto: null,
    setores: SETORES_PREARTE,
  });
  hist(
    p,
    ctx,
    `${PRIORIDADES[prioridade]}, definida pela data limite (${fmtData(alvoDesejado)})`,
    [
      embarqueMs !== null && embarqueMs < alvoDesejado ? `O embarque (${fmtData(embarqueMs)}) vem antes e foi usado como limite.` : '',
      calc.atende ? '' : `Nem a prioridade alta conclui até a data: previsão ${fmtData(calc.previsoes.alta)}.`,
    ]
      .filter(Boolean)
      .join(' ') || undefined,
  );
  await salvarPedido(ctx, p);
  return { id: p.id, codigo: p.codigo, prioridade, atende: calc.atende };
}

export async function assumir(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ETAPAS_COM_PRAZO);
  exigir(!p.assumidoPor, `Já assumida por ${p.assumidoPorNome}.`, 409);
  p.assumidoPor = ctx.user.email;
  p.assumidoPorNome = ctx.user.nome;
  p.assumidoEm = ctx.agora;
  const reg = p.etapas.at(-1);
  if (reg && reg.fim === null && reg.assumidoEm === null) reg.assumidoEm = ctx.agora;
  hist(p, ctx, `Assumiu a etapa "${ETAPAS[p.etapa].nome}"`);
  await salvarPedido(ctx, p);
}

export async function voltar(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ETAPAS_COM_PRAZO);
  const para = e.para as EtapaId;
  const iAtual = p.plano.indexOf(p.etapa);
  const iPara = p.plano.indexOf(para);
  exigir(iPara >= 0 && iPara < iAtual, 'Escolha uma etapa anterior do plano.');
  const justificativa = texto(e.justificativa, 2000);
  exigir(justificativa, 'A justificativa é obrigatória para voltar a solicitação.');
  const cfg = await lerConfig(ctx.repo);
  p.devolucoes.push({ em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, de: p.etapa, para, justificativa });
  hist(p, ctx, `Voltou de "${ETAPAS[p.etapa].nome}" para "${ETAPAS[para].nome}"`, justificativa);
  entrarEtapa(p, para, ctx, cfg);
  await salvarPedido(ctx, p);
}

export async function salvarFicha(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigir(ctx.user.setor === 'marketing', 'Só o Marketing altera a ficha técnica.', 403);
  exigir(p.etapa !== 'concluido', 'A solicitação foi concluída: a ficha não muda mais por ela.', 409);
  const campos = limparCampos(e.campos);
  const anexos = (await resolverArquivos(ctx, e.anexos)).map(arq);
  const img = e.img ? arq(await resolverArquivo(ctx, e.img)) : null;
  const versao = await gravarFicha(ctx, p, { campos, anexos, img });
  hist(p, ctx, `Ficha técnica salva (versão ${versao.v})`);
  await salvarPedido(ctx, p);
  return { v: versao.v };
}

async function gravarFicha(ctx: Ctx, p: Pedido, f: Pick<FichaVersao, 'campos' | 'anexos' | 'img'>): Promise<FichaVersao> {
  const atual = fichaAtual(p);
  if (atual) {
    const igual =
      JSON.stringify(atual.campos) === JSON.stringify(f.campos) &&
      atual.anexos.map((a) => a.id).join() === f.anexos.map((a) => a.id).join() &&
      (atual.img?.id ?? null) === (f.img?.id ?? null);
    exigir(!igual, 'Nada mudou na ficha desde a última versão.');
  }
  const versao: FichaVersao = {
    v: p.fichas.length + 1,
    em: ctx.agora,
    por: ctx.user.email,
    nome: ctx.user.nome,
    etapa: p.etapa,
    pedido: p.codigo,
    pedidoId: p.id,
    ...f,
  };
  p.fichas.push(versao);
  // Toda versão da ficha também vai para o histórico de fichas do produto.
  const prod = (await carregarProduto(ctx, p.produtoKey)) ?? produtoNovo(p.produtoKey, p.produto);
  prod.fichas.push({ ...versao, v: prod.fichas.length + 1 });
  await ctx.repo.put('produto', prod.key, prod);
  return versao;
}

export async function enviarRegulatorio(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['prearte']);
  const preArte = (await resolverArquivos(ctx, e.preArte)).map(arq);
  if (preArte.length) {
    const atual = fichaAtual(p);
    const base = atual ?? { campos: p.fichaBase ?? {}, anexos: [], img: null };
    await gravarFicha(ctx, p, { campos: base.campos, anexos: [...base.anexos, ...preArte], img: base.img });
    hist(p, ctx, `Pré-arte anexada na ficha (versão ${p.fichas.length})`, preArte.map((a) => a.nome).join(', '));
  }
  exigir(p.fichas.length > 0, 'Salve a ficha técnica antes de enviar ao Regulatório.');
  const incompletas = situacaoPreArte(p).filter((s) => !s.completa);
  exigir(incompletas.length === 0, `Falta a pré-arte de: ${incompletas.map((s) => s.secao.titulo).join(', ')}.`);
  const cfg = await lerConfig(ctx.repo);
  hist(p, ctx, 'Pré-arte enviada ao Regulatório', texto(e.obs, 2000) || undefined);
  entrarEtapa(p, 'reg_prearte', ctx, cfg);
  await salvarPedido(ctx, p);
}

/** Cada setor salva a sua parte da pré-arte (nova versão), antes de a arte chegar. */
export async function salvarPreArte(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  const secao = secaoDoSetor(ctx.user.setor);
  exigir(secao, 'Só Comercial, Marketing, Laboratório de CQ, Regulatório e Suprimentos preenchem a pré-arte.');
  exigir(preArteEditavel(p), 'A pré-arte só pode ser preenchida nas etapas de pré-arte, antes de a arte chegar.');
  const campos = limparParte(secao, e.campos);
  exigir(Object.keys(campos).length > 0, 'Preencha pelo menos um campo.');
  const pa = (p.preArte ??= {});
  const versoes = (pa[secao.setor] ??= []);
  const v = versoes.length + 1;
  versoes.push({ v, em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, campos });
  const faltam = faltandoNaParte(secao, campos);
  hist(p, ctx, `Pré-arte: parte do ${secao.titulo} salva (versão ${v})`, faltam.length ? `Ainda falta: ${faltam.join(', ')}.` : undefined);
  const situacao = situacaoPreArte(p);
  if (!faltam.length && situacao.every((s) => s.completa)) {
    hist(p, ctx, 'Pré-arte completa: todos os setores preencheram a sua parte');
    await novoAviso(ctx, {
      titulo: `Pré-arte completa: ${p.produto}`,
      texto: `Solicitação ${p.codigo}. Todos os setores preencheram a pré-arte. O Marketing já pode enviar ao Regulatório.`,
      pedidoId: p.id,
      produto: null,
      setores: ['marketing'],
    });
  }
  await salvarPedido(ctx, p);
  return { v, faltam };
}

function decisao(e: Record<string, unknown>, opcoes: string[]): string {
  exigir(typeof e.decisao === 'string' && opcoes.includes(e.decisao), 'Decisão inválida.');
  return e.decisao;
}

function pedirAjuste(p: Pedido, ctx: Ctx, e: Record<string, unknown>, etapaNome: string): string {
  const descricao = texto(e.descricao, 3000);
  exigir(descricao, 'Descreva o ajuste pedido.');
  p.ajustes += 1;
  hist(p, ctx, `${etapaNome}: ajuste pedido`, descricao);
  return descricao;
}

export async function regPreArte(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['reg_prearte']);
  const d = decisao(e, ['aprovar', 'ajuste']);
  const cfg = await lerConfig(ctx.repo);
  if (d === 'aprovar') {
    hist(p, ctx, 'Regulatório aprovou a pré-arte', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, 'criacao', ctx, cfg);
  } else {
    pedirAjuste(p, ctx, e, 'Reg. pré-arte');
    entrarEtapa(p, 'prearte', ctx, cfg);
  }
  await salvarPedido(ctx, p);
}

export async function anexarPeca(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['criacao']);
  const peca = e.peca as Peca;
  exigir(p.pecas.includes(peca), 'Esta peça não faz parte da solicitação.');
  const m = await resolverArquivo(ctx, e.arquivo);
  const v = p.arqHist.filter((h) => h.peca === peca).length + 1;
  if (p.arqHist.length === 0 && (p.preArte || p.fichas.some((f) => f.anexos.length))) {
    hist(p, ctx, 'Pré-arte inativa para baixar: a arte chegou', 'A pré-arte fica travada e só para consulta.');
  }
  p.arquivos[peca] = arq(m);
  p.arqHist.push({ peca, v, arquivo: arq(m), em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome });
  hist(p, ctx, `${PECAS[peca]}: arquivo anexado (versão ${v})`, m.nome);
  await salvarPedido(ctx, p);
}

export async function enviarSauana(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['criacao']);
  const faltam = p.pecas.filter((x) => !p.arquivos[x]);
  exigir(faltam.length === 0, `Falta o arquivo final de: ${faltam.map((x) => PECAS[x]).join(', ')}.`);
  for (const peca of p.pecas) {
    await rodarComparacoes(ctx, p, peca, true);
  }
  const cfg = await lerConfig(ctx.repo);
  hist(p, ctx, 'Peças enviadas para a aprovação da Sauana', texto(e.obs, 2000) || undefined);
  entrarEtapa(p, 'sauana', ctx, cfg);
  await salvarPedido(ctx, p);
}

/** A versão anterior para comparar: a anterior no pedido ou, se não houver, a atual da galeria. */
async function versaoAnterior(ctx: Ctx, p: Pedido, peca: Peca): Promise<{ meta: ArquivoMeta; rotulo: string } | null> {
  const atual = p.arquivos[peca];
  if (!atual) return null;
  const doPedido = [...p.arqHist].reverse().find((h) => h.peca === peca && h.arquivo.id !== atual.id);
  if (doPedido) {
    const m = await ctx.repo.get<ArquivoMeta>('arquivo', doPedido.arquivo.id);
    if (m) return { meta: m, rotulo: `${PECAS[peca]} v${doPedido.v} do pedido` };
  }
  const prod = await carregarProduto(ctx, p.produtoKey);
  if (prod) {
    const chave = chavePaises(p.paises);
    const vigentes = prod.versoes.filter((v) => v.tipo === peca && v.status !== 'substituida');
    const g = vigentes.find((v) => chavePaises(v.paises) === chave) ?? vigentes.at(-1);
    if (g && g.arquivo.id !== atual.id) {
      const m = await ctx.repo.get<ArquivoMeta>('arquivo', g.arquivo.id);
      if (m) return { meta: m, rotulo: `${PECAS[peca]} v${g.n} da galeria` };
    }
  }
  return null;
}

async function rodarComparacoes(ctx: Ctx, p: Pedido, peca: Peca, automatico: boolean, so?: 'prearte' | 'versoes') {
  const atual = p.arquivos[peca];
  if (!atual) return;
  const meta = await ctx.repo.get<ArquivoMeta>('arquivo', atual.id);
  if (!meta) return;
  const vAtual = p.arqHist.filter((h) => h.peca === peca).length;
  const para = `${PECAS[peca]} v${vAtual} do pedido`;
  const ficha = fichaAtual(p);

  if (so !== 'versoes' && ficha) {
    const jaFeito = p.comparativos.some((c) => c.tipo === 'prearte' && c.peca === peca && c.para === para);
    if (!automatico || !jaFeito) {
      const preArtes: ArquivoMeta[] = [];
      for (const a of ficha.anexos) {
        const m = await ctx.repo.get<ArquivoMeta>('arquivo', a.id);
        if (m) preArtes.push(m);
      }
      const t = await ctx.ia.compararComPreArte({ campos: ficha.campos, preArtes, peca: meta });
      p.comparativos.push({
        id: ctx.novoId(),
        tipo: 'prearte',
        peca,
        de: `Ficha técnica v${ficha.v}${preArtes.length ? ' e pré-arte' : ''}`,
        para,
        em: ctx.agora,
        por: ctx.user.email,
        nome: ctx.user.nome,
        texto: t,
        modelo: ctx.ia.modelo,
      });
    }
  }
  if (so !== 'prearte') {
    const ant = await versaoAnterior(ctx, p, peca);
    if (ant) {
      const jaFeito = p.comparativos.some((c) => c.tipo === 'versoes' && c.peca === peca && c.para === para && c.de === ant.rotulo);
      if (!automatico || !jaFeito) {
        const t = await ctx.ia.compararVersoes({ anterior: ant.meta, nova: meta });
        p.comparativos.push({
          id: ctx.novoId(),
          tipo: 'versoes',
          peca,
          de: ant.rotulo,
          para,
          em: ctx.agora,
          por: ctx.user.email,
          nome: ctx.user.nome,
          texto: t,
          modelo: ctx.ia.modelo,
        });
      }
    } else exigir(automatico, 'Não há versão anterior desta peça para comparar.');
  }
}

export async function compararIA(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigir(ctx.user.setor !== null, 'Só os setores do fluxo rodam a comparação.', 403);
  const peca = e.peca as Peca;
  exigir(p.pecas.includes(peca) && p.arquivos[peca], 'Anexe o arquivo da peça antes de comparar.');
  const tipo = e.tipo === 'versoes' ? 'versoes' : 'prearte';
  if (tipo === 'prearte') exigir(fichaAtual(p), 'Salve a ficha técnica antes de comparar com a pré-arte.');
  await rodarComparacoes(ctx, p, peca, false, tipo);
  hist(p, ctx, tipo === 'prearte' ? `Comparação com a pré-arte (IA): ${PECAS[peca]}` : `Comparação com a versão anterior (IA): ${PECAS[peca]}`);
  await salvarPedido(ctx, p);
}

export async function sauana(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['sauana']);
  const d = decisao(e, ['aprovar', 'ajuste']);
  const cfg = await lerConfig(ctx.repo);
  if (d === 'aprovar') {
    hist(p, ctx, 'Sauana aprovou as peças', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, 'reg_final', ctx, cfg);
  } else {
    pedirAjuste(p, ctx, e, 'Aprovação da Sauana');
    entrarEtapa(p, 'criacao', ctx, cfg);
  }
  await salvarPedido(ctx, p);
}

export async function regFinal(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['reg_final']);
  const d = decisao(e, ['aprovar', 'ajuste']);
  const cfg = await lerConfig(ctx.repo);
  if (d === 'aprovar') {
    await publicarNaGaleria(ctx, p);
    hist(p, ctx, 'Regulatório aprovou a arte final: peças publicadas na galeria', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, proximaEtapa(p), ctx, cfg);
  } else {
    pedirAjuste(p, ctx, e, 'Reg. arte final');
    entrarEtapa(p, 'criacao', ctx, cfg);
  }
  await salvarPedido(ctx, p);
}

/** Aprovação da arte final: cada peça vira versão ativa; a anterior do mesmo tipo e países, e a que
 *  estava inativa por causa deste pedido, viram substituídas. */
async function publicarNaGaleria(ctx: Ctx, p: Pedido) {
  const prod = (await carregarProduto(ctx, p.produtoKey)) ?? produtoNovo(p.produtoKey, p.produto);
  const chave = chavePaises(p.paises);
  const novas: string[] = [];
  for (const peca of p.pecas) {
    const a = p.arquivos[peca];
    if (!a) continue;
    for (const v of prod.versoes) {
      if (v.tipo !== peca) continue;
      const mesmoConjunto = v.status === 'ativa' && chavePaises(v.paises) === chave;
      const inativaPorEste = v.status === 'inativa' && v.revisao?.pedido === p.codigo;
      if (mesmoConjunto || inativaPorEste) v.status = 'substituida';
    }
    const n = Math.max(0, ...prod.versoes.filter((v) => v.tipo === peca).map((v) => v.n)) + 1;
    prod.versoes.push({
      n,
      tipo: peca,
      arquivo: a,
      pedido: p.codigo,
      pedidoId: p.id,
      em: ctx.agora,
      por: p.arqHist.findLast((h) => h.peca === peca)?.por ?? ctx.user.email,
      nome: p.arqHist.findLast((h) => h.peca === peca)?.nome ?? ctx.user.nome,
      revisor: { email: ctx.user.email, nome: ctx.user.nome },
      paises: [...p.paises],
      status: 'ativa',
      revisao: null,
    });
    novas.push(`${PECAS[peca]} v${n}`);
  }
  await ctx.repo.put('produto', prod.key, prod);
  await novoAviso(ctx, {
    titulo: `Nova versão na galeria: ${prod.nome}`,
    texto: `${novas.join(', ')} (${p.codigo}). Use sempre a versão ativa.`,
    pedidoId: p.id,
    produto: prod.key,
    setores: TODOS_OS_SETORES,
  });
}

export async function suprimentos(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['suprimentos']);
  const d = decisao(e, ['concluida', 'sem_compra']);
  const cfg = await lerConfig(ctx.repo);
  if (d === 'concluida') {
    hist(p, ctx, 'Suprimentos: compra ou impressão concluída', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, proximaEtapa(p), ctx, cfg);
  } else {
    hist(p, ctx, 'Suprimentos: não precisa de compra', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, 'concluido', ctx, cfg);
  }
  await salvarPedido(ctx, p);
}

export async function laboratorio(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  exigirSetorDaEtapa(p, ctx, ['laboratorio']);
  const d = decisao(e, ['aprovar', 'reprovar']);
  const cfg = await lerConfig(ctx.repo);
  if (d === 'aprovar') {
    hist(p, ctx, 'Laboratório de CQ aprovou as etiquetas', texto(e.descricao, 2000) || undefined);
    entrarEtapa(p, 'concluido', ctx, cfg);
  } else {
    const nc = (e.nc ?? {}) as Record<string, unknown>;
    const setor = nc.setor as 'marketing' | 'regulatorio' | 'suprimentos';
    exigir(setor in ETAPA_DA_NC, 'Escolha o setor responsável pela não conformidade.');
    const gravidade = nc.gravidade as Gravidade;
    exigir(gravidade in GRAVIDADES, 'Escolha a gravidade da não conformidade.');
    const descricao = texto(nc.descricao, 3000);
    exigir(descricao, 'Descreva a não conformidade.');
    p.ncs.push({ id: ctx.novoId(), em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, setor, gravidade, descricao });
    hist(p, ctx, `Laboratório reprovou: NC ${GRAVIDADES[gravidade].toLowerCase()} para ${SETORES[setor]}`, descricao);
    entrarEtapa(p, ETAPA_DA_NC[setor], ctx, cfg);
  }
  await salvarPedido(ctx, p);
}

export async function comentar(ctx: Ctx, e: Record<string, unknown>) {
  const p = await carregarPedido(ctx, e.id);
  const t = texto(e.texto, 3000);
  exigir(t, 'Escreva o comentário.');
  p.comentarios.push({ id: ctx.novoId(), em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, texto: t });
  await salvarPedido(ctx, p);
}

export async function comentarProduto(ctx: Ctx, e: Record<string, unknown>) {
  const prod = typeof e.key === 'string' ? await carregarProduto(ctx, e.key) : null;
  exigir(prod, 'Produto não encontrado.', 404);
  const t = texto(e.texto, 3000);
  exigir(t, 'Escreva o comentário.');
  prod.comentarios.push({ id: ctx.novoId(), em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, texto: t });
  await ctx.repo.put('produto', prod.key, prod);
}

const fmtNum = (n: number) => String(n).replace('.', ',');

/** Dados do produto no ERP, pelo código do produto cadastrado. Qualquer pessoa logada consulta. */
export async function consultarErp(ctx: Ctx, e: Record<string, unknown>): Promise<ConsultaErp> {
  const erp = ctx.erp ?? erpPadrao;
  const key = chaveProduto(texto(e.produto, 200));
  const prod = key ? await carregarProduto(ctx, key) : null;
  if (!prod) return { encontrado: false, fonte: erp.fonte, motivo: 'Produto novo: ainda não está no ERP.' };
  if (!prod.codigo) return { encontrado: false, fonte: erp.fonte, motivo: 'Produto sem código cadastrado: não dá para buscar no ERP.' };
  const r = await erp.buscarPorCodigo(prod.codigo);
  if (!r) return { encontrado: false, fonte: erp.fonte, motivo: `O código ${prod.codigo} não foi encontrado no ERP.` };
  return { encontrado: true, fonte: erp.fonte, ...r };
}

export async function carregarArteAntiga(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, ['pmo'], 'Só o PMO carrega artes antigas na galeria.');
  const nome = texto(e.produto, 120);
  exigir(nome, 'Informe o produto.');
  const key = chaveProduto(nome);
  exigir(key, 'Nome do produto inválido.');
  const tipo = e.peca as Peca;
  exigir(PECAS_LISTA.includes(tipo), 'Escolha a peça.');
  const paises = await paisesDe(ctx, e.paises);
  const m = await resolverArquivo(ctx, e.arquivo);
  const prod = (await carregarProduto(ctx, key)) ?? produtoNovo(key, nome);
  const chave = chavePaises(paises);
  for (const v of prod.versoes) if (v.tipo === tipo && v.status === 'ativa' && chavePaises(v.paises) === chave) v.status = 'substituida';
  const n = Math.max(0, ...prod.versoes.filter((v) => v.tipo === tipo).map((v) => v.n)) + 1;
  const versao: Versao = {
    n,
    tipo,
    arquivo: arq(m),
    pedido: null,
    pedidoId: null,
    em: ctx.agora,
    por: ctx.user.email,
    nome: ctx.user.nome,
    revisor: null,
    paises,
    status: 'ativa',
    revisao: null,
  };
  prod.versoes.push(versao);
  await ctx.repo.put('produto', prod.key, prod);
  return { key: prod.key, n };
}

/** Dossiê, MSDS ou CLV no produto. O novo do mesmo tipo (e mesmos países) substitui o anterior. */
export async function anexarDocProduto(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, SETORES_DOCS, 'Só o Regulatório anexa documentos do produto.');
  const prod = typeof e.key === 'string' ? await carregarProduto(ctx, e.key) : null;
  exigir(prod, 'Produto não encontrado.', 404);
  const tipo = e.tipo as TipoDoc;
  exigir(DOCS_LISTA.includes(tipo), 'Escolha o tipo de documento.');
  const m = await resolverArquivo(ctx, e.arquivo);
  const paises = DOCS_PRODUTO[tipo].porPais ? (await paisesDe(ctx, e.paises)).sort() : [];
  if (tipo === 'clv') exigir(paises.length > 0, 'Informe o país do certificado de livre venda.');
  const validade = texto(e.validade, 10) || null;
  exigir(validade === null || dataCampoParaMs(validade) !== null, 'Data de validade inválida.');
  const docs = (prod.documentos ??= []);
  const chave = chavePaises(paises);
  for (const d of docs) if (d.tipo === tipo && d.status === 'vigente' && chavePaises(d.paises) === chave) d.status = 'substituido';
  const n = Math.max(0, ...docs.filter((d) => d.tipo === tipo).map((d) => d.n)) + 1;
  const doc: DocProduto = {
    id: ctx.novoId(),
    tipo,
    n,
    arquivo: arq(m),
    paises,
    validade,
    obs: texto(e.obs, 500),
    em: ctx.agora,
    por: ctx.user.email,
    nome: ctx.user.nome,
    status: 'vigente',
  };
  docs.push(doc);
  await ctx.repo.put('produto', prod.key, prod);
  // Um documento que já chega vencido ou perto de vencer avisa na hora.
  await verificarValidades({ ...ctx, user: USUARIO_SISTEMA });
  return { id: doc.id, n };
}

export const USUARIO_SISTEMA: Usuario = { email: 'sistema', nome: 'Central (aviso automático)', setor: null };
// O aviso de validade vai a quem vê os documentos (Regulatório e Comercial).
const SETORES_AVISO_VALIDADE: Setor[] = SETORES_VEEM_DOCS;

/** Fase de validade de um documento agora, ou null se não precisa de aviso. */
export function faseValidade(d: DocProduto, agora: number): FaseValidade | null {
  if (d.status !== 'vigente' || !d.validade) return null;
  const fim = fimDoDiaCampo(d.validade) ?? Infinity;
  if (fim < agora) return 'vencido';
  if (fim - agora <= DIAS_AVISO_VALIDADE * 86_400_000) return '60';
  return null;
}

/**
 * Aviso automático de validade (CLV, MSDS ou dossiê com validade): uma vez quando faltam até
 * 60 dias e outra quando vence. Vai como aviso na Central e por e-mail ao Regulatório,
 * ao Laboratório de CQ e ao PMO. Devolve quantos avisos criou.
 */
export async function verificarValidades(ctx: Ctx): Promise<number> {
  let criados = 0;
  const pessoas = await ctx.repo.list<Pessoa>('pessoa');
  const para = pessoas.filter((x) => x.setor && SETORES_AVISO_VALIDADE.includes(x.setor)).map((x) => x.email).sort();
  for (const prod of await ctx.repo.list<Produto>('produto')) {
    let mudou = false;
    for (const d of prod.documentos ?? []) {
      const fase = faseValidade(d, ctx.agora);
      if (!fase || (d.avisosValidade ?? []).includes(fase)) continue;
      // Quem já está vencido não recebe também o aviso de "vence em breve".
      d.avisosValidade = fase === 'vencido' ? ['60', 'vencido'] : [...(d.avisosValidade ?? []), '60'];
      mudou = true;
      criados++;
      const nomeDoc = `${DOCS_PRODUTO[d.tipo].nome}${d.paises.length ? ` para ${d.paises.join(', ')}` : ''}`;
      const quando = fmtDataCampo(d.validade);
      const titulo = fase === 'vencido' ? `Documento vencido: ${prod.nome}` : `Documento vence em breve: ${prod.nome}`;
      const textoAviso =
        fase === 'vencido'
          ? `${nomeDoc} v${d.n} venceu em ${quando}. Anexe a versão nova na página do produto.`
          : `${nomeDoc} v${d.n} vence em ${quando}. Providencie a renovação e anexe a versão nova na página do produto.`;
      await novoAviso(ctx, { titulo, texto: textoAviso, pedidoId: null, produto: prod.key, setores: SETORES_AVISO_VALIDADE });
      if (para.length) {
        const assunto = `[Artes] ${titulo}`;
        const mensagem = ['Olá,', '', textoAviso, '', `Arquivo: ${d.arquivo.nome}`, '', 'Central de artes e etiquetas (aviso automático)'].join('\n');
        const envio = await ctx.correio.enviar({ para, assunto, texto: mensagem });
        const registro: RegistroEmail = {
          id: ctx.novoId(),
          em: ctx.agora,
          por: ctx.user.email,
          nome: ctx.user.nome,
          pedidoId: null,
          pedido: null,
          para,
          assunto,
          texto: mensagem,
          modo: envio.modo,
          ok: envio.ok,
          erro: envio.erro ?? null,
        };
        await ctx.repo.put('email', registro.id, registro);
      }
    }
    if (mudou) await ctx.repo.put('produto', prod.key, prod);
  }
  return criados;
}

export type RascunhoEmail = { destinatarios: string[]; assunto: string; mensagem: string; envio: ResultadoEnvio | null };

export async function alteracaoArte(ctx: Ctx, e: Record<string, unknown>): Promise<{ id: string; codigo: string; prioridade: Prioridade; email: RascunhoEmail | null }> {
  const prod = typeof e.key === 'string' ? await carregarProduto(ctx, e.key) : null;
  exigir(prod, 'Produto não encontrado.', 404);
  const motivo = texto(e.descricao, 3000);
  exigir(motivo, 'Descreva a alteração.');
  const dataDesejada = texto(e.dataDesejada, 10);
  const alvoDesejado = dataCampoParaMs(dataDesejada);
  exigir(alvoDesejado !== null, 'Informe a data limite para todo o processo.');
  exigir(alvoDesejado >= ctx.agora, 'A data limite não pode estar no passado.');
  const tipos = new Set(prod.versoes.filter((v) => v.status !== 'substituida').map((v) => v.tipo));
  const pecas = Array.isArray(e.pecas) ? PECAS_LISTA.filter((x) => (e.pecas as unknown[]).includes(x) && tipos.has(x)) : [];
  exigir(pecas.length > 0, 'Escolha as peças que mudam.');
  const anexos = e.anexo ? [arq(await resolverArquivo(ctx, e.anexo))] : [];

  const alvo = prod.versoes.filter((v) => pecas.includes(v.tipo) && v.status === 'ativa');
  const paises = [...new Set(alvo.flatMap((v) => v.paises))];
  const anteriores = (await ctx.repo.list<Pedido>('pedido')).filter((x) => x.produtoKey === prod.key).sort((a, b) => b.criadoEm - a.criadoEm);
  const fichaProd = prod.fichas.at(-1);
  const volFicha = Number(String(fichaProd?.campos.volume ?? '').replace(',', '.').replace(/[^0-9.]/g, ''));
  const volumetria = anteriores[0]?.volumetria ?? (Number.isFinite(volFicha) ? volFicha : 0);

  const cfg = await lerConfig(ctx.repo);
  // Alteração começa direto na Criação das peças (sem pré-arte nem Reg. pré-arte).
  const plano = montarPlano(pecas, true);
  // Como na nova solicitação, a prioridade sai da data desejada, nunca da escolha.
  const calc = prioridadePorData(cfg, plano, ctx.agora, alvoDesejado);
  const prioridade = calc.prioridade;
  const revisaoPeloReg = ctx.user.setor === 'regulatorio' || ctx.user.setor === 'pmo';
  const p: Pedido = {
    id: ctx.novoId(),
    codigo: await novoCodigo(ctx),
    produto: prod.nome,
    produtoKey: prod.key,
    volumetria,
    quantidade: null,
    paises,
    pais: paises.join(', '),
    pecas,
    tipo: pecas.join('+'),
    exportacao: false,
    fluxo: 'arte',
    embarque: null,
    dataDesejada,
    descricao: motivo,
    prioridade,
    anexos,
    criadoEm: ctx.agora,
    criadoPor: ctx.user.email,
    criadoPorNome: ctx.user.nome,
    plano,
    etapa: 'criacao',
    etapaDesde: ctx.agora,
    prazoAte: null,
    prazoU: null,
    respostaAte: null,
    assumidoPor: null,
    assumidoPorNome: null,
    assumidoEm: null,
    etapas: [],
    historico: [],
    comentarios: [],
    devolucoes: [],
    ncs: [],
    ajustes: 0,
    fichaBase: fichaProd ? { ...fichaProd.campos } : { nome: prod.nome },
    // A ficha atual do produto já vale para a alteração (e serve à conferência por IA).
    // O Marketing pode salvar uma versão nova se a alteração mudar a ficha.
    fichas: fichaProd ? [{ ...fichaProd, v: 1 }] : [],
    arquivos: {},
    arqHist: [],
    comparativos: [],
    alteracao: true,
    revisaoReg: revisaoPeloReg ? { em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, motivo } : null,
    previsaoInicial: encadear(cfg, plano, prioridade, ctx.agora),
    previsaoFim: null,
    concluidoEm: null,
  };
  entrarEtapa(p, 'criacao', ctx, cfg);
  hist(p, ctx, 'Alteração da arte pedida: começa na Criação das peças', motivo);
  await registrarIdiomas(ctx, p);
  hist(
    p,
    ctx,
    `${PRIORIDADES[prioridade]}, definida pela data limite (${fmtData(alvoDesejado)})`,
    calc.atende ? undefined : `Nem a prioridade alta conclui até a data: previsão ${fmtData(calc.previsoes.alta)}.`,
  );

  let email: RascunhoEmail | null = null;
  if (revisaoPeloReg) {
    for (const v of alvo) {
      v.status = 'inativa';
      v.revisao = { em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, motivo, pedido: p.codigo };
    }
    await ctx.repo.put('produto', prod.key, prod);
    const lista = alvo.map((v) => `${PECAS[v.tipo]} v${v.n}${v.paises.length ? ` (${v.paises.join(', ')})` : ''}`).join(', ');
    await novoAviso(ctx, {
      titulo: `Arte em revisão pelo Regulatório: ${prod.nome}`,
      texto: `${lista} ficou inativa para baixar. Motivo: ${motivo}. Solicitação ${p.codigo}.`,
      pedidoId: p.id,
      produto: prod.key,
      setores: ['marketing', 'regulatorio', 'suprimentos', 'laboratorio', 'pmo'],
    });
    await novoAviso(ctx, {
      titulo: `PCP: ${prod.nome} em revisão`,
      texto: `Confira ordens de produção e embalagens em estoque com a versão atual. Motivo: ${motivo}. Solicitação ${p.codigo}.`,
      pedidoId: p.id,
      produto: prod.key,
      setores: ['pcp'],
    });
    const pessoas = await ctx.repo.list<Pessoa>('pessoa');
    const setoresEmail: Setor[] = ['marketing', 'regulatorio', 'suprimentos', 'laboratorio', 'pmo', 'pcp'];
    email = {
      destinatarios: pessoas.filter((x) => x.setor && setoresEmail.includes(x.setor)).map((x) => x.email).sort(),
      assunto: `[Artes] ${prod.nome}: arte em revisão pelo Regulatório (${p.codigo})`,
      mensagem: [
        'Olá,',
        '',
        `O Regulatório pediu a alteração da arte do produto ${prod.nome}.`,
        `Peças em revisão: ${lista}.`,
        `Motivo: ${motivo}`,
        '',
        'Essas versões ficaram inativas para baixar na Central de artes e etiquetas até a nova versão ser aprovada.',
        'PCP: confira ordens de produção e embalagens em estoque com a versão atual.',
        '',
        `Solicitação: ${p.codigo}`,
        '',
        ctx.user.nome,
      ].join('\n'),
      envio: null,
    };
    // O sistema envia sozinho; os botões da janela ficam como alternativa se o envio falhar.
    if (email.destinatarios.length) {
      email.envio = await ctx.correio.enviar({ para: email.destinatarios, assunto: email.assunto, texto: email.mensagem });
      const registro: RegistroEmail = {
        id: ctx.novoId(),
        em: ctx.agora,
        por: ctx.user.email,
        nome: ctx.user.nome,
        pedidoId: p.id,
        pedido: p.codigo,
        para: email.destinatarios,
        assunto: email.assunto,
        texto: email.mensagem,
        modo: email.envio.modo,
        ok: email.envio.ok,
        erro: email.envio.erro ?? null,
      };
      await ctx.repo.put('email', registro.id, registro);
      hist(
        p,
        ctx,
        !email.envio.ok
          ? 'E-mail aos envolvidos: falha no envio automático'
          : email.envio.modo === 'smtp'
            ? `E-mail enviado automaticamente a ${email.destinatarios.length} pessoas`
            : `E-mail aos envolvidos registrado (modo de teste, não saiu) para ${email.destinatarios.length} pessoas`,
      );
    }
  }
  await salvarPedido(ctx, p);
  return { id: p.id, codigo: p.codigo, prioridade, email };
}

export async function salvarPrazos(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, ['pmo'], 'Só o PMO edita a tabela de prazos.');
  const entrada = (e.etapas ?? {}) as Record<string, Record<string, { v: unknown; u: unknown }>>;
  const atual = await lerConfig(ctx.repo);
  const novo: ConfigPrazos = { etapas: structuredClone(atual.etapas), em: ctx.agora, por: ctx.user.email, porNome: ctx.user.nome };
  for (const etapa of ['resposta', ...ETAPAS_COM_PRAZO] as const) {
    for (const prio of ['alta', 'media', 'baixa'] as const) {
      const x = entrada[etapa]?.[prio];
      exigir(x, 'Tabela de prazos incompleta.');
      const v = Number(x.v);
      exigir(Number.isInteger(v) && v > 0 && v <= 999, 'Cada prazo é um número inteiro entre 1 e 999.');
      const u = x.u;
      if (etapa === 'resposta') exigir(u === 'hu', 'A primeira resposta é medida em horas úteis.');
      else exigir(u === 'du' || u === 'dc', 'As etapas são medidas em dias úteis ou dias corridos.');
      novo.etapas[etapa][prio] = { v, u: u as Prazo['u'] };
    }
  }
  await ctx.repo.put('config', 'prazos', novo);
}

/** Cadastro de idiomas por país: inclui, altera ou retira um país. Cada mudança fica registrada. */
export async function salvarIdioma(ctx: Ctx, e: Record<string, unknown>) {
  exigir(podeEditarIdiomas(ctx.user.setor), 'Só o PMO edita os idiomas por país.', 403);
  const pais = texto(e.pais, 60);
  exigir(pais, 'Informe o país.');
  exigir(pais !== 'Outro', 'Escreva o nome do país.');
  const cad = await lerIdiomas(ctx.repo);
  const atual = cad.linhas.find((x) => x.pais.localeCompare(pais, 'pt-BR', { sensitivity: 'base' }) === 0) ?? null;
  const nomePais = atual?.pais ?? pais;
  const antes = atual ? { idiomas: atual.idiomas, obs: atual.obs } : null;
  let depois: { idiomas: string[]; obs: string } | null = null;
  if (e.remover === true) {
    exigir(atual, 'País não está no cadastro.', 404);
    cad.linhas = cad.linhas.filter((x) => x !== atual);
  } else {
    const idiomas = Array.isArray(e.idiomas) ? [...new Set(e.idiomas.map((x) => texto(x, 40)).filter(Boolean))].slice(0, 10) : [];
    exigir(idiomas.length > 0, 'Informe pelo menos um idioma.');
    const obs = texto(e.obs, 500);
    depois = { idiomas, obs };
    const linha = { pais: nomePais, idiomas, obs, em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome };
    cad.linhas = ordenarIdiomas([...cad.linhas.filter((x) => x !== atual), linha]);
  }
  cad.mudancas.push({ em: ctx.agora, por: ctx.user.email, nome: ctx.user.nome, pais: nomePais, antes, depois });
  await ctx.repo.put('config', 'idiomas', cad);
  return { pais: nomePais };
}

export async function salvarPessoa(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, ['pmo'], 'Só o PMO cadastra pessoas.');
  const email = texto(e.email, 200).toLowerCase();
  exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'E-mail inválido.');
  const nome = texto(e.nome, 120);
  exigir(nome, 'Informe o nome.');
  const setor = e.setor === '' || e.setor === null ? null : e.setor;
  exigir(setor === null || ehSetor(setor), 'Setor inválido.');
  await ctx.repo.put<Pessoa>('pessoa', email, { email, nome, setor });
}

export async function removerPessoa(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, ['pmo'], 'Só o PMO cadastra pessoas.');
  const email = texto(e.email, 200).toLowerCase();
  exigir(email !== ctx.user.email, 'Você não pode remover o seu próprio cadastro.');
  await ctx.repo.del('pessoa', email);
}

export async function dispensarAviso(ctx: Ctx, e: Record<string, unknown>) {
  const a = typeof e.id === 'string' ? await ctx.repo.get<Aviso>('aviso', e.id) : null;
  exigir(a && ctx.user.setor && a.setores.includes(ctx.user.setor), 'Aviso não encontrado.', 404);
  if (!a.dispensadoPor.includes(ctx.user.email)) a.dispensadoPor.push(ctx.user.email);
  await ctx.repo.put('aviso', a.id, a);
}

export async function registrarCapa(ctx: Ctx, e: Record<string, unknown>) {
  exigirSetor(ctx, ['pmo', 'regulatorio'], 'Só o PMO e o Regulatório registram CAPA.');
  const p = await carregarPedido(ctx, e.id);
  const i = Number(e.indice);
  const reg = p.etapas[i];
  exigir(reg, 'Etapa não encontrada.');
  const capa = texto(e.capa, 60);
  reg.capa = capa || null;
  hist(p, ctx, capa ? `CAPA ${capa} registrada para "${ETAPAS[reg.etapa].nome}"` : `CAPA removida de "${ETAPAS[reg.etapa].nome}"`);
  await salvarPedido(ctx, p);
}

export const COMANDOS = {
  criarPedido,
  consultarErp,
  assumir,
  voltar,
  salvarFicha,
  salvarPreArte,
  enviarRegulatorio,
  regPreArte,
  anexarPeca,
  enviarSauana,
  compararIA,
  sauana,
  regFinal,
  suprimentos,
  laboratorio,
  comentar,
  comentarProduto,
  carregarArteAntiga,
  anexarDocProduto,
  alteracaoArte,
  salvarPrazos,
  salvarIdioma,
  salvarPessoa,
  removerPessoa,
  dispensarAviso,
  registrarCapa,
} as const;
export type NomeComando = keyof typeof COMANDOS;

// ---------- leitura ----------

export type Estado = {
  user: Usuario;
  agora: number;
  pedidos: Pedido[];
  produtos: Produto[];
  avisos: Aviso[];
  config: ConfigPrazos;
  idiomas: CadastroIdiomas;
  /** Todos os produtos (nome, peças na galeria, nº de solicitações), para a lista da solicitação. */
  catalogo: ItemCatalogo[];
  pessoas: Pessoa[];
  avisoIA: string;
  /** Só para o PMO: os e-mails que o sistema enviou ou registrou. */
  emails: RegistroEmail[];
};

/** O que o usuário pode ver, filtrado no servidor. */
export async function estado(repo: Repo, user: Usuario, agora: number): Promise<Estado> {
  const todos = await repo.list<Pedido>('pedido');
  const pedidos = todos.filter((p) => podeVerPedido(user, p));
  const base = await repo.list<Produto>('produto');
  // Só nome e contagem: a lista evita cadastro repetido sem abrir as solicitações dos outros.
  const catalogo = montarCatalogo(base, todos);
  // Documentos do produto (dossiê, MSDS, CLV): só Regulatório e Comercial.
  const produtos = base.map((p) => (podeVerDocs(user.setor) ? { ...p, documentos: p.documentos ?? [] } : { ...p, documentos: [] }));
  const avisos = (await repo.list<Aviso>('aviso'))
    .filter((a) => user.setor && a.setores.includes(user.setor) && !a.dispensadoPor.includes(user.email))
    .sort((a, b) => b.em - a.em);
  const config = await lerConfig(repo);
  const pessoas = user.setor === 'pmo' ? (await repo.list<Pessoa>('pessoa')).sort((a, b) => a.nome.localeCompare(b.nome)) : [];
  const emails = user.setor === 'pmo' ? (await repo.list<RegistroEmail>('email')).sort((a, b) => b.em - a.em).slice(0, 100) : [];
  const idiomas = await lerIdiomas(repo);
  return { user, agora, pedidos, produtos, avisos, config, idiomas, catalogo, pessoas, emails, avisoIA: AVISO_IA };
}
