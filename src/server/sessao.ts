import 'server-only';
import { cookies } from 'next/headers';
import type { Pessoa, Usuario } from '@/lib/tipos';
import { getRepo } from './db';

// Login SIMULADO (modo de teste): o cookie guarda o e-mail escolhido na tela "Entrar".
// No login corporativo, este é o único ponto que muda: o e-mail vem do provedor, e o setor
// continua vindo do cadastro da equipe.
export const COOKIE = 'ca_sessao';

export function loginSimuladoLigado(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.CA_LOGIN_SIMULADO === '1';
}

export async function usuarioAtual(): Promise<Usuario | null> {
  const email = (await cookies()).get(COOKIE)?.value;
  if (!email) return null;
  const repo = await getRepo();
  // O setor vem sempre do cadastro, relido a cada requisição.
  return repo.get<Pessoa>('pessoa', email.toLowerCase());
}
