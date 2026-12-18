import type { Repo } from '@/lib/repo';
import { PRODUTOS_PLANILHA } from '@/lib/produtos-planilha';
import { chaveProduto, type Pessoa, type Produto } from '@/lib/tipos';
import { migrarEtapasAntigas } from '@/lib/servico';

/** Modo de teste: uma pessoa de cada setor, para simular o fluxo completo. E-mails fictícios. */
export const PESSOAS_TESTE: Pessoa[] = [
  { email: 'pmo@teste.local', nome: 'Paula Moreira', setor: 'pmo' },
  { email: 'marketing@teste.local', nome: 'Marina Costa', setor: 'marketing' },
  { email: 'sauana@teste.local', nome: 'Sauana (aprovação)', setor: 'marketing' },
  { email: 'regulatorio@teste.local', nome: 'Renata Lima', setor: 'regulatorio' },
  { email: 'suprimentos@teste.local', nome: 'Sérgio Alves', setor: 'suprimentos' },
  { email: 'laboratorio@teste.local', nome: 'Lúcia Prado', setor: 'laboratorio' },
  { email: 'pcp@teste.local', nome: 'Pedro Campos', setor: 'pcp' },
  { email: 'comercial@teste.local', nome: 'Carla Nunes', setor: 'comercial' },
  { email: 'solicitante@teste.local', nome: 'Sofia Ramos', setor: null },
];

/** Produtos da planilha de portfólio: entra o que falta; produto já existente só ganha código e linha. */
export async function semearProdutos(repo: Repo) {
  for (const x of PRODUTOS_PLANILHA) {
    const key = chaveProduto(x.nome);
    const atual = await repo.get<Produto>('produto', key);
    if (!atual) {
      await repo.put<Produto>('produto', key, {
        key,
        nome: x.nome,
        codigo: x.codigo,
        linha: x.linha,
        versoes: [],
        fichas: [],
        comentarios: [],
        documentos: [],
      });
    } else if (atual.codigo === undefined || atual.linha === undefined) {
      await repo.put<Produto>('produto', key, { ...atual, codigo: atual.codigo ?? x.codigo, linha: atual.linha ?? x.linha });
    }
  }
}

export async function semear(repo: Repo) {
  await semearProdutos(repo);
  await migrarEtapasAntigas(repo, Date.now());
  const existentes = await repo.list<Pessoa>('pessoa');
  if (existentes.length > 0) {
    // Base já semeada: só acrescenta pessoas de teste de setores novos (ex.: Comercial).
    for (const p of PESSOAS_TESTE) if (p.setor && !existentes.some((x) => x.setor === p.setor)) await repo.put('pessoa', p.email, p);
    return;
  }
  for (const p of PESSOAS_TESTE) await repo.put('pessoa', p.email, p);
}
