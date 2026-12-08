import { estado } from '@/lib/servico';
import { getRepo, versaoDados } from '@/server/db';
import { erro, json, tratarErro } from '@/server/http';
import { usuarioAtual } from '@/server/sessao';

export async function GET() {
  try {
    const user = await usuarioAtual();
    if (!user) return erro('Entre para continuar.', 401);
    const versao = versaoDados();
    return json({ ...(await estado(await getRepo(), user, Date.now())), versao });
  } catch (e) {
    return tratarErro(e);
  }
}
