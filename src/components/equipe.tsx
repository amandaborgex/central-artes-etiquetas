'use client';

import { useState } from 'react';
import { fmtDataHora } from '@/lib/tempo';
import { nomeSetor, SETORES, SETORES_LISTA, type Setor } from '@/lib/tipos';
import { Erro, useCentral } from './ui';

export function Equipe() {
  const { estado, acao, avisar } = useCentral();
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const [setor, setSetor] = useState<Setor | ''>('');
  const [erro, setErro] = useState('');

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    try {
      await acao('salvarPessoa', { email, nome, setor: setor || null });
      avisar('Pessoa salva.');
      setEmail('');
      setNome('');
      setSetor('');
    } catch (err) {
      setErro((err as Error).message);
    }
  }
  async function remover(em: string) {
    if (!confirm(`Remover ${em} do cadastro?`)) return;
    try {
      await acao('removerPessoa', { email: em });
    } catch (err) {
      avisar((err as Error).message, 'erro');
    }
  }

  return (
    <>
      <h1>Equipe</h1>
      <p className="ajuda">O setor de cada pessoa vem daqui. Quem não tem setor abre solicitações e vê só as que abriu.</p>
      <form className="cartao" onSubmit={salvar} style={{ maxWidth: 820, marginBottom: 16 }}>
        <h3>Cadastrar ou alterar pessoa</h3>
        <div className="grade-2">
          <div className="campo">
            <label htmlFor="eq-nome">Nome</label>
            <input id="eq-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="eq-email">E-mail</label>
            <input id="eq-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="eq-setor">Setor</label>
            <select id="eq-setor" value={setor} onChange={(e) => setSetor(e.target.value as Setor)}>
              <option value="">Sem setor (solicitante)</option>
              {SETORES_LISTA.map((s) => (
                <option key={s} value={s}>
                  {SETORES[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <Erro msg={erro} />
        <button className="btn btn-primario" type="submit">
          Salvar
        </button>
      </form>
      <div className="tabela-rolagem">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>E-mail</th>
              <th>Setor</th>
              <th>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {estado.pessoas.map((p) => (
              <tr key={p.email}>
                <td>{p.nome}</td>
                <td>{p.email}</td>
                <td>{nomeSetor(p.setor)}</td>
                <td>
                  <span className="linha">
                    <button
                      className="btn btn-peq"
                      onClick={() => {
                        setEmail(p.email);
                        setNome(p.nome);
                        setSetor(p.setor ?? '');
                      }}
                    >
                      Editar <span className="sr-only">{p.nome}</span>
                    </button>
                    {p.email !== estado.user.email && (
                      <button className="btn btn-peq btn-perigo" onClick={() => remover(p.email)}>
                        Remover <span className="sr-only">{p.nome}</span>
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="secao" style={{ marginTop: 24 }}>
        <h3>E-mails enviados pelo sistema</h3>
        <p className="ajuda">
          {estado.emails.some((e) => e.modo === 'smtp')
            ? 'Envio automático ligado ao servidor de e-mail.'
            : 'Modo de teste: o servidor de e-mail não está configurado, então os e-mails são registrados aqui e não saem de verdade.'}
        </p>
        {estado.emails.length === 0 ? (
          <p className="ajuda">Nenhum e-mail ainda.</p>
        ) : (
          <ul className="lista-simples">
            {estado.emails.map((e) => (
              <li key={e.id}>
                <div className="linha entre">
                  <strong>{e.assunto}</strong>
                  <span className={`chip ${!e.ok ? 'chip-alta' : e.modo === 'smtp' ? 'chip-baixa' : 'chip-media'}`}>
                    {!e.ok ? 'Falhou' : e.modo === 'smtp' ? 'Enviado' : 'Teste (não saiu)'}
                  </span>
                </div>
                <div className="quando">
                  {fmtDataHora(e.em)} · por {e.nome} · para {e.para.length} pessoas: {e.para.join(', ')}
                </div>
                <details>
                  <summary>Ver mensagem</summary>
                  <div className="pre">{e.texto}</div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
