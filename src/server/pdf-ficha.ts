import 'server-only';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import { GRUPOS_FICHA, valorTexto } from '@/lib/ficha';
import { fmtData, fmtDataHora } from '@/lib/tempo';
import type { Arq, FichaVersao } from '@/lib/tipos';
import { lerBytes } from './db';

// PDF da ficha técnica com anexos: 1ª página no formato da ficha da Ybera, depois uma página por
// anexo (imagens inteiras; de PDFs, até 12 páginas de cada), outros formatos listados no fim,
// rodapé com data de geração e número da página.

const A4: [number, number] = [595.28, 841.89];
const M = 40;
const MAX_PAGINAS_PDF = 12;

/** As fontes padrão do PDF só têm WinAnsi: troca o que ficar de fora. */
function limpo(s: string): string {
  return s
    .replace(/→/g, '->')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, '?');
}

function quebrar(t: string, font: PDFFont, size: number, largura: number): string[] {
  const out: string[] = [];
  for (const par of limpo(t).split('\n')) {
    let linha = '';
    for (const palavra of par.split(' ')) {
      const tentativa = linha ? `${linha} ${palavra}` : palavra;
      if (font.widthOfTextAtSize(tentativa, size) <= largura) linha = tentativa;
      else {
        if (linha) out.push(linha);
        linha = palavra;
        while (font.widthOfTextAtSize(linha, size) > largura && linha.length > 1) {
          let corte = linha.length - 1;
          while (corte > 1 && font.widthOfTextAtSize(linha.slice(0, corte), size) > largura) corte--;
          out.push(linha.slice(0, corte));
          linha = linha.slice(corte);
        }
      }
    }
    out.push(linha);
  }
  return out;
}

export type EntradaPdf = {
  produto: string;
  codigo: string | null;
  ficha: FichaVersao | null;
  anexos: { rotulo: string; arq: Arq }[];
  preArte?: { titulo: string; quem: string; linhas: [string, string][] }[];
  agora: number;
};

