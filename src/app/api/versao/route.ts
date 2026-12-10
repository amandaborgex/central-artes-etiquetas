import { versaoDados } from '@/server/db';
import { erro, json } from '@/server/http';
import { usuarioAtual } from '@/server/sessao';
import { conferirValidadesSePreciso } from '@/server/validades';

export async function GET() {
  if (!(await usuarioAtual())) return erro('Entre para continuar.', 401);
  conferirValidadesSePreciso();
  return json({ versao: versaoDados() });
}
