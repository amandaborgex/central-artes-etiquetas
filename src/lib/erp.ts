// Integração com o ERP (pedido da PO, 2026-12-14): os dados do produto, como a volumetria,
// vêm do ERP pelo código do produto. Por enquanto é SIMULADA: os dados saem da planilha de
// portfólio, com a volumetria lida do nome (ex.: "500ML", "1KG"). O ERP real entra aqui,
// atrás da interface `Erp`, sem mudar telas nem regras.
import { PRODUTOS_PLANILHA } from './produtos-planilha';

export type UnidadeErp = 'ml' | 'g';

export type ProdutoErp = {
  codigo: string;
  descricao: string;
  /** Volumetria na unidade do ERP (ml ou g). Null quando o ERP não tem (ex.: kits). */
  volumetria: number | null;
  unidade: UnidadeErp | null;
};

export interface Erp {
  /** Nome que aparece na tela, ex.: "ERP (simulado)". */
  readonly fonte: string;
  buscarPorCodigo(codigo: string): Promise<ProdutoErp | null>;
}

/** Lê a última medida do nome: 500ML, 1L, 250G, 1KG (L e KG viram ml e g). */
export function volumeDoNome(nome: string): { volumetria: number; unidade: UnidadeErp } | null {
  const ms = [...nome.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|l|kg|g)(?![a-z])/gi)];
  const m = ms.at(-1);
  if (!m) return null;
  const n = Number(m[1]!.replace(',', '.'));
  const u = m[2]!.toLowerCase();
  if (!(n > 0)) return null;
  if (u === 'l') return { volumetria: n * 1000, unidade: 'ml' };
  if (u === 'kg') return { volumetria: n * 1000, unidade: 'g' };
  return { volumetria: n, unidade: u as UnidadeErp };
}

export class ErpSimulado implements Erp {
  readonly fonte = 'ERP (simulado)';
  private readonly porCodigo = new Map<string, ProdutoErp>();

  constructor() {
    for (const p of PRODUTOS_PLANILHA) {
      if (!p.codigo) continue;
      const v = volumeDoNome(p.nome);
      this.porCodigo.set(p.codigo, { codigo: p.codigo, descricao: p.nome, volumetria: v?.volumetria ?? null, unidade: v?.unidade ?? null });
    }
  }

  async buscarPorCodigo(codigo: string): Promise<ProdutoErp | null> {
    return this.porCodigo.get(codigo.trim()) ?? null;
  }
}

export const erpPadrao: Erp = new ErpSimulado();

/** Resposta da consulta ao ERP para a tela da solicitação. */
export type ConsultaErp =
  | { encontrado: true; fonte: string; codigo: string; descricao: string; volumetria: number | null; unidade: UnidadeErp | null }
  | { encontrado: false; fonte: string; motivo: string };
