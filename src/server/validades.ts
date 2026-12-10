import 'server-only';
import { randomUUID } from 'node:crypto';
import { ComparadorSimulado } from '@/lib/ia';
import { USUARIO_SISTEMA, verificarValidades } from '@/lib/servico';
import { getCorreio } from './correio';
import { emFila, getRepo, marcarMudanca } from './db';

// Confere as validades de CLV/MSDS no máximo a cada 10 minutos, aproveitando a consulta
// periódica dos navegadores abertos. Sem ninguém usando, a conferência acontece no próximo acesso.
const INTERVALO_MS = 10 * 60_000;
const G = globalThis as unknown as { __caValidades?: { ultima: number; rodando: boolean } };
const estado = (G.__caValidades ??= { ultima: 0, rodando: false });

export function conferirValidadesSePreciso(): void {
  const agora = Date.now();
  if (estado.rodando || agora - estado.ultima < INTERVALO_MS) return;
  estado.rodando = true;
  estado.ultima = agora;
  void emFila(async () => {
    const repo = await getRepo();
    const n = await verificarValidades({ repo, user: USUARIO_SISTEMA, agora, ia: new ComparadorSimulado(), correio: getCorreio(), novoId: randomUUID });
    if (n) marcarMudanca();
  })
    .catch((e) => console.error('Falha ao conferir validades:', (e as Error).message))
    .finally(() => {
      estado.rodando = false;
    });
}
