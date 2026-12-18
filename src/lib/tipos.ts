import type { IdiomaPedido } from './idiomas';
import type { PreArte } from './prearte';
import type { Prazo } from './tempo';

export type Setor = 'marketing' | 'regulatorio' | 'suprimentos' | 'laboratorio' | 'pmo' | 'pcp' | 'comercial';
export const SETORES: Record<Setor, string> = {
  marketing: 'Marketing',
  regulatorio: 'Regulatório',
  suprimentos: 'Suprimentos',
  laboratorio: 'Laboratório',
  pmo: 'PMO',
  pcp: 'PCP',
  comercial: 'Comercial',
};
export const SETORES_LISTA = Object.keys(SETORES) as Setor[];
export function nomeSetor(s: Setor | null | undefined): string {
  return s ? SETORES[s] : 'Solicitante (sem setor)';
}

export type Prioridade = 'alta' | 'media' | 'baixa';
export const PRIORIDADES: Record<Prioridade, string> = {
  alta: 'Prioridade alta',
  media: 'Prioridade média',
  baixa: 'Prioridade baixa',
};
export const PRIORIDADES_ORDEM: Prioridade[] = ['alta', 'media', 'baixa'];

export type Peca = 'arte' | 'rotulo' | 'etiqueta' | 'serigrafia';
export const PECAS: Record<Peca, string> = { arte: 'Arte', rotulo: 'Rótulo', etiqueta: 'Etiqueta', serigrafia: 'Serigrafia' };
export const PECAS_FORMULARIO: Peca[] = ['arte', 'rotulo', 'etiqueta'];
export const PECAS_LISTA: Peca[] = ['arte', 'rotulo', 'etiqueta', 'serigrafia'];

export type EtapaId =
  | 'prearte'
  | 'reg_prearte'
  | 'criacao'
  | 'sauana'
  | 'reg_final'
  | 'suprimentos'
  | 'laboratorio'
  | 'concluido';

export const ETAPAS: Record<EtapaId, { nome: string; setor: Setor | null }> = {
  // Fora do fluxo desde 2026-12-18 (decisão da PO): ficam só para ler o histórico antigo.
  prearte: { nome: 'Pré-arte (antiga)', setor: 'marketing' },
  reg_prearte: { nome: 'Reg. pré-arte (antiga)', setor: 'regulatorio' },
  criacao: { nome: 'Criação das peças', setor: 'marketing' },
  sauana: { nome: 'Aprovação da Sauana (antiga)', setor: 'marketing' },
  reg_final: { nome: 'Reg. arte final', setor: 'regulatorio' },
  suprimentos: { nome: 'Suprimentos', setor: 'suprimentos' },
  laboratorio: { nome: 'Laboratório', setor: 'laboratorio' },
  concluido: { nome: 'Concluído', setor: null },
};
/** Etapas com prazo (todas menos "concluído"), na ordem do fluxo. */
export const ETAPAS_COM_PRAZO: Exclude<EtapaId, 'concluido'>[] = [
  'criacao',
  'reg_final',
  'suprimentos',
  'laboratorio',
];

/**
 * Todo pedido começa na Criação das peças (decisão da PO, 2026-12-18): a pré-arte e o Reg. pré-arte
 * saíram do fluxo, a ficha técnica chega preenchida de outro sistema e a aprovação da Sauana
 * faz parte da Criação (é um aviso ao Marketing, sem travar o fluxo).
 * O Laboratório só entra quando o pedido tem etiqueta.
 */
export function montarPlano(pecas: Peca[], _alteracao = false): EtapaId[] {
  const plano: EtapaId[] = ['criacao', 'reg_final', 'suprimentos'];
  if (pecas.includes('etiqueta')) plano.push('laboratorio');
  plano.push('concluido');
  return plano;
}

/** Para onde o pedido volta quando o Laboratório abre NC contra um setor. */
export const ETAPA_DA_NC: Record<'marketing' | 'regulatorio' | 'suprimentos', EtapaId> = {
  marketing: 'criacao',
  regulatorio: 'reg_final',
  suprimentos: 'suprimentos',
};

