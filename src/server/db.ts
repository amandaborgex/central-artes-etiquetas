import 'server-only';
import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { Colecao, Repo } from '@/lib/repo';
import { semear } from './seed';

// PostgreSQL embutido (PGlite) para o protótipo; o banco real entra atrás da mesma interface Repo.
// UMA instância por processo, guardada em globalThis: o Next pode carregar este módulo mais de uma vez.

export function pastaDados(): string {
  return process.env.CA_DATA_DIR ?? path.join(process.cwd(), 'data');
}

class RepoPg implements Repo {
  constructor(private db: PGlite) {}
  async get<T>(col: Colecao, id: string): Promise<T | null> {
    const r = await this.db.query<{ data: T }>('select data from docs where col = $1 and id = $2', [col, id]);
    return r.rows[0]?.data ?? null;
  }
  async list<T>(col: Colecao): Promise<T[]> {
    const r = await this.db.query<{ data: T }>('select data from docs where col = $1 order by id', [col]);
    return r.rows.map((x) => x.data);
  }
  async put<T>(col: Colecao, id: string, data: T): Promise<void> {
    await this.db.query(
      'insert into docs (col, id, data) values ($1, $2, $3::jsonb) on conflict (col, id) do update set data = excluded.data',
      [col, id, JSON.stringify(data)],
    );
  }
  async del(col: Colecao, id: string): Promise<void> {
    await this.db.query('delete from docs where col = $1 and id = $2', [col, id]);
  }
}

type Global = {
  repo?: Promise<Repo> | null;
  fila?: Promise<unknown>;
  versao?: number;
};
const G = globalThis as unknown as { __centralArtes?: Global };
const g = (G.__centralArtes ??= { versao: 1 });

export function getRepo(): Promise<Repo> {
  g.repo ??= (async () => {
    const dir = pastaDados();
    mkdirSync(path.join(dir, 'arquivos'), { recursive: true });
    const db = await PGlite.create({ dataDir: path.join(dir, 'pg') });
    await db.exec('create table if not exists docs (col text not null, id text not null, data jsonb not null, primary key (col, id))');
    const repo = new RepoPg(db);
    await semear(repo);
    return repo;
  })().catch((e) => {
    g.repo = null;
    throw e;
  });
  return g.repo;
}

/** Uma escrita por vez: as ações leem, mudam e gravam documentos inteiros. */
export function emFila<T>(fn: () => Promise<T>): Promise<T> {
  const anterior = g.fila ?? Promise.resolve();
  const atual = anterior.then(fn, fn);
  g.fila = atual.catch(() => undefined);
  return atual;
}

/** Contador que muda a cada escrita: as telas consultam e recarregam quando ele muda (tempo real). */
export function versaoDados(): number {
  return g.versao ?? 1;
}
export function marcarMudanca() {
  g.versao = (g.versao ?? 1) + 1;
}

export async function gravarBytes(id: string, bytes: Uint8Array) {
  await writeFile(path.join(pastaDados(), 'arquivos', id), bytes);
}
export async function lerBytes(id: string): Promise<Uint8Array | null> {
  if (!/^[a-f0-9-]{36}$/.test(id)) return null;
  try {
    return new Uint8Array(await readFile(path.join(pastaDados(), 'arquivos', id)));
  } catch {
    return null;
  }
}
