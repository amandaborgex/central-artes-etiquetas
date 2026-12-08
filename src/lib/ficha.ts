import type { Arq, Campos, FichaVersao } from './tipos';

export type TipoCampo = 'texto' | 'longo' | 'multi' | 'simnao';
export type CampoFicha = { k: string; rotulo: string; tipo: TipoCampo; opcoes?: string[] };
export type GrupoFicha = { id: string; titulo: string; campos: CampoFicha[] };

/** Formato da ficha técnica da Ybera. */
export const GRUPOS_FICHA: GrupoFicha[] = [
  {
    id: 'comunicar',
    titulo: 'O que a arte deve comunicar',
    campos: [{ k: 'mensagem', rotulo: 'Mensagem principal', tipo: 'longo' }],
  },
  {
    id: 'produto',
    titulo: 'Produto',
    campos: [
      { k: 'nome', rotulo: 'Nome', tipo: 'texto' },
      { k: 'marca', rotulo: 'Marca', tipo: 'texto' },
      { k: 'linha', rotulo: 'Linha', tipo: 'texto' },
      { k: 'sublinha', rotulo: 'Sublinha', tipo: 'texto' },
      { k: 'funcao', rotulo: 'Função/ação', tipo: 'texto' },
      { k: 'caracteristicas', rotulo: 'Características', tipo: 'multi', opcoes: ['Cápsula', 'Creme', 'Líquido', 'Outro'] },
      { k: 'outraCaracteristica', rotulo: 'Outra característica', tipo: 'texto' },
    ],
  },
  {
    id: 'frasco',
    titulo: 'Frasco',
    campos: [
      { k: 'tipoFrasco', rotulo: 'Tipo de frasco', tipo: 'texto' },
      { k: 'volume', rotulo: 'Volume', tipo: 'texto' },
      { k: 'corFrasco', rotulo: 'Cor do frasco', tipo: 'texto' },
      { k: 'tipoValvula', rotulo: 'Tipo de válvula', tipo: 'texto' },
      { k: 'corValvula', rotulo: 'Cor da válvula', tipo: 'texto' },
      { k: 'detalheEspecial', rotulo: 'Detalhe especial', tipo: 'texto' },
      { k: 'obsFrasco', rotulo: 'Observações', tipo: 'longo' },
    ],
  },
  {
    id: 'impressao',
    titulo: 'Impressão do frasco',
    campos: [
      { k: 'tipoImpressao', rotulo: 'Tipo', tipo: 'multi', opcoes: ['Silk', 'Rótulo', 'Sleeve', 'Outro'] },
      { k: 'tamanhoImpressao', rotulo: 'Tamanho da impressão', tipo: 'texto' },
      { k: 'tipoAdesivo', rotulo: 'Tipo de adesivo', tipo: 'texto' },
      { k: 'acabamentoImpressao', rotulo: 'Acabamento especial', tipo: 'texto' },
      { k: 'coresImpressao', rotulo: 'Cores da impressão', tipo: 'texto' },
    ],
  },
  {
    id: 'cartucho',
    titulo: 'Cartucho ou caixa',
    campos: [
      { k: 'temCartucho', rotulo: 'Tem cartucho ou caixa?', tipo: 'simnao' },
      { k: 'impressaoInterna', rotulo: 'Impressão interna?', tipo: 'simnao' },
      { k: 'dimensoes', rotulo: 'Dimensões', tipo: 'texto' },
      { k: 'tipoPapel', rotulo: 'Tipo de papel', tipo: 'texto' },
      { k: 'coresCartucho', rotulo: 'Cores da impressão', tipo: 'texto' },
      { k: 'acabamentoCartucho', rotulo: 'Acabamento especial', tipo: 'texto' },
    ],
  },
  {
    id: 'selo',
    titulo: 'Selo e proteção',
    campos: [
      { k: 'seloInducao', rotulo: 'Selo de indução?', tipo: 'simnao' },
      { k: 'protecao', rotulo: 'Proteção', tipo: 'texto' },
    ],
  },
  {
    id: 'responsaveis',
    titulo: 'Responsáveis',
    campos: [
      { k: 'solicitante', rotulo: 'Solicitante', tipo: 'texto' },
      { k: 'designer', rotulo: 'Designer responsável', tipo: 'texto' },
      { k: 'revisao', rotulo: 'Revisão', tipo: 'texto' },
      { k: 'regulatorio', rotulo: 'Regulatório', tipo: 'texto' },
    ],
  },
];

export const CAMPOS_FICHA: CampoFicha[] = GRUPOS_FICHA.flatMap((g) => g.campos);
const POR_CHAVE = new Map(CAMPOS_FICHA.map((c) => [c.k, c]));

const LIMITE = 5000;

/** Aceita só os campos conhecidos, com os tipos certos. Usado no servidor antes de gravar. */
export function limparCampos(entrada: unknown): Campos {
  const out: Campos = {};
  if (!entrada || typeof entrada !== 'object') return out;
  for (const [k, v] of Object.entries(entrada as Record<string, unknown>)) {
    const c = POR_CHAVE.get(k);
    if (!c) continue;
    if (c.tipo === 'multi') {
      if (Array.isArray(v)) {
        const vs = v.filter((x): x is string => typeof x === 'string' && (c.opcoes ?? []).includes(x));
        if (vs.length) out[k] = [...new Set(vs)];
      }
    } else if (c.tipo === 'simnao') {
      if (v === 'sim' || v === 'nao') out[k] = v;
    } else if (typeof v === 'string' && v.trim()) {
      out[k] = v.slice(0, LIMITE);
    }
  }
  return out;
}

export function valorTexto(c: CampoFicha, v: string | string[] | undefined): string {
  if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (c.tipo === 'simnao') return v === 'sim' ? 'Sim' : v === 'nao' ? 'Não' : v;
  return v;
}

export type MudancaFicha =
  | { tipo: 'campo'; rotulo: string; grupo: string; antes: string; depois: string }
  | { tipo: 'anexo'; acao: 'incluido' | 'removido'; nome: string }
  | { tipo: 'img'; antes: string; depois: string };

/** O que mudou entre duas versões da ficha (campo a campo e nos anexos). */
export function diferencasFicha(antes: Pick<FichaVersao, 'campos' | 'anexos' | 'img'> | null, depois: Pick<FichaVersao, 'campos' | 'anexos' | 'img'>): MudancaFicha[] {
  const out: MudancaFicha[] = [];
  for (const g of GRUPOS_FICHA) {
    for (const c of g.campos) {
      const a = valorTexto(c, antes?.campos[c.k]);
      const d = valorTexto(c, depois.campos[c.k]);
      if (a !== d) out.push({ tipo: 'campo', rotulo: c.rotulo, grupo: g.titulo, antes: a, depois: d });
    }
  }
  const ids = (l: Arq[]) => new Set(l.map((x) => x.id));
  const idsA = ids(antes?.anexos ?? []);
  const idsD = ids(depois.anexos);
  for (const x of depois.anexos) if (!idsA.has(x.id)) out.push({ tipo: 'anexo', acao: 'incluido', nome: x.nome });
  for (const x of antes?.anexos ?? []) if (!idsD.has(x.id)) out.push({ tipo: 'anexo', acao: 'removido', nome: x.nome });
  if ((antes?.img?.id ?? null) !== (depois.img?.id ?? null)) {
    out.push({ tipo: 'img', antes: antes?.img?.nome ?? '', depois: depois.img?.nome ?? '' });
  }
  return out;
}
