'use client';

import { useEffect, useState } from 'react';
import { nomeSetor, SETORES_LISTA, type Pessoa } from '@/lib/tipos';

// Login simulado do modo de teste: escolher uma pessoa do cadastro. O login corporativo substitui esta tela.
export default function Entrar() {
  const [pessoas, setPessoas] = useState<Pessoa[] | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    fetch('/api/entrar')
      .then((r) => r.json())
      .then((d: { pessoas?: Pessoa[]; erro?: string }) => {
        if (d.erro) setErro(d.erro);
        else setPessoas(d.pessoas ?? []);
      })
      .catch(() => setErro('Não foi possível carregar o cadastro.'));
  }, []);

  async function entrar(email: string) {
    const r = await fetch('/api/entrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
    if (r.ok) window.location.href = '/';
    else setErro(((await r.json()) as { erro: string }).erro);
  }

  const ordem = (p: Pessoa) => (p.setor ? SETORES_LISTA.indexOf(p.setor) : 99);
  return (
    <main className="entrar">
      <h1>Central de artes e etiquetas</h1>
      <p>Modo de teste: escolha com quem entrar. O setor vem do cadastro da equipe.</p>
      {erro && (
        <div className="alerta alerta-erro" role="alert">
          {erro}
        </div>
      )}
      {!pessoas && !erro && <p>Carregando…</p>}
      <div className="pessoas">
        {pessoas
          ?.slice()
          .sort((a, b) => ordem(a) - ordem(b) || a.nome.localeCompare(b.nome))
          .map((p) => (
            <button key={p.email} className="pessoa-btn" onClick={() => entrar(p.email)}>
              <strong>{p.nome}</strong>
              <span className="ajuda">{nomeSetor(p.setor)}</span>
              <span className="ajuda">{p.email}</span>
            </button>
          ))}
      </div>
    </main>
  );
}
