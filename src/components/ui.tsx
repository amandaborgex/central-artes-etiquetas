'use client';

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import type { Estado } from '@/lib/servico';
import { diasUteisEntre, fmtData, situacaoPrazo } from '@/lib/tempo';
import { paisesDisponiveis } from '@/lib/idiomas';
import { ETAPAS, type Arq, type Pedido, type Prioridade } from '@/lib/tipos';
import { abrirPdf, renderizarPagina } from './pdfjs';

// ---------- contexto da aplicação ----------

export type EstadoCliente = Estado & { versao: number };

export type Central = {
  estado: EstadoCliente;
  agora: number;
  acao: <T = unknown>(comando: string, dados: Record<string, unknown>) => Promise<T>;
  enviarArquivo: (f: File) => Promise<Arq>;
  abrirPedido: (id: string | null) => void;
  abrirProduto: (key: string | null) => void;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
};

export const CentralCtx = createContext<Central | null>(null);
export function useCentral(): Central {
  const c = useContext(CentralCtx);
  if (!c) throw new Error('Fora da Central');
  return c;
}

export function urlArquivo(a: Pick<Arq, 'id'>, baixar = false) {
  return `/api/arquivos/${a.id}${baixar ? '?baixar=1' : ''}`;
}

// ---------- regras de exibição do pedido ----------

export function atrasado(p: Pedido, agora: number): boolean {
  return p.etapa !== 'concluido' && p.prazoAte !== null && agora > p.prazoAte;
}
export function semResposta(p: Pedido, agora: number): boolean {
  return p.etapa !== 'concluido' && !p.assumidoPor && p.respostaAte !== null && agora > p.respostaAte;
}

export function Prazo({ p, agora }: { p: Pedido; agora: number }) {
  if (p.etapa === 'concluido') return <div className="prazo">Concluído</div>;
  if (p.prazoAte === null) return null;
  const s = situacaoPrazo(p.prazoAte, agora);
  return <div className={`prazo${s.atrasado ? ' atrasado' : s.hoje ? ' hoje' : ''}`}>{s.texto}</div>;
}

export function ChipPrioridade({ prio }: { prio: Prioridade }) {
  const t = { alta: 'Prioridade alta', media: 'Prioridade média', baixa: 'Prioridade baixa' }[prio];
  return (
    <span className={`chip chip-${prio}`}>
      <span className={`luz luz-${prio}`} style={{ width: 10, height: 10 }} aria-hidden="true" />
      {t}
    </span>
  );
}

export function Trilha({ p, agora }: { p: Pedido; agora: number }) {
  const i = p.plano.indexOf(p.etapa);
  return (
    <ol className="trilha" aria-label="Etapas do plano">
      {p.plano.map((e, k) => (
        <li
          key={e}
          className={k < i || p.etapa === 'concluido' ? 'feita' : k === i ? `atual${atrasado(p, agora) ? ' atrasado' : ''}` : ''}
          aria-current={k === i ? 'step' : undefined}
        >
          {ETAPAS[e].nome}
        </li>
      ))}
    </ol>
  );
}

// ---------- janela (modal) ----------

export function Modal({
  titulo,
  subtitulo,
  aoFechar,
  children,
  estreito,
  acoesCabeca,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  aoFechar: () => void;
  children: React.ReactNode;
  estreito?: boolean;
  acoesCabeca?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    function tecla(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        // Esc fecha só a janela de cima.
        const todas = document.querySelectorAll('[data-modal]');
        if (todas[todas.length - 1] === ref.current) {
          e.stopPropagation();
          aoFechar();
        }
      }
    }
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', tecla);
      if (!document.querySelectorAll('[data-modal]').length) document.body.style.overflow = '';
      anterior?.focus?.();
    };
  }, [aoFechar]);
  return (
    <div
      className="fundo-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div ref={ref} data-modal="" className={`modal${estreito ? ' estreito' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <div className="modal-cabeca">
          <div>
            <h2 id={id}>{titulo}</h2>
            {subtitulo && <div className="quando">{subtitulo}</div>}
          </div>
          <div className="linha">
            {acoesCabeca}
            <button className="btn btn-peq" onClick={aoFechar} aria-label="Fechar (Esc)">
              Fechar ✕
            </button>
          </div>
        </div>
        <div className="modal-corpo">{children}</div>
      </div>
    </div>
  );
}

