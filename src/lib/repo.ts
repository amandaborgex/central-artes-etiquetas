// Coleções de documentos JSON. No servidor ficam no PGlite (PostgreSQL embutido); nos testes, em memória.
export type Colecao = 'pedido' | 'produto' | 'aviso' | 'pessoa' | 'config' | 'arquivo' | 'email';

export interface Repo {
  get<T>(col: Colecao, id: string): Promise<T | null>;
  list<T>(col: Colecao): Promise<T[]>;
  put<T>(col: Colecao, id: string, data: T): Promise<void>;
  del(col: Colecao, id: string): Promise<void>;
}

export class RepoMemoria implements Repo {
  private dados = new Map<string, Map<string, string>>();
  private mapa(col: Colecao) {
    let m = this.dados.get(col);
    if (!m) this.dados.set(col, (m = new Map()));
    return m;
  }
  async get<T>(col: Colecao, id: string): Promise<T | null> {
    const s = this.mapa(col).get(id);
    return s === undefined ? null : (JSON.parse(s) as T);
  }
  async list<T>(col: Colecao): Promise<T[]> {
    return [...this.mapa(col).values()].map((s) => JSON.parse(s) as T);
  }
  async put<T>(col: Colecao, id: string, data: T): Promise<void> {
    this.mapa(col).set(id, JSON.stringify(data));
  }
  async del(col: Colecao, id: string): Promise<void> {
    this.mapa(col).delete(id);
  }
}

/** Metadados de um arquivo enviado (os bytes ficam no disco). */
export type ArquivoMeta = {
  id: string;
  nome: string;
  tipo: string;
  tamanho: number;
  sha256: string;
  por: string;
  em: number;
};
