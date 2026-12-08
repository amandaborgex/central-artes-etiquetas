import { cookies } from 'next/headers';
import type { Pessoa } from '@/lib/tipos';
import { getRepo } from '@/server/db';
import { erro, json } from '@/server/http';
import { COOKIE, loginSimuladoLigado } from '@/server/sessao';

export async function POST(req: Request) {
  if (!loginSimuladoLigado()) return erro('Login simulado desligado.', 404);
  const { email } = ((await req.json().catch(() => ({}))) ?? {}) as { email?: string };
  const repo = await getRepo();
  const p = typeof email === 'string' ? await repo.get<Pessoa>('pessoa', email.toLowerCase()) : null;
  if (!p) return erro('Pessoa não cadastrada.', 404);
  (await cookies()).set(COOKIE, p.email, { httpOnly: true, sameSite: 'lax', path: '/' });
  return json({ ok: true });
}

export async function GET() {
  if (!loginSimuladoLigado()) return erro('Login simulado desligado.', 404);
  const repo = await getRepo();
  return json({ pessoas: await repo.list<Pessoa>('pessoa') });
}