// ---------- ver na tela ----------

export function Visualizador({ arq, maxPaginas = 20 }: { arq: Arq; maxPaginas?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [erro, setErro] = useState('');
  const ehPdf = arq.tipo === 'application/pdf';
  const ehImg = arq.tipo.startsWith('image/');
  useEffect(() => {
    if (!ehPdf) return;
    let cancelado = false;
    const alvo = ref.current;
    if (!alvo) return;
    alvo.replaceChildren();
    (async () => {
      try {
        const doc = await abrirPdf(urlArquivo(arq));
        const n = Math.min(doc.numPages, maxPaginas);
        for (let i = 1; i <= n && !cancelado; i++) {
          const c = await renderizarPagina(doc, i, Math.min(1400, alvo.clientWidth * window.devicePixelRatio));
          c.style.width = '100%';
          c.style.maxWidth = '900px';
          c.setAttribute('role', 'img');
          c.setAttribute('aria-label', `${arq.nome}, página ${i} de ${doc.numPages}`);
          if (!cancelado) alvo.appendChild(c);
        }
        if (doc.numPages > n && !cancelado) {
          const p = document.createElement('p');
          p.className = 'vazio';
          p.textContent = `Mostrando ${n} de ${doc.numPages} páginas. Baixe o arquivo para ver tudo.`;
          alvo.appendChild(p);
        }
      } catch {
        if (!cancelado) setErro('Não foi possível mostrar este PDF.');
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [arq, ehPdf, maxPaginas]);
  if (ehImg)
    return (
      <div className="visualizador">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={urlArquivo(arq)} alt={arq.nome} />
      </div>
    );
  if (ehPdf)
    return (
      <div className="visualizador">
        {erro && <p className="vazio">{erro}</p>}
        <div ref={ref} style={{ display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', width: '100%' }} />
      </div>
    );
  return (
    <div className="visualizador">
      <p className="vazio">Este formato ({arq.nome}) não tem visualização na tela. Use “Baixar”.</p>
    </div>
  );
}

export function VerNaTela({ arq, aoFechar }: { arq: Arq; aoFechar: () => void }) {
  return (
    <Modal titulo={arq.nome} aoFechar={aoFechar}>
      <Visualizador arq={arq} />
    </Modal>
  );
}

/** Capa do cartão: imagem, ou a primeira página renderizada de um PDF. */
export function Capa({ arq }: { arq: Arq | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const ehPdf = arq?.tipo === 'application/pdf';
  useEffect(() => {
    if (!arq || !ehPdf || !ref.current) return;
    let cancelado = false;
    const alvo = ref.current;
    (async () => {
      try {
        const doc = await abrirPdf(urlArquivo(arq));
        const c = await renderizarPagina(doc, 1, 420);
        c.setAttribute('aria-hidden', 'true');
        if (!cancelado) alvo.replaceChildren(c);
      } catch {
        /* fica o texto */
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [arq, ehPdf]);
  if (!arq) return <div className="capa"><span className="sem">Sem arquivo</span></div>;
  if (arq.tipo.startsWith('image/'))
    return (
      <div className="capa">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={urlArquivo(arq)} alt="" loading="lazy" />
      </div>
    );
  return (
    <div className="capa" ref={ref}>
      <span className="sem">{ehPdf ? 'Carregando PDF…' : arq.nome}</span>
    </div>
  );
}

// ---------- envio de arquivos ----------

export function EnviarArquivos({
  rotulo,
  multiplo = true,
  valor,
  aoMudar,
  aceita,
  ajuda,
}: {
  rotulo: string;
  multiplo?: boolean;
  valor: Arq[];
  aoMudar: (a: Arq[]) => void;
  aceita?: string;
  ajuda?: string;
}) {
  const { enviarArquivo, avisar } = useCentral();
  const [enviando, setEnviando] = useState(false);
  const id = useId();
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const fs = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!fs.length) return;
    setEnviando(true);
    try {
      const novos: Arq[] = [];
      for (const f of fs) novos.push(await enviarArquivo(f));
      aoMudar(multiplo ? [...valor, ...novos] : novos.slice(0, 1));
    } catch (err) {
      avisar((err as Error).message, 'erro');
    } finally {
      setEnviando(false);
    }
  }
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {ajuda && <small>{ajuda}</small>}
      <input id={id} type="file" multiple={multiplo} accept={aceita} onChange={escolher} disabled={enviando} />
      {enviando && <small role="status">Enviando…</small>}
      {valor.length > 0 && (
        <ul className="lista-simples">
          {valor.map((a) => (
            <li key={a.id} className="linha entre">
              <span>{a.nome}</span>
              <button type="button" className="btn-link" onClick={() => aoMudar(valor.filter((x) => x.id !== a.id))}>
                Remover <span className="sr-only">{a.nome}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- seleção múltipla de países, com busca ----------

export function SelecaoPaises({ valor, aoMudar, rotulo = 'Países', obrigatorio }: { valor: string[]; aoMudar: (v: string[]) => void; rotulo?: string; obrigatorio?: boolean }) {
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const id = useId();
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const { estado } = useCentral();
  const opcoes = paisesDisponiveis(estado.idiomas).filter((p) => !valor.includes(p) && norm(p).includes(norm(busca)));
  function escolher(p: string) {
    aoMudar([...valor, p]);
    setBusca('');
    setAtivo(0);
  }
  return (
    <div className="campo multi">
      <label htmlFor={id}>
        {rotulo}
        {obrigatorio ? ' (obrigatório)' : ' (opcional)'}
      </label>
      {valor.length > 0 && (
        <div className="chips" style={{ marginBottom: 6 }}>
          {valor.map((p) => (
            <span key={p} className="chip">
              {p}
              <button type="button" className="btn-link" aria-label={`Remover ${p}`} onClick={() => aoMudar(valor.filter((x) => x !== p))}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={aberto}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        placeholder="Buscar país…"
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value);
          setAberto(true);
          setAtivo(0);
        }}
        onFocus={() => setAberto(true)}
        onBlur={() => setTimeout(() => setAberto(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setAtivo((a) => Math.min(a + 1, opcoes.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setAtivo((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && aberto && opcoes[ativo]) {
            e.preventDefault();
            escolher(opcoes[ativo]);
          } else if (e.key === 'Escape' && aberto) {
            e.stopPropagation();
            setAberto(false);
          }
        }}
      />
      {aberto && opcoes.length > 0 && (
        <ul className="multi-lista" id={`${id}-lista`} role="listbox">
          {opcoes.map((p, i) => (
            <li
              key={p}
              role="option"
              aria-selected={i === ativo}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(p);
              }}
            >
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Data desejada antes do menor lead time possível (o da prioridade alta, sem ajustes). */
export function AvisoForaLeadTime({ previsaoAlta, agora }: { previsaoAlta: number; agora: number }) {
  return (
    <div className="alerta alerta-erro" role="alert">
      <strong>Data fora do lead time.</strong> Mesmo com prioridade alta, o processo leva {diasUteisEntre(agora, previsaoAlta)} dias úteis e termina em{' '}
      {fmtData(previsaoAlta)}, sem contar ajustes. Escolha uma data a partir de {fmtData(previsaoAlta)}, ou envie assim sabendo que o prazo é arriscado.
    </div>
  );
}

export function Erro({ msg }: { msg: string }) {
  if (!msg) return null;
  return (
    <div className="alerta alerta-erro" role="alert">
      {msg}
    </div>
  );
}
