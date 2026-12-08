import { redirect } from 'next/navigation';
import { App } from '@/components/app';
import { usuarioAtual } from '@/server/sessao';

export const dynamic = 'force-dynamic';

export default async function Inicio() {
  const user = await usuarioAtual();
  if (!user) redirect('/entrar');
  return <App />;
}
