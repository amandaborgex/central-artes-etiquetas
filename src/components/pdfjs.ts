'use client';

// pdf.js no navegador: mostra PDFs na página, faz capas (1ª página) e o "Baixar imagem (PNG)".
type PdfJs = typeof import('pdfjs-dist');
let carregando: Promise<PdfJs> | null = null;

function pdfjs(): Promise<PdfJs> {
  carregando ??= import('pdfjs-dist').then((m) => {
    m.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    return m;
  });
  return carregando;
}

export async function abrirPdf(url: string) {
  const m = await pdfjs();
  return m.getDocument({ url }).promise;
}

export async function renderizarPagina(
  doc: Awaited<ReturnType<typeof abrirPdf>>,
  n: number,
  larguraAlvo: number,
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const escala = Math.min(3, larguraAlvo / base.width);
  const vp = page.getViewport({ scale: escala });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  await page.render({ canvas, viewport: vp }).promise;
  return canvas;
}

/** Imagem PNG da peça: imagens são redesenhadas; PDFs, a 1ª página em alta resolução. */
export async function baixarPng(url: string, tipo: string, nome: string) {
  let canvas: HTMLCanvasElement;
  if (tipo === 'application/pdf') {
    const doc = await abrirPdf(url);
    canvas = await renderizarPagina(doc, 1, 2400);
  } else {
    const img = new Image();
    img.src = url;
    await img.decode();
    canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
  }
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome.replace(/\.[^.]+$/, '') + '.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