export type Gravidade = 'leve' | 'moderada' | 'critica';
export const GRAVIDADES: Record<Gravidade, string> = { leve: 'Leve', moderada: 'Moderada', critica: 'Crítica' };

export type Arq = { id: string; nome: string; tipo: string; tamanho: number };

export type Pessoa = { email: string; nome: string; setor: Setor | null };

export type Usuario = Pessoa;

export type Campos = Record<string, string | string[]>;

export type FichaVersao = {
  v: number;
  em: number;
  por: string;
  nome: string;
  etapa: EtapaId | null;
  pedido: string | null; // código da solicitação
  pedidoId: string | null;
  campos: Campos;
  img: Arq | null;
  anexos: Arq[];
  /** Sistema de onde a ficha veio preenchida (ex.: 'Sistema de fichas técnicas (simulado)'). Ausente = salva na Central. */
  origem?: string | null;
};

export type RegEtapa = {
  etapa: EtapaId;
  inicio: number;
  fim: number | null;
  prazo: Prazo | null;
  prazoAte: number | null;
  respostaAte: number | null;
  assumidoEm: number | null;
  capa: string | null;
};

export type Historico = { em: number; por: string; nome: string; acao: string; obs?: string };
export type Comentario = { id: string; em: number; por: string; nome: string; texto: string; pedido?: string };
export type Devolucao = { em: number; por: string; nome: string; de: EtapaId; para: EtapaId; justificativa: string };
export type NC = {
  id: string;
  em: number;
  por: string;
  nome: string;
  setor: 'marketing' | 'regulatorio' | 'suprimentos';
  gravidade: Gravidade;
  descricao: string;
};
export type ArqHist = { peca: Peca; v: number; arquivo: Arq; em: number; por: string; nome: string };
export type Comparativo = {
  id: string;
  tipo: 'prearte' | 'versoes';
  peca: Peca;
  de: string;
  para: string;
  em: number;
  por: string;
  nome: string;
  texto: string;
  modelo: string;
};

export type Pedido = {
  id: string;
  codigo: string;
  produto: string;
  produtoKey: string;
  volumetria: number;
  quantidade: number | null;
  paises: string[];
  pais: string;
  /** Idiomas que a etiqueta precisa ter, conforme o cadastro por país no momento da abertura. */
  idiomasEtiqueta?: IdiomaPedido[];
  pecas: Peca[];
  tipo: string;
  exportacao: boolean;
  fluxo: 'arte' | 'exportacao';
  embarque: string | null; // AAAA-MM-DD
  /** Data em que quem pediu quer o processo todo concluído (AAAA-MM-DD). Define a prioridade. */
  dataDesejada: string | null;
  descricao: string;
  prioridade: Prioridade;
  anexos: Arq[];
  criadoEm: number;
  criadoPor: string;
  criadoPorNome: string;
  plano: EtapaId[];
  etapa: EtapaId;
  etapaDesde: number;
  prazoAte: number | null;
  prazoU: Prazo | null;
  respostaAte: number | null;
  assumidoPor: string | null;
  assumidoPorNome: string | null;
  assumidoEm: number | null;
  etapas: RegEtapa[];
  historico: Historico[];
  comentarios: Comentario[];
  devolucoes: Devolucao[];
  ncs: NC[];
  ajustes: number;
  fichaBase: Campos | null;
  fichas: FichaVersao[];
  /** Pré-arte: a parte de cada setor, com versões. Ausente em solicitações antigas. */
  preArte?: PreArte;
  arquivos: Partial<Record<Peca, Arq>>;
  arqHist: ArqHist[];
  comparativos: Comparativo[];
  alteracao: boolean;
  revisaoReg: { em: number; por: string; nome: string; motivo: string } | null;
  previsaoInicial: number;
  previsaoFim: number | null;
  concluidoEm: number | null;
};

