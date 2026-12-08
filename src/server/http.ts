import 'server-only';
import { ErroRegra } from '@/lib/servico';

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
}
export function erro(msg: string, status: number) {
  return json({ erro: msg }, status);
}
export function tratarErro(e: unknown) {
  if (e instanceof ErroRegra) return erro(e.message, e.status);
  console.error(e);
  return erro('Erro inesperado. Tente de novo.', 500);
}