export async function gerarPdfFicha(e: EntradaPdf): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(limpo(`Ficha técnica - ${e.produto}`));
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const largura = A4[0] - 2 * M;

  let page = doc.addPage(A4);
  let y = A4[1] - M;

  // Cabeçalho preto.
  page.drawRectangle({ x: 0, y: A4[1] - 70, width: A4[0], height: 70, color: rgb(0, 0, 0) });
  page.drawText('YBERA GROUP', { x: M, y: A4[1] - 43, size: 16, font: bold, color: rgb(1, 1, 1) });
  const titulo = 'FICHA TÉCNICA';
  page.drawText(limpo(titulo), { x: A4[0] - M - bold.widthOfTextAtSize(limpo(titulo), 16), y: A4[1] - 43, size: 16, font: bold, color: rgb(1, 1, 1) });
  y = A4[1] - 92;
  const meta = [
    `Revisão: ${e.ficha ? e.ficha.v : '-'}`,
    `Data: ${e.ficha ? fmtData(e.ficha.em) : '-'}`,
    `Produto: ${e.produto}`,
    `Solicitação: ${e.ficha?.pedido ?? e.codigo ?? '-'}`,
  ].join('    ');
  for (const l of quebrar(meta, bold, 10, largura)) {
    page.drawText(l, { x: M, y, size: 10, font: bold });
    y -= 14;
  }
  y -= 6;

  const novaPagina = () => {
    page = doc.addPage(A4);
    y = A4[1] - M;
  };
  const espaco = (h: number) => {
    if (y - h < M + 20) novaPagina();
  };

  if (!e.ficha) {
    page.drawText(limpo('Ficha técnica ainda não preenchida.'), { x: M, y, size: 10, font: reg });
    y -= 16;
  } else {
    for (const g of GRUPOS_FICHA) {
      espaco(30);
      page.drawRectangle({ x: M, y: y - 4, width: largura, height: 16, color: rgb(0.11, 0.17, 0.33) });
      page.drawText(limpo(g.titulo.toUpperCase()), { x: M + 6, y, size: 9, font: bold, color: rgb(1, 1, 1) });
      y -= 20;
      for (const c of g.campos) {
        const v = valorTexto(c, e.ficha.campos[c.k]) || '-';
        const linhas = quebrar(v, reg, 9, largura - 150);
        espaco(linhas.length * 12 + 4);
        page.drawText(limpo(c.rotulo), { x: M + 4, y, size: 9, font: bold });
        for (const l of linhas) {
          page.drawText(l, { x: M + 150, y, size: 9, font: reg });
          y -= 12;
        }
        y -= 2;
      }
      y -= 6;
    }
    if (e.ficha.img) {
      const img = await embutirImagem(doc, e.ficha.img);
      if (img) {
        const esc = Math.min(largura / img.width, 260 / img.height, 1);
        espaco(img.height * esc + 24);
        page.drawText(limpo('Imagem 3D'), { x: M, y, size: 9, font: bold });
        y -= 8 + img.height * esc;
        page.drawImage(img, { x: M, y, width: img.width * esc, height: img.height * esc });
        y -= 10;
      }
    }
  }


  // Pré-arte: a parte de cada setor.
  if (e.preArte?.length) {
    espaco(40);
    y -= 6;
    page.drawText(limpo('PRÉ-ARTE (CADA SETOR PREENCHE A SUA PARTE)'), { x: M, y, size: 11, font: bold });
    y -= 18;
    for (const s of e.preArte) {
      espaco(30);
      page.drawRectangle({ x: M, y: y - 4, width: largura, height: 16, color: rgb(0.11, 0.17, 0.33) });
      page.drawText(limpo(`${s.titulo.toUpperCase()}  ·  ${s.quem}`), { x: M + 6, y, size: 9, font: bold, color: rgb(1, 1, 1) });
      y -= 20;
      for (const [rotulo, valor] of s.linhas) {
        const linhas = quebrar(valor || '-', reg, 9, largura - 150);
        espaco(linhas.length * 12 + 4);
        page.drawText(limpo(rotulo), { x: M + 4, y, size: 9, font: bold });
        for (const l of linhas) {
          page.drawText(l, { x: M + 150, y, size: 9, font: reg });
          y -= 12;
        }
        y -= 2;
      }
      y -= 6;
    }
  }

  // Uma página por anexo.
  const outros: { rotulo: string; arq: Arq }[] = [];
  for (const a of e.anexos) {
    const bytes = await lerBytes(a.arq.id);
    if (!bytes) {
      outros.push(a);
      continue;
    }
    if (a.arq.tipo === 'application/pdf') {
      try {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const n = Math.min(src.getPageCount(), MAX_PAGINAS_PDF);
        const embutidas = await doc.embedPages(src.getPages().slice(0, n));
        embutidas.forEach((emb, i) => {
          const pg = doc.addPage(A4);
          rotuloAnexo(pg, bold, `${a.rotulo}: ${a.arq.nome}${n > 1 ? ` (página ${i + 1} de ${src.getPageCount()})` : ''}`);
          const esc = Math.min(largura / emb.width, (A4[1] - 2 * M - 40) / emb.height);
          pg.drawPage(emb, { x: M + (largura - emb.width * esc) / 2, y: M + 20, width: emb.width * esc, height: emb.height * esc });
        });
        continue;
      } catch {
        outros.push(a);
        continue;
      }
    }
    const img = await embutirImagem(doc, a.arq, bytes);
    if (img) {
      const pg = doc.addPage(A4);
      rotuloAnexo(pg, bold, `${a.rotulo}: ${a.arq.nome}`);
      const esc = Math.min(largura / img.width, (A4[1] - 2 * M - 40) / img.height, 1);
      pg.drawImage(img, { x: M + (largura - img.width * esc) / 2, y: A4[1] - M - 30 - img.height * esc, width: img.width * esc, height: img.height * esc });
    } else outros.push(a);
  }

  if (outros.length) {
    novaPagina();
    page.drawText(limpo('Outros arquivos (formato sem visualização no PDF)'), { x: M, y, size: 12, font: bold });
    y -= 20;
    for (const a of outros) {
      espaco(14);
      page.drawText(limpo(`- ${a.rotulo}: ${a.arq.nome}`), { x: M, y, size: 9, font: reg });
      y -= 13;
    }
  }

  const paginas = doc.getPages();
  const gerado = limpo(`Gerado em ${fmtDataHora(e.agora)}`);
  paginas.forEach((pg, i) => {
    const t = limpo(`Página ${i + 1} de ${paginas.length}`);
    pg.drawText(gerado, { x: M, y: 20, size: 8, font: reg, color: rgb(0.35, 0.35, 0.35) });
    pg.drawText(t, { x: A4[0] - M - reg.widthOfTextAtSize(t, 8), y: 20, size: 8, font: reg, color: rgb(0.35, 0.35, 0.35) });
  });
  return doc.save();
}

function rotuloAnexo(pg: PDFPage, font: PDFFont, t: string) {
  pg.drawText(limpo(t).slice(0, 110), { x: M, y: A4[1] - M, size: 10, font });
}

async function embutirImagem(doc: PDFDocument, a: Arq, bytesOpcional?: Uint8Array) {
  const bytes = bytesOpcional ?? (await lerBytes(a.id));
  if (!bytes) return null;
  try {
    if (a.tipo === 'image/png') return await doc.embedPng(bytes);
    if (a.tipo === 'image/jpeg') return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
  return null;
}
