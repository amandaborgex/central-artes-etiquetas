// Ficha técnica vinda de outro sistema (decisão da PO, 2026-12-18): a ficha chega preenchida
// e o Marketing só revisa. Por enquanto a integração é SIMULADA: os dados saem da planilha de
// portfólio (nome, linha e volume lido do nome). O sistema real entra aqui, atrás da interface
// `FonteFicha`, sem mudar telas nem regras. [a confirmar: qual sistema, forma de acesso e quem libera]
import { volumeDoNome } from './erp';
import { PRODUTOS_PLANILHA } from './produtos-planilha';
import type { Campos } from './tipos';

export interface FonteFicha {
  /** Nome que aparece na tela e no histórico, ex.: "Sistema de fichas técnicas (simulado)". */
  readonly fonte: string;
  /** Busca a ficha pelo código do produto. Null quando o sistema não tem a ficha. */
  buscarPorCodigo(codigo: string): Promise<Campos | null>;
}

function fmtVolume(nome: string): string | null {
  const v = volumeDoNome(nome);
  if (!v) return null;
  return `${String(v.volumetria).replace('.', ',')} ${v.unidade}`;
}

export class FonteFichaSimulada implements FonteFicha {
  readonly fonte = 'Sistema de fichas técnicas (simulado)';
  private readonly porCodigo = new Map<string, Campos>();

  constructor() {
    for (const p of PRODUTOS_PLANILHA) {
      if (!p.codigo) continue;
      const campos: Campos = { nome: p.nome, linha: p.linha };
      const vol = fmtVolume(p.nome);
      if (vol) campos.volume = vol;
      this.porCodigo.set(p.codigo, campos);
    }
  }

  async buscarPorCodigo(codigo: string): Promise<Campos | null> {
    const c = this.porCodigo.get(codigo.trim());
    return c ? { ...c } : null;
  }
}

export const fonteFichaPadrao: FonteFicha = new FonteFichaSimulada();
