'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nomeSetor, type Arq } from '@/lib/tipos';
import { Equipe } from './equipe';
import { Galeria, TelaProduto } from './galeria';
import { Indicadores } from './indicadores';
import { NovaSolicitacao } from './nova';
import { Painel } from './painel';
import { DetalhePedido } from './pedido';
import { IdiomasPorPais } from './idiomas';
import { TabelaPrazos } from './prazos';
import { CentralCtx, type Central, type EstadoCliente } from './ui';

type Aba = 'painel' | 'nova' | 'galeria' | 'prazos' | 'idiomas' | 'indicadores' | 'equipe';
const NOMES: Record<Aba, string> = {
  painel: 'Painel',
  nova: 'Nova solicitação',
  galeria: 'Galeria',
  prazos: 'Prazos e lead time',
  idiomas: 'Idiomas por país',
  indicadores: 'Indicadores',
  equipe: 'Equipe',
};

async function lerJson<T>(r: Response): Promise<T> {
  const d = (await r.json().catch(() => ({}))) as T & { erro?: string };
  if (!r.ok) {
    if (r.status === 401) window.location.href = '/entrar';
    throw new Error(d.erro ?? 'Erro inesperado.');
  }
  return d;
}

export function App() {
  const [estado, setEstado] = useState<EstadoCliente | null>(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Aba>('painel');
  const [pedidoAberto, setPedidoAberto] = useState<string | null>(null);
  const [produtoAberto, setProdutoAberto] = useState<string | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const [toast, setToast] = useState<{ msg: string; tipo: 'ok' | 'erro' } | null>(null);
  const versao = useRef(0);

  const carregar = useCallback(async () => {
    try {
      const d = await lerJson<EstadoCliente>(await fetch('/api/estado', { cache: 'no-store' }));
      versao.current = d.versao;
      setEstado(d);
      setAgora(Date.now());
      setErro('');
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);

  // Tempo real: consulta um contador barato e recarrega quando outro setor age.
  useEffect(() => {
    carregar();
    const t = setInterval(async () => {
      try {
        const d = await lerJson<{ versao: number }>(await fetch('/api/versao', { cache: 'no-store' }));
        if (d.versao !== versao.current) carregar();
        else setAgora(Date.now());
      } catch {
        /* tenta de novo no próximo ciclo */
      }
    }, 4000);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    const h = window.location.hash.slice(1) as Aba;
    if (h in NOMES) setAba(h);
  }, []);
  function irPara(a: Aba) {
    setAba(a);
    history.replaceState(null, '', `#${a}`);
  }

  const avisar = useCallback((msg: string, tipo: 'ok' | 'erro' = 'ok') => {
    setToast({ msg, tipo });
    setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), 6000);
  }, []);

  const central: Central | null = useMemo(() => {
    if (!estado) return null;
    return {
      estado,
      agora,
      async acao<T>(comando: string, dados: Record<string, unknown>) {
        const r = await fetch('/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ comando, dados }) });
        const d = await lerJson<{ resultado: T }>(r);
        await carregar();
        return d.resultado;
      },
      async enviarArquivo(f: File) {
        const fd = new FormData();
        fd.append('arquivo', f);
        return lerJson<Arq>(await fetch('/api/arquivos', { method: 'POST', body: fd }));
      },
      abrirPedido: setPedidoAberto,
      abrirProduto: setProdutoAberto,
      avisar,
    };
  }, [estado, agora, carregar, avisar]);

  if (!central || !estado) {
    return <main>{erro ? <div className="alerta alerta-erro">{erro}</div> : <p>Carregando…</p>}</main>;
  }
  const u = estado.user;
  const abas: Aba[] = ['painel', 'nova', 'galeria', 'prazos', 'idiomas'];
  if (u.setor) abas.push('indicadores');
  if (u.setor === 'pmo') abas.push('equipe');

  async function sair() {
    await fetch('/api/sair', { method: 'POST' });
    window.location.href = '/entrar';
  }
  async function reiniciar() {
    if (!confirm('Apagar todas as solicitações, a galeria e os avisos do modo de teste?')) return;
    await fetch('/api/dev/reiniciar', { method: 'POST' });
    await carregar();
    avisar('Modo de teste reiniciado.');
  }

  return (
    <CentralCtx.Provider value={central}>
      <header className="topo">
        <div className="topo-linha">
          <div className="marca">
            Central de artes e etiquetas
            <small>MKT-FLX-001-01 · SLA-GQ-001</small>
          </div>
          <div className="usuario">
            <span>
              {u.nome} · <strong>{nomeSetor(u.setor)}</strong>
            </span>
            {u.setor === 'pmo' && (
              <button className="btn btn-peq" onClick={reiniciar}>
                Reiniciar teste
              </button>
            )}
            <button className="btn btn-peq" onClick={sair}>
              Trocar pessoa
            </button>
          </div>
        </div>
        <nav className="abas" aria-label="Seções">
          {abas.map((a) => (
            <button key={a} aria-current={aba === a ? 'page' : undefined} onClick={() => irPara(a)}>
              {NOMES[a]}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {erro && <div className="alerta alerta-erro">{erro}</div>}
        {aba === 'painel' && <Painel />}
        {aba === 'nova' && <NovaSolicitacao aoCriar={(id) => { irPara('painel'); setPedidoAberto(id); }} />}
        {aba === 'galeria' && <Galeria />}
        {aba === 'prazos' && <TabelaPrazos />}
        {aba === 'idiomas' && <IdiomasPorPais />}
        {aba === 'indicadores' && u.setor && <Indicadores />}
        {aba === 'equipe' && u.setor === 'pmo' && <Equipe />}
      </main>
      {produtoAberto && <TelaProduto chave={produtoAberto} aoFechar={() => setProdutoAberto(null)} />}
      {pedidoAberto && <DetalhePedido id={pedidoAberto} aoFechar={() => setPedidoAberto(null)} />}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <div className={`alerta ${toast.tipo === 'erro' ? 'alerta-erro' : 'alerta-ok'}`}>{toast.msg}</div>
        </div>
      )}
    </CentralCtx.Provider>
  );
}
