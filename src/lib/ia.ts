import { CAMPOS_FICHA, valorTexto } from './ficha';
import type { ArquivoMeta } from './repo';
import type { Campos } from './tipos';

// Encaixe da comparação de artes por IA (conferência dupla, seção 11 do PROMPT).
// Hoje: comparador SIMULADO e determinístico, que só olha metadados (nome, tamanho, hash) e
// nunca descreve o conteúdo visual que não leu. O modelo real com visão entra aqui depois
// (PDF → imagens das páginas 1 a 3, prompts abaixo), sem mudar as telas.

export const AVISO_IA = 'A IA pode errar; a aprovação continua sendo de cada setor.';

export const PROMPT_PREARTE = `Você confere uma peça de embalagem de cosmético contra a ficha técnica e os anexos de referência.
Liste, em tópicos curtos:
1. O que a ficha ou os anexos pedem e não aparece na peça.
2. O que está diferente (nome, marca, linha, volume, cores, válvula, textos, mensagem, selos, layout).
3. O que a peça tem a mais.
Depois, a seção "Pontos para conferir com atenção", só com o que tem impacto regulatório.
Não aponte diferenças de estilo entre um esboço e a arte final.
Se não houver diferenças, responda só "A peça segue a ficha técnica".
Não invente: se algo estiver ilegível, diga que está ilegível.`;

export const PROMPT_VERSOES = `Compare a versão anterior e a nova de uma peça de embalagem.
Liste cada diferença em uma linha, no formato "antes → depois": textos, números, INCI, advertências,
idioma, cores, logos, selos, código de barras, posição e medidas.
No fim, os pontos com impacto regulatório.
Se não houver diferenças, responda só "Nenhuma diferença visível encontrada".
Não invente: se algo estiver ilegível, diga que está ilegível.`;

export type EntradaPreArte = { campos: Campos; preArtes: ArquivoMeta[]; peca: ArquivoMeta };
export type EntradaVersoes = { anterior: ArquivoMeta; nova: ArquivoMeta };

export interface Comparador {
  readonly modelo: string;
  compararComPreArte(e: EntradaPreArte): Promise<string>;
  compararVersoes(e: EntradaVersoes): Promise<string>;
}

function kb(n: number): string {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export class ComparadorSimulado implements Comparador {
  readonly modelo = 'simulado';

  async compararComPreArte(e: EntradaPreArte): Promise<string> {
    const itens = CAMPOS_FICHA.map((c) => [c.rotulo, valorTexto(c, e.campos[c.k])] as const).filter(([, v]) => v);
    const linhas = [
      'Modo simulado: o modelo com visão ainda não está ligado, então o conteúdo da imagem não foi lido. Nada abaixo afirma o que a peça mostra.',
      '',
      `Peça conferida: ${e.peca.nome}`,
      e.preArtes.length ? `Anexos de referência: ${e.preArtes.map((a) => a.nome).join(', ')}` : 'Anexos de referência: nenhum.',
      '',
      'Itens da ficha para conferir na peça:',
      ...(itens.length ? itens.map(([r, v]) => `- ${r}: ${v}`) : ['- A ficha não tem campos preenchidos.']),
      '',
      'Pontos para conferir com atenção:',
      '- Nome do produto, volume e unidade iguais aos da ficha.',
      '- Advertências, INCI e textos obrigatórios do país de destino.',
    ];
    return linhas.join('\n');
  }

  async compararVersoes(e: EntradaVersoes): Promise<string> {
    if (e.anterior.sha256 === e.nova.sha256) return 'Nenhuma diferença visível encontrada';
    return [
      'Modo simulado: o modelo com visão ainda não está ligado. Só foi possível ver que os arquivos são diferentes; o conteúdo não foi lido.',
      '',
      `Arquivo: ${e.anterior.nome} → ${e.nova.nome}`,
      `Tamanho: ${kb(e.anterior.tamanho)} → ${kb(e.nova.tamanho)}`,
      '',
      'Pontos com impacto regulatório: conferir textos, advertências, INCI e código de barras nas duas versões.',
    ].join('\n');
  }
}