export type StatusVersao = 'ativa' | 'substituida' | 'inativa';
export type Versao = {
  n: number;
  tipo: Peca;
  arquivo: Arq;
  pedido: string | null;
  pedidoId: string | null;
  em: number;
  por: string;
  nome: string;
  revisor: { email: string; nome: string } | null;
  paises: string[];
  status: StatusVersao;
  revisao: { em: number; por: string; nome: string; motivo: string; pedido: string } | null;
};

export type Produto = {
  key: string;
  nome: string;
  /** Código do produto (planilha de portfólio). Ausente em produto novo sem código. */
  codigo?: string | null;
  /** Linha do produto (ex.: GENOMA, MIRRA). */
  linha?: string;
  versoes: Versao[];
  fichas: FichaVersao[];
  comentarios: Comentario[];
  /** Dossiê, MSDS e CLV. Ausente em produtos gravados antes de 2026-12-10. */
  documentos?: DocProduto[];
};

export type TipoDoc = 'dossie' | 'msds' | 'clv';
export const DOCS_PRODUTO: Record<TipoDoc, { nome: string; ajuda: string; porPais: boolean }> = {
  dossie: { nome: 'Dossiê do produto', ajuda: 'Documento técnico completo do produto.', porPais: false },
  msds: { nome: 'MSDS (ficha de segurança)', ajuda: 'Ficha de informações de segurança. Informe a validade ou a data de revisão, se houver.', porPais: false },
  clv: { nome: 'CLV (certificado de livre venda)', ajuda: 'Um certificado por país ou conjunto de países, com a validade.', porPais: true },
};
export const DOCS_LISTA = Object.keys(DOCS_PRODUTO) as TipoDoc[];
/** Documentos do produto (decisão da PO, 2026-12-10): só o Regulatório anexa; só Comercial e Regulatório veem. */
export const SETORES_DOCS: Setor[] = ['regulatorio'];
export const SETORES_VEEM_DOCS: Setor[] = ['regulatorio', 'comercial'];
export const podeVerDocs = (setor: Setor | null | undefined) => !!setor && SETORES_VEEM_DOCS.includes(setor);

export type DocProduto = {
  id: string;
  tipo: TipoDoc;
  n: number;
  arquivo: Arq;
  paises: string[];
  /** AAAA-MM-DD ou null. */
  validade: string | null;
  obs: string;
  em: number;
  por: string;
  nome: string;
  /** Vigente: o último do tipo (e dos mesmos países). Substituído: só para consulta. */
  status: 'vigente' | 'substituido';
  /** Avisos de validade já enviados, para não repetir. */
  avisosValidade?: FaseValidade[];
};

/** "60": faltam até 60 dias. "vencido": a validade passou. */
export type FaseValidade = '60' | 'vencido';
export const DIAS_AVISO_VALIDADE = 60;

export type Aviso = {
  id: string;
  em: number;
  por: string;
  nome: string;
  titulo: string;
  texto: string;
  pedidoId: string | null;
  produto: string | null;
  setores: Setor[];
  dispensadoPor: string[];
};

export type ConfigPrazos = {
  etapas: Record<'resposta' | Exclude<EtapaId, 'concluido'>, Record<Prioridade, Prazo>>;
  em: number | null;
  por: string | null;
  porNome: string | null;
};

export const PAISES = [
  'Brasil',
  'Alemanha',
  'Angola',
  'Arábia Saudita',
  'Argentina',
  'Austrália',
  'Bolívia',
  'Canadá',
  'Chile',
  'China',
  'Colômbia',
  'Emirados Árabes Unidos',
  'Equador',
  'Eslovênia',
  'Espanha',
  'Estados Unidos',
  'França',
  'Israel',
  'Itália',
  'Japão',
  'Lituânia',
  'México',
  'Moçambique',
  'Paraguai',
  'Peru',
  'Polônia',
  'Portugal',
  'Reino Unido',
  'Romênia',
  'Uruguai',
  'Outro',
];

/** Chave do produto: sem acento, em minúsculas e com hífens. */
export function chaveProduto(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Conjunto de países como chave (para "mesmo tipo e mesmo conjunto de países"). */
export function chavePaises(paises: string[]): string {
  return [...paises].sort((a, b) => a.localeCompare(b)).join('|');
}
