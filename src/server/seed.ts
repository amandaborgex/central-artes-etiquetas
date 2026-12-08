import type { Repo } from '@/lib/repo';
import type { Pessoa } from '@/lib/tipos';

/** Modo de teste: uma pessoa de cada setor, para simular o fluxo completo. E-mails fictícios. */
export const PESSOAS_TESTE: Pessoa[] = [
  { email: 'pmo@teste.local', nome: 'Paula Moreira', setor: 'pmo' },
  { email: 'marketing@teste.local', nome: 'Marina Costa', setor: 'marketing' },
  { email: 'sauana@teste.local', nome: 'Sauana (aprovação)', setor: 'marketing' },
  { email: 'regulatorio@teste.local', nome: 'Renata Lima', setor: 'regulatorio' },
  { email: 'suprimentos@teste.local', nome: 'Sérgio Alves', setor: 'suprimentos' },
  { email: 'laboratorio@teste.local', nome: 'Lúcia Prado', setor: 'laboratorio' },
  { email: 'pcp@teste.local', nome: 'Pedro Campos', setor: 'pcp' },
  { email: 'solicitante@teste.local', nome: 'Sofia Ramos', setor: null },
];

export async function semear(repo: Repo) {
  if ((await repo.list('pessoa')).length > 0) return;
  for (const p of PESSOAS_TESTE) await repo.put('pessoa', p.email, p);
}
