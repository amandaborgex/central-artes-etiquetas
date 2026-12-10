// Pré-arte (decisão da PO, 2026-12-10): deixa de ser imagem e passa a ser um formulário, como a
// ficha técnica, em que cada setor preenche a parte de sua responsabilidade. Objetivo: a arte
// chegar à criação com tudo certo e precisar de menos ajustes.
// [a confirmar com a planilha Excel usada hoje]: setores, campos e obrigatórios abaixo foram
// montados sem a planilha e devem ser ajustados a ela.

import type { CampoFicha } from './ficha';
import type { Campos, Pedido, Setor } from './tipos';

export type CampoPreArte = CampoFicha & { obrigatorio?: boolean };
export type SecaoPreArte = { setor: Setor; titulo: string; ajuda: string; campos: CampoPreArte[] };

export const SECOES_PREARTE: SecaoPreArte[] = [
  {
    setor: 'comercial',
    titulo: 'Comercial',
    ajuda: 'Para quem e onde o produto será vendido.',
    campos: [
      { k: 'canal', rotulo: 'Canal de venda', tipo: 'multi', opcoes: ['Salão', 'Varejo', 'E-commerce', 'Distribuidor', 'Exportação'], obrigatorio: true },
      { k: 'publico', rotulo: 'Público-alvo', tipo: 'texto', obrigatorio: true },
      { k: 'idiomas', rotulo: 'Idiomas da embalagem', tipo: 'texto', obrigatorio: true },
      { k: 'ean', rotulo: 'Código de barras (EAN)', tipo: 'texto' },
      { k: 'obsComercial', rotulo: 'Observações do Comercial', tipo: 'longo' },
    ],
  },
  {
    setor: 'marketing',
    titulo: 'Marketing',
    ajuda: 'O que a arte deve comunicar.',
    campos: [
      { k: 'nomeComercial', rotulo: 'Nome comercial na embalagem', tipo: 'texto', obrigatorio: true },
      { k: 'claims', rotulo: 'Claims e benefícios a destacar', tipo: 'longo', obrigatorio: true },
      { k: 'referenciasVisuais', rotulo: 'Referências visuais (cores, linha, estilo)', tipo: 'longo' },
      { k: 'obsMarketing', rotulo: 'Observações do Marketing', tipo: 'longo' },
    ],
  },
  {
    setor: 'laboratorio',
    titulo: 'Laboratório de CQ',
    ajuda: 'Dados técnicos da fórmula que vão na embalagem.',
    campos: [
      { k: 'inci', rotulo: 'Composição (INCI)', tipo: 'longo', obrigatorio: true },
      { k: 'conteudoLiquido', rotulo: 'Conteúdo líquido', tipo: 'texto', obrigatorio: true },
      { k: 'validadeProduto', rotulo: 'Prazo de validade / PAO', tipo: 'texto', obrigatorio: true },
      { k: 'armazenamento', rotulo: 'Condições de armazenamento', tipo: 'texto' },
      { k: 'obsLaboratorio', rotulo: 'Observações do Laboratório', tipo: 'longo' },
    ],
  },
  {
    setor: 'regulatorio',
    titulo: 'Regulatório',
    ajuda: 'Textos legais obrigatórios.',
    campos: [
      { k: 'categoria', rotulo: 'Categoria / grau de risco', tipo: 'multi', opcoes: ['Grau 1', 'Grau 2'], obrigatorio: true },
      { k: 'registro', rotulo: 'Nº de notificação ou registro', tipo: 'texto' },
      { k: 'modoUso', rotulo: 'Modo de uso', tipo: 'longo', obrigatorio: true },
      { k: 'advertencias', rotulo: 'Advertências e precauções', tipo: 'longo', obrigatorio: true },
      { k: 'dadosLegais', rotulo: 'Fabricante, responsável técnico e SAC', tipo: 'longo', obrigatorio: true },
    ],
  },
  {
    setor: 'suprimentos',
    titulo: 'Suprimentos',
    ajuda: 'Embalagem e área de impressão.',
    campos: [
      { k: 'embalagem', rotulo: 'Embalagem (frasco, pote, bisnaga…)', tipo: 'texto', obrigatorio: true },
      { k: 'fornecedor', rotulo: 'Fornecedor da embalagem', tipo: 'texto' },
      { k: 'areaImpressao', rotulo: 'Área de impressão (dimensões)', tipo: 'texto', obrigatorio: true },
      { k: 'faca', rotulo: 'Faca / gabarito disponível?', tipo: 'simnao', obrigatorio: true },
      { k: 'obsSuprimentos', rotulo: 'Observações de Suprimentos', tipo: 'longo' },
    ],
  },
];

export const SETORES_PREARTE = SECOES_PREARTE.map((s) => s.setor);
export const secaoDoSetor = (setor: Setor | null | undefined) => SECOES_PREARTE.find((s) => s.setor === setor);

/** Uma versão da parte de um setor. */
export type ParteVersao = { v: number; em: number; por: string; nome: string; campos: Campos };
export type PreArte = Partial<Record<Setor, ParteVersao[]>>;

const LIMITE = 5000;
/** Aceita só os campos da parte do setor, com os tipos certos. */
export function limparParte(secao: SecaoPreArte, entrada: unknown): Campos {
  const out: Campos = {};
  if (!entrada || typeof entrada !== 'object') return out;
  const e = entrada as Record<string, unknown>;
  for (const c of secao.campos) {
    const v = e[c.k];
    if (c.tipo === 'multi') {
      if (Array.isArray(v)) {
        const vs = v.filter((x): x is string => typeof x === 'string' && (c.opcoes ?? []).includes(x));
        if (vs.length) out[c.k] = [...new Set(vs)];
      }
    } else if (c.tipo === 'simnao') {
      if (v === 'sim' || v === 'nao') out[c.k] = v;
    } else if (typeof v === 'string' && v.trim()) {
      out[c.k] = v.trim().slice(0, LIMITE);
    }
  }
  return out;
}

const vazio = (v: Campos[string] | undefined) => v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
export function faltandoNaParte(secao: SecaoPreArte, campos: Campos | undefined): string[] {
  return secao.campos.filter((c) => c.obrigatorio && vazio(campos?.[c.k])).map((c) => c.rotulo);
}

export const parteAtual = (p: Pedido, setor: Setor) => p.preArte?.[setor]?.at(-1) ?? null;

/** Situação de cada setor: completo, incompleto (salvo sem os obrigatórios) ou pendente. */
export function situacaoPreArte(p: Pedido) {
  return SECOES_PREARTE.map((s) => {
    const atual = parteAtual(p, s.setor);
    const faltam = faltandoNaParte(s, atual?.campos);
    return { secao: s, atual, faltam, completa: atual !== null && faltam.length === 0 };
  });
}

/** A parte deste setor ainda falta e ainda dá para preencher: entra na fila do setor. */
export function preArtePendenteDoSetor(p: Pedido, setor: Setor | null | undefined): boolean {
  const secao = secaoDoSetor(setor);
  if (!secao || !preArteEditavel(p)) return false;
  const atual = parteAtual(p, secao.setor);
  return atual === null || faltandoNaParte(secao, atual.campos).length > 0;
}

/** Cada setor edita a sua parte só antes de a arte chegar, nas etapas de pré-arte. */
export function preArteEditavel(p: Pedido): boolean {
  return (p.etapa === 'prearte' || p.etapa === 'reg_prearte') && p.arqHist.length === 0;
}
