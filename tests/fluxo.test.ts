import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CorreioTeste } from '@/lib/correio';
import { ComparadorSimulado } from '@/lib/ia';
import { calcular } from '@/lib/indicadores';
import { leadTime } from '@/lib/prazos';
import { RepoMemoria, type ArquivoMeta } from '@/lib/repo';
import * as S from '@/lib/servico';
import type { Aviso, Pedido, Pessoa, Produto } from '@/lib/tipos';
import { PESSOAS_TESTE } from '@/server/seed';

const br = (s: string) => Date.parse(`${s}-03:00`);
let repo: RepoMemoria;
let agora: number;
const ia = new ComparadorSimulado();
let correio: CorreioTeste;

function ctx(email: string): S.Ctx {
  const user = PESSOAS_TESTE.find((p) => p.email === email)!;
  return { repo, user, agora, ia, correio, novoId: randomUUID };
}
const PMO = 'pmo@teste.local';
const MKT = 'marketing@teste.local';
const SAU = 'sauana@teste.local';
const REG = 'regulatorio@teste.local';
const SUP = 'suprimentos@teste.local';
const LAB = 'laboratorio@teste.local';
const PCP = 'pcp@teste.local';
const SOL = 'solicitante@teste.local';
const COM = 'comercial@teste.local';

async function arquivo(por: string, nome: string, conteudo: string, tipo = 'image/png'): Promise<string> {
  const id = randomUUID();
  const m: ArquivoMeta = { id, nome, tipo, tamanho: conteudo.length * 100, sha256: `sha-${conteudo}`, por, em: agora };
  await repo.put('arquivo', id, m);
  return id;
}
const pedido = (id: string) => repo.get<Pedido>('pedido', id) as Promise<Pedido>;
const produto = (k: string) => repo.get<Produto>('produto', k) as Promise<Produto>;
beforeEach(async () => {
  repo = new RepoMemoria();
  correio = new CorreioTeste();
  agora = br('2026-12-08T09:00:00');
  for (const p of PESSOAS_TESTE) await repo.put<Pessoa>('pessoa', p.email, p);
});

describe('roteiro de aceite (seção 15)', () => {
  it('percorre os critérios 1 a 9', async () => {
    // 1. PMO carrega arte antiga (Brasil) e etiqueta antiga (Lituânia e Polônia): ambas ativas.
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Máscara Ômega', peca: 'arte', paises: ['Brasil'], arquivo: await arquivo(PMO, 'arte.png', 'a0') });
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Máscara Ômega', peca: 'etiqueta', paises: ['Lituânia', 'Polônia'], arquivo: await arquivo(PMO, 'etq.png', 'e0') });
    let prod = await produto('mascara-omega');
    expect(prod.versoes.map((v) => [v.tipo, v.status, v.paises.join('+')])).toEqual([
      ['arte', 'ativa', 'Brasil'],
      ['etiqueta', 'ativa', 'Lituânia+Polônia'],
    ]);
    await expect(S.carregarArteAntiga(ctx(MKT), { produto: 'X', peca: 'arte', paises: [], arquivo: 'x' })).rejects.toThrow('Só o PMO');

    // 2. Solicitante abre pedido de rótulo + etiqueta para exportação: país e embarque exigidos; plano com Laboratório.
    const base = { produto: 'Máscara Omega', volumetria: 250.5, pecas: ['rotulo', 'etiqueta'], exportacao: true, dataDesejada: '2027-06-01' };
    await expect(S.criarPedido(ctx(SOL), { ...base, paises: [] })).rejects.toThrow('país');
    await expect(S.criarPedido(ctx(SOL), { ...base, paises: ['Lituânia', 'Polônia'] })).rejects.toThrow('embarque');
    const { id } = await S.criarPedido(ctx(SOL), { ...base, paises: ['Lituânia', 'Polônia'], embarque: '2027-03-10', descricao: 'Novo rótulo' });
    let p = await pedido(id);
    expect(p.codigo).toMatch(/^MA-261208-[A-Z0-9]{4}$/);
    expect(p.plano).toContain('laboratorio');
    expect(p.fluxo).toBe('exportacao');
    expect(p.produto).toBe('Máscara Ômega'); // produto existente na galeria
    expect(p.prazoAte).not.toBeNull();
    expect(p.previsaoInicial).toBeGreaterThan(agora);

    // Solicitante não vê pedido de outra pessoa; setores veem tudo.
    const outro = await S.criarPedido(ctx(MKT), { produtoNovo: true, produto: 'Outro', volumetria: 100, pecas: ['arte'], dataDesejada: '2028-01-01' });
    expect((await S.estado(repo, ctx(SOL).user, agora)).pedidos.map((x) => x.id)).toEqual([id]);
    await expect(S.comentar(ctx(SOL), { id: outro.id, texto: 'oi' })).rejects.toThrow('não encontrada');
    expect((await S.estado(repo, ctx(PCP).user, agora)).pedidos).toHaveLength(2);

    // 3. Começa na Criação das peças (sem pré-arte). Produto sem código: a ficha não vem do sistema de fichas.
    p = await pedido(id);
    expect(p.etapa).toBe('criacao');
    expect(p.plano).toEqual(['criacao', 'reg_final', 'suprimentos', 'laboratorio', 'concluido']);
    expect(p.historico.some((h) => h.acao === 'Ficha técnica não encontrada')).toBe(true);
    // Aprovação da Sauana: só um aviso ao Marketing, sem travar o fluxo.
    const lembretes = async () => (await repo.list<Aviso>('aviso')).filter((a) => a.titulo === 'Aprovação da Sauana: Máscara Ômega' && a.setores.includes('marketing')).length;
    expect(await lembretes()).toBe(1);
    await S.assumir(ctx(MKT), { id });
    const pre = await arquivo(MKT, 'referencia.png', 'pre');
    await S.salvarFicha(ctx(MKT), { id, campos: { nome: 'Máscara Ômega', volume: '250,5 ml', marca: 'Ybera', campoInventado: 'x' }, anexos: [pre] });
    p = await pedido(id);
    expect(p.fichas[0]).toMatchObject({ v: 1, pedido: p.codigo });
    expect(p.fichas[0]!.campos).not.toHaveProperty('campoInventado');
    await expect(S.salvarFicha(ctx(REG), { id, campos: { nome: 'Outro' } })).rejects.toThrow('Só o Marketing altera a ficha técnica');
    await expect(S.regFinal(ctx(REG), { id, decisao: 'aprovar' })).rejects.toThrow('não vale na etapa');
    expect((await produto('mascara-omega')).fichas.at(-1)!.pedido).toBe(p.codigo);
    // Antes da arte chegar, os anexos de referência podem ser baixados.
    const { decidirArquivo: decidir, preArteInativa } = await import('@/lib/acesso-arquivo');
    const metaPre = (await repo.get<ArquivoMeta>('arquivo', pre))!;
    expect(await decidir(repo, ctx(REG).user, metaPre, true)).toEqual({ ok: true });

    // 4. Marketing não envia sem todas as peças; envia sem passar pela Sauana; comparações por IA aparecem.
    await S.anexarPeca(ctx(MKT), { id, peca: 'rotulo', arquivo: await arquivo(MKT, 'rotulo-v1.png', 'r1') });
    // A arte chegou: os anexos de referência ficam inativos para baixar, mas visíveis na tela.
    expect(await decidir(repo, ctx(REG).user, metaPre, true)).toMatchObject({ ok: false, status: 403 });
    expect(await decidir(repo, ctx(REG).user, metaPre, false)).toEqual({ ok: true });
    expect(preArteInativa(await repo.list<Pedido>('pedido'), await repo.list<Produto>('produto'), pre)).toBe(true);
    await expect(S.enviarRegFinal(ctx(MKT), { id })).rejects.toThrow('Etiqueta');
    await expect(S.enviarRegFinal(ctx(REG), { id })).rejects.toThrow('Só Marketing');
    await S.anexarPeca(ctx(MKT), { id, peca: 'etiqueta', arquivo: await arquivo(MKT, 'etq-v1.png', 'e1') });
    await S.enviarRegFinal(ctx(MKT), { id });
    p = await pedido(id);
    expect(p.etapa).toBe('reg_final');
    expect(p.comparativos.filter((c) => c.tipo === 'prearte')).toHaveLength(2);
    // a etiqueta já tem versão na galeria (Lituânia + Polônia): comparativo de versões automático
    expect(p.comparativos.find((c) => c.tipo === 'versoes' && c.peca === 'etiqueta')?.de).toBe('Etiqueta v1 da galeria');

    // 5. Regulatório pede ajuste (descrição obrigatória): volta à Criação com novo lembrete; comparativo de versões aparece.
    await expect(S.regFinal(ctx(MKT), { id, decisao: 'aprovar' })).rejects.toThrow('Só Regulatório');
    await expect(S.regFinal(ctx(REG), { id, decisao: 'ajuste' })).rejects.toThrow('Descreva');
    await S.regFinal(ctx(REG), { id, decisao: 'ajuste', descricao: 'Aumentar a fonte' });
    p = await pedido(id);
    expect(p.etapa).toBe('criacao');
    expect(p.ajustes).toBe(1);
    expect(await lembretes()).toBe(2);
    await S.anexarPeca(ctx(MKT), { id, peca: 'rotulo', arquivo: await arquivo(MKT, 'rotulo-v2.png', 'r2') });
    await S.enviarRegFinal(ctx(MKT), { id });
    p = await pedido(id);
    expect(p.comparativos.find((c) => c.tipo === 'versoes' && c.peca === 'rotulo')).toMatchObject({ de: 'Rótulo v1 do pedido', para: 'Rótulo v2 do pedido' });

    // 6. Regulatório aprova a arte final: novas versões na galeria, Regulatório como revisor.
    await S.regFinal(ctx(REG), { id, decisao: 'aprovar' });
    prod = await produto('mascara-omega');
    const etqs = prod.versoes.filter((v) => v.tipo === 'etiqueta');
    expect(etqs.map((v) => [v.n, v.status])).toEqual([
      [1, 'substituida'],
      [2, 'ativa'],
    ]);
    expect(prod.versoes.find((v) => v.tipo === 'rotulo')).toMatchObject({ status: 'ativa', revisor: { email: REG } });
    expect(prod.versoes.find((v) => v.tipo === 'arte')!.status).toBe('ativa');
    expect((await repo.list<Aviso>('aviso')).some((a) => a.titulo.startsWith('Nova versão'))).toBe(true);

    // 7. Suprimentos conclui; Laboratório reprova com NC de Suprimentos; volta; NC nos indicadores.
    p = await pedido(id);
    expect(p.etapa).toBe('suprimentos');
    await S.suprimentos(ctx(SUP), { id, decisao: 'concluida' });
    await S.laboratorio(ctx(LAB), { id, decisao: 'reprovar', nc: { setor: 'suprimentos', gravidade: 'moderada', descricao: 'Cor fora do padrão' } });
    p = await pedido(id);
    expect(p.etapa).toBe('suprimentos');
    const ind = calcular(await repo.list<Pedido>('pedido'), { fluxo: 'todos', dias: null }, agora);
    expect(ind.nnc.porSetor.suprimentos.moderada).toBe(1);

    // Voltar exige justificativa e etapa anterior.
    await expect(S.voltar(ctx(SUP), { id, para: 'criacao' })).rejects.toThrow('justificativa');
    await expect(S.voltar(ctx(SUP), { id, para: 'laboratorio', justificativa: 'x' })).rejects.toThrow('anterior');

    // 8. Regulatório pede alteração da arte: versão inativa (sem download), avisos e e-mail.
    const alt = await S.alteracaoArte(ctx(REG), { key: 'mascara-omega', descricao: 'Nova advertência', dataDesejada: '2027-12-31', pecas: ['etiqueta'] });
    prod = await produto('mascara-omega');
    expect(prod.versoes.find((v) => v.tipo === 'etiqueta' && v.n === 2)).toMatchObject({ status: 'inativa', revisao: { pedido: alt.codigo } });
    const avisos = await repo.list<Aviso>('aviso');
    expect(avisos.find((a) => a.setores.includes('pcp') && a.texto.includes('Confira ordens de produção'))).toBeTruthy();
    expect(alt.email?.destinatarios).toContain(PCP);
    // O sistema envia sozinho e registra o envio.
    expect(correio.enviados).toHaveLength(1);
    expect(correio.enviados[0]).toMatchObject({ assunto: alt.email!.assunto });
    expect(correio.enviados[0]!.para).toContain(PCP);
    expect(alt.email?.envio).toEqual({ modo: 'teste', ok: true });
    const registros = await repo.list<{ pedido: string; ok: boolean }>('email');
    expect(registros).toEqual([expect.objectContaining({ pedido: alt.codigo, ok: true })]);
    expect((await S.estado(repo, ctx(PMO).user, agora)).emails).toHaveLength(1);
    expect((await S.estado(repo, ctx(REG).user, agora)).emails).toHaveLength(0);
    const pa = await pedido(alt.id);
    expect(pa.etapa).toBe('criacao');
    expect(pa.plano).toEqual(['criacao', 'reg_final', 'suprimentos', 'laboratorio', 'concluido']);
    expect(pa.fichas).toHaveLength(1); // produto sem código: vale a última ficha do produto
    await expect(S.voltar(ctx(MKT), { id: alt.id, para: 'prearte', justificativa: 'x' })).rejects.toThrow('anterior');
    expect(pa.paises).toEqual(['Lituânia', 'Polônia']);
    expect(pa.fichaBase).toMatchObject({ marca: 'Ybera' });
    const { decidirArquivo } = await import('@/lib/acesso-arquivo');
    const metaInativa = (await repo.get<ArquivoMeta>('arquivo', etqs[1]!.arquivo.id))!;
    expect(await decidirArquivo(repo, ctx(MKT).user, metaInativa, true)).toMatchObject({ ok: false, status: 403 });
    expect(await decidirArquivo(repo, ctx(MKT).user, metaInativa, false)).toEqual({ ok: true });

    // 9. PMO muda um prazo: novos pedidos usam o novo prazo; o lead time muda.
    const cfg = await S.lerConfig(repo);
    const antes = leadTime(cfg, agora).find((l) => l.prio === 'baixa')!.semEtiqueta.fim;
    const etapas = structuredClone(cfg.etapas);
    etapas.criacao.baixa = { v: 40, u: 'du' };
    await expect(S.salvarPrazos(ctx(REG), { etapas })).rejects.toThrow('Só o PMO');
    await S.salvarPrazos(ctx(PMO), { etapas });
    const cfg2 = await S.lerConfig(repo);
    expect(cfg2.por).toBe(PMO);
    expect(leadTime(cfg2, agora).find((l) => l.prio === 'baixa')!.semEtiqueta.fim).toBeGreaterThan(antes);
    const novo = await S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Shampoo', volumetria: 300, pecas: ['arte'], dataDesejada: '2028-06-01' });
    expect((await pedido(novo.id)).prazoU).toEqual({ v: 40, u: 'du' });
  });

  it('PCP e solicitante não agem nas etapas; avisos podem ser dispensados por pessoa', async () => {
    const { id } = await S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Óleo', volumetria: 60, pecas: ['arte'], dataDesejada: '2027-12-31' });
    await expect(S.assumir(ctx(PCP), { id })).rejects.toThrow('Só Marketing');
    await expect(S.assumir(ctx(SOL), { id })).rejects.toThrow('Só Marketing');
    await S.comentar(ctx(PCP), { id, texto: 'Acompanhando' });
    await S.assumir(ctx(MKT), { id });
    await expect(S.assumir(ctx(SAU), { id })).rejects.toThrow('Já assumida');
    const p = await pedido(id);
    expect(p.etapas[0]!.assumidoEm).toBe(agora);
    expect(p.plano).not.toContain('laboratorio');

    await S.carregarArteAntiga(ctx(PMO), { produto: 'Óleo', peca: 'arte', paises: [], arquivo: await arquivo(PMO, 'a.png', 'x') });
    await S.alteracaoArte(ctx(REG), { key: 'oleo', descricao: 'Trocar cor', dataDesejada: '2026-12-20', pecas: ['arte'] });
    const daPcp = (await S.estado(repo, ctx(PCP).user, agora)).avisos;
    expect(daPcp).toHaveLength(1);
    await S.dispensarAviso(ctx(PCP), { id: daPcp[0]!.id });
    expect((await S.estado(repo, ctx(PCP).user, agora)).avisos).toHaveLength(0);
    expect((await S.estado(repo, ctx(SOL).user, agora)).avisos).toHaveLength(0);
  });

  it('suprimentos "não precisa de compra" conclui; o indicador AS conta etapas atrasadas', async () => {
    const { id } = await S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Creme', volumetria: 200, pecas: ['arte'], dataDesejada: '2026-12-20' });
    await S.salvarFicha(ctx(MKT), { id, campos: { nome: 'Creme' } });
    agora = br('2026-12-21T09:00:00'); // muito depois do prazo
    await S.anexarPeca(ctx(MKT), { id, peca: 'arte', arquivo: await arquivo(MKT, 'a.png', 'a') });
    await S.enviarRegFinal(ctx(MKT), { id });
    await S.regFinal(ctx(REG), { id, decisao: 'aprovar' });
    await S.suprimentos(ctx(SUP), { id, decisao: 'sem_compra' });
    const p = await pedido(id);
    expect(p.etapa).toBe('concluido');
    expect(p.concluidoEm).toBe(agora);
    const ind = calcular([p], { fluxo: 'todos', dias: null }, agora);
    expect(ind.as.atrasadas).toBe(1);
    expect(ind.tef.concluidos).toBe(1);
  });

  it('a prioridade sai da data desejada, não da escolha de quem pede', async () => {
    const cfg = await S.lerConfig(repo);
    const { prioridadePorData } = await import('@/lib/prazos');
    const { montarPlano } = await import('@/lib/tipos');
    const prev = prioridadePorData(cfg, montarPlano(['arte']), agora, Infinity).previsoes;
    const dia = (ms: number) => new Date(ms - 3 * 3600_000).toISOString().slice(0, 10);
    const criar = (dataDesejada: string, extra: Record<string, unknown> = {}) =>
      S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Gel', volumetria: 100, pecas: ['arte'], dataDesejada, prioridade: 'alta', ...extra });

    // Data folgada → baixa, mesmo pedindo "alta".
    expect((await pedido((await criar(dia(prev.baixa))).id)).prioridade).toBe('baixa');
    // Data entre a previsão média e a baixa → média.
    expect((await pedido((await criar(dia(prev.media))).id)).prioridade).toBe('media');
    // Data apertada → alta; e se nem a alta atende, avisa no histórico.
    const apertado = await criar('2026-12-10');
    expect(apertado).toMatchObject({ prioridade: 'alta', atende: false });
    expect((await pedido(apertado.id)).historico.at(-1)!.obs).toContain('Nem a prioridade alta conclui');
    // Exportação: o embarque, quando vem antes, é o limite.
    const exp = await S.criarPedido(ctx(SOL), {
      produtoNovo: true, produto: 'Gel', volumetria: 100, pecas: ['rotulo'], exportacao: true, paises: ['Chile'], embarque: '2027-01-08', dataDesejada: '2028-01-01',
    });
    expect(exp.prioridade).not.toBe('baixa');
    // Data obrigatória e não pode estar no passado.
    await expect(criar('')).rejects.toThrow('data limite');
    await expect(criar('2026-12-01')).rejects.toThrow('passado');

    // "Alteração da arte" segue a mesma regra: pedir "alta" com data folgada dá baixa.
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Gel', peca: 'arte', paises: [], arquivo: await arquivo(PMO, 'g.png', 'g') });
    const alt = await S.alteracaoArte(ctx(REG), { key: 'gel', descricao: 'Trocar cor', prioridade: 'alta', dataDesejada: '2028-06-01', pecas: ['arte'] });
    expect(alt.prioridade).toBe('baixa');
    expect((await pedido(alt.id)).dataDesejada).toBe('2028-06-01');
    await expect(S.alteracaoArte(ctx(REG), { key: 'gel', descricao: 'x', pecas: ['arte'] })).rejects.toThrow('data limite');
  });
});

describe('documentos do produto (dossiê, MSDS, CLV)', () => {
  it('anexa, substitui por tipo e países, e não vaza para quem não tem setor', async () => {
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Gel Fixador', peca: 'arte', paises: [], arquivo: await arquivo(PMO, 'g.png', 'g') });
    const key = 'gel-fixador';
    const meta = async (id: string) => (await repo.get<ArquivoMeta>('arquivo', id))!;

    // Só Regulatório, Laboratório e PMO anexam; tipo e arquivo obrigatórios; CLV exige país.
    const d1 = await arquivo(REG, 'dossie.pdf', 'd1', 'application/pdf');
    await expect(S.anexarDocProduto(ctx(MKT), { key, tipo: 'dossie', arquivo: d1 })).rejects.toThrow('Só o Regulatório');
    await expect(S.anexarDocProduto(ctx(SOL), { key, tipo: 'dossie', arquivo: d1 })).rejects.toThrow('Só o Regulatório');
    await expect(S.anexarDocProduto(ctx(REG), { key, tipo: 'outro', arquivo: d1 })).rejects.toThrow('tipo');
    await expect(S.anexarDocProduto(ctx(REG), { key, tipo: 'clv', arquivo: d1, paises: [] })).rejects.toThrow('país');
    await expect(S.anexarDocProduto(ctx(REG), { key, tipo: 'msds', arquivo: d1, validade: '31/12/2027' })).rejects.toThrow('validade');

    await S.anexarDocProduto(ctx(REG), { key, tipo: 'dossie', arquivo: d1 });
    const d2 = await arquivo(REG, 'dossie-v2.pdf', 'd2', 'application/pdf');
    expect(await S.anexarDocProduto(ctx(REG), { key, tipo: 'dossie', arquivo: d2 })).toMatchObject({ n: 2 });
    await expect(S.anexarDocProduto(ctx(LAB), { key, tipo: 'msds', arquivo: d1 })).rejects.toThrow('Só o Regulatório');
    await expect(S.anexarDocProduto(ctx(PMO), { key, tipo: 'msds', arquivo: d1 })).rejects.toThrow('Só o Regulatório');
    await expect(S.anexarDocProduto(ctx(COM), { key, tipo: 'msds', arquivo: d1 })).rejects.toThrow('Só o Regulatório');
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'msds', arquivo: await arquivo(REG, 'msds.pdf', 'm1', 'application/pdf'), validade: '2028-01-31' });
    const clvBr = await arquivo(REG, 'clv-br.pdf', 'c1', 'application/pdf');
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'clv', arquivo: clvBr, paises: ['Brasil'], validade: '2027-06-30' });
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'clv', arquivo: await arquivo(REG, 'clv-pl.pdf', 'c2', 'application/pdf'), paises: ['Polônia'] });
    // O dossiê não leva país, mesmo se a tela mandar.
    const prod = await produto(key);
    const docs = prod.documentos!;
    expect(docs.map((d) => [d.tipo, d.n, d.status, d.paises.join('+')])).toEqual([
      ['dossie', 1, 'substituido', ''],
      ['dossie', 2, 'vigente', ''],
      ['msds', 1, 'vigente', ''],
      ['clv', 1, 'vigente', 'Brasil'],
      ['clv', 2, 'vigente', 'Polônia'], // outro país: não substitui o do Brasil
    ]);
    expect(docs.find((d) => d.tipo === 'msds')!.validade).toBe('2028-01-31');

    // Só Regulatório e Comercial veem; os outros setores e o solicitante não veem a lista nem o arquivo.
    const { decidirArquivo } = await import('@/lib/acesso-arquivo');
    expect((await S.estado(repo, ctx(COM).user, agora)).produtos.find((p) => p.key === key)!.documentos).toHaveLength(5);
    expect((await S.estado(repo, ctx(REG).user, agora)).produtos.find((p) => p.key === key)!.documentos).toHaveLength(5);
    for (const quem of [PCP, MKT, PMO, LAB, SUP]) expect((await S.estado(repo, ctx(quem).user, agora)).produtos.find((p) => p.key === key)!.documentos).toEqual([]);
    for (const quem of [PCP, MKT, PMO]) expect(await decidirArquivo(repo, ctx(quem).user, await meta(d2), false)).toMatchObject({ ok: false, status: 404 });
    expect((await S.estado(repo, ctx(SOL).user, agora)).produtos.find((p) => p.key === key)!.documentos).toEqual([]);
    expect(await decidirArquivo(repo, ctx(SOL).user, await meta(d2), false)).toMatchObject({ ok: false, status: 404 });
    expect(await decidirArquivo(repo, ctx(COM).user, await meta(d2), true)).toEqual({ ok: true });
    // Versão substituída: só consulta.
    expect(await decidirArquivo(repo, ctx(COM).user, await meta(d1), false)).toEqual({ ok: true });
    expect(await decidirArquivo(repo, ctx(COM).user, await meta(d1), true)).toMatchObject({ ok: false, status: 403 });
  });
});

describe('aviso automático de validade', () => {
  it('avisa uma vez aos 60 dias e outra ao vencer, na Central e por e-mail', async () => {
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Gel Fixador', peca: 'arte', paises: [], arquivo: await arquivo(PMO, 'g.png', 'g') });
    const key = 'gel-fixador';
    // Validade daqui a 90 dias: sem aviso ainda. Sem validade: nunca avisa.
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'clv', arquivo: await arquivo(REG, 'clv.pdf', 'c', 'application/pdf'), paises: ['Brasil'], validade: '2027-03-08' });
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'dossie', arquivo: await arquivo(REG, 'd.pdf', 'd', 'application/pdf') });
    const sis = () => ({ ...ctx(PMO), user: S.USUARIO_SISTEMA });
    expect(await S.verificarValidades(sis())).toBe(0);

    // 40 dias depois: faltam ~50 dias → 1 aviso, e só 1 mesmo conferindo de novo.
    agora += 40 * 86_400_000;
    expect(await S.verificarValidades(sis())).toBe(1);
    expect(await S.verificarValidades(sis())).toBe(0);
    let avisos = await repo.list<Aviso>('aviso');
    const doc = avisos.filter((a) => a.titulo.startsWith('Documento'));
    expect(doc.map((a) => a.titulo)).toEqual(['Documento vence em breve: Gel Fixador']);
    expect(doc[0]!.texto).toContain('CLV (certificado de livre venda) para Brasil v1 vence em 08/03/27');
    expect(doc[0]!.setores).toEqual(['regulatorio', 'comercial']);
    expect(correio.enviados.at(-1)!.para).toEqual([COM, REG].sort());
    // Quem não vê os documentos não recebe o aviso.
    expect((await S.estado(repo, ctx(MKT).user, agora)).avisos.some((a) => a.titulo.startsWith('Documento'))).toBe(false);

    // Depois do vencimento: aviso de vencido, uma vez.
    agora = br('2027-03-09T08:00:00');
    expect(await S.verificarValidades(sis())).toBe(1);
    expect(await S.verificarValidades(sis())).toBe(0);
    avisos = await repo.list<Aviso>('aviso');
    expect(avisos.filter((a) => a.titulo === 'Documento vencido: Gel Fixador')).toHaveLength(1);

    // Documento que já chega vencido avisa na hora, só como vencido. Versão nova encerra os avisos da antiga.
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'msds', arquivo: await arquivo(REG, 'm.pdf', 'm', 'application/pdf'), validade: '2027-01-01' });
    expect((await repo.list<Aviso>('aviso')).filter((a) => a.texto.includes('MSDS'))).toHaveLength(1);
    await S.anexarDocProduto(ctx(REG), { key, tipo: 'clv', arquivo: await arquivo(REG, 'clv2.pdf', 'c2', 'application/pdf'), paises: ['Brasil'], validade: '2029-01-01' });
    expect(await S.verificarValidades(sis())).toBe(0);
  });
});

describe('idiomas da etiqueta por país', () => {
  it('a solicitação guarda os idiomas do cadastro; só o PMO mantém o cadastro', async () => {
    // Carga inicial a partir da planilha de exportação.
    const cad0 = await S.lerIdiomas(repo);
    expect(cad0.linhas.find((x) => x.pais === 'França')?.idiomas).toEqual(['Francês']);
    expect(cad0.linhas.find((x) => x.pais === 'Polônia')?.idiomas).toEqual(['Inglês']);
    expect(cad0.linhas.find((x) => x.pais === 'Argentina')?.idiomas).toEqual(['Espanhol']);
    expect(cad0.linhas.find((x) => x.pais === 'Estados Unidos')?.idiomas).toEqual([]);

    const { id } = await S.criarPedido(ctx(COM), { produtoNovo: true, produto: 'Óleo X', volumetria: 60, pecas: ['etiqueta'], paises: ['França', 'Estados Unidos'], exportacao: true, embarque: '2027-03-01', dataDesejada: '2027-03-01' });
    let p = await pedido(id);
    expect(p.idiomasEtiqueta).toEqual([
      { pais: 'França', idiomas: ['Francês'], obs: '' },
      { pais: 'Estados Unidos', idiomas: [], obs: 'Ainda não definido.' },
    ]);
    expect(p.historico.find((h) => h.acao === 'Idiomas da etiqueta conforme o cadastro')?.obs).toBe('França: Francês. Sem idioma cadastrado: Estados Unidos.');

    // Só o PMO edita.
    await expect(S.salvarIdioma(ctx(COM), { pais: 'França', idiomas: ['Inglês'] })).rejects.toThrow('Só o PMO edita');
    await expect(S.salvarIdioma(ctx(SOL), { pais: 'França', idiomas: ['Inglês'] })).rejects.toThrow('Só o PMO edita');
    for (const quem of [REG, MKT]) await expect(S.salvarIdioma(ctx(quem), { pais: 'França', idiomas: ['Inglês'] })).rejects.toThrow('Só o PMO edita');
    expect(cad0.linhas.find((x) => x.pais === 'Europa (versão EU)')?.idiomas).toEqual(['Francês', 'Inglês', 'Holandês']);
    await expect(S.salvarIdioma(ctx(PMO), { pais: 'França', idiomas: [] })).rejects.toThrow('pelo menos um idioma');

    await S.salvarIdioma(ctx(PMO), { pais: 'frança', idiomas: ['Francês', 'Inglês'], obs: 'Nova exigência' });
    await S.salvarIdioma(ctx(PMO), { pais: 'Holanda', idiomas: ['Holandês'] });
    const cad = await S.lerIdiomas(repo);
    expect(cad.linhas.filter((x) => x.pais === 'França')).toHaveLength(1);
    expect(cad.linhas.find((x) => x.pais === 'França')).toMatchObject({ idiomas: ['Francês', 'Inglês'], nome: 'Paula Moreira' });
    expect(cad.mudancas.map((m) => [m.pais, m.antes?.idiomas ?? null, m.depois?.idiomas ?? null])).toEqual([
      ['França', ['Francês'], ['Francês', 'Inglês']],
      ['Holanda', null, ['Holandês']],
    ]);

    // A solicitação já aberta guarda o que valia; país novo do cadastro passa a ser aceito.
    p = await pedido(id);
    expect(p.idiomasEtiqueta![0]!.idiomas).toEqual(['Francês']);
    const nova = await S.criarPedido(ctx(COM), { produtoNovo: true, produto: 'Óleo Y', volumetria: 60, pecas: ['etiqueta'], paises: ['Holanda', 'Atlântida'], dataDesejada: '2027-03-01' });
    expect((await pedido(nova.id)).paises).toEqual(['Holanda']);
    expect((await pedido(nova.id)).idiomasEtiqueta).toEqual([{ pais: 'Holanda', idiomas: ['Holandês'], obs: '' }]);

    // Tirar do cadastro também fica registrado.
    await S.salvarIdioma(ctx(PMO), { pais: 'Holanda', remover: true });
    expect((await S.lerIdiomas(repo)).mudancas.at(-1)).toMatchObject({ pais: 'Holanda', depois: null });
    expect((await S.estado(repo, ctx(SOL).user, agora)).idiomas.linhas.some((x) => x.pais === 'Holanda')).toBe(false);
  });
});

describe('produto escolhido da lista (catálogo)', () => {
  const dados = { volumetria: 250, pecas: ['arte', 'rotulo', 'etiqueta'], dataDesejada: '2027-06-01' };
  it('nome fora da lista só entra marcado como produto novo, e o mesmo produto não se repete', async () => {
    await expect(S.criarPedido(ctx(SOL), { ...dados, produto: 'Sérum Brilho' })).rejects.toThrow('Escolha o produto na lista');
    const a = await S.criarPedido(ctx(SOL), { ...dados, produto: 'Sérum Brilho', produtoNovo: true });
    // Já existe (por uma solicitação, ainda sem galeria): não precisa marcar como novo e fica com o nome cadastrado.
    const b = await S.criarPedido(ctx(COM), { ...dados, produto: 'serum brilho', pecas: ['etiqueta'] });
    expect((await pedido(b.id)).produto).toBe('Sérum Brilho');
    expect((await pedido(b.id)).produtoKey).toBe((await pedido(a.id)).produtoKey);
    // A lista vem para todos, mesmo quem não vê a solicitação, só com nome e contagem.
    const cat = (await S.estado(repo, ctx(MKT).user, agora)).catalogo;
    expect(cat.filter((i) => i.nome === 'Sérum Brilho')).toEqual([{ key: 'serum-brilho', nome: 'Sérum Brilho', codigo: null, linha: null, naGaleria: [], pedidos: 2 }]);
  });
  it('a lista mostra as peças que o produto já tem na galeria e acha nomes parecidos', async () => {
    const { montarCatalogo, parecidos, buscarNoCatalogo } = await import('@/lib/produtos');
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Máscara Ômega', peca: 'rotulo', paises: [], arquivo: await arquivo(PMO, 'r.png', 'r') });
    await S.carregarArteAntiga(ctx(PMO), { produto: 'Máscara Ômega', peca: 'arte', paises: [], arquivo: await arquivo(PMO, 'a.png', 'a') });
    const cat = montarCatalogo(await repo.list<Produto>('produto'), []);
    expect(cat.find((i) => i.key === 'mascara-omega')!.naGaleria).toEqual(['arte', 'rotulo']);
    expect(parecidos(cat, 'Mascara Omega 250ml').map((i) => i.nome)).toEqual(['Máscara Ômega']);
    expect(parecidos(cat, 'Omega Máscara Rótulo').map((i) => i.nome)).toEqual(['Máscara Ômega']);
    expect(parecidos(cat, 'Shampoo Liso')).toEqual([]);
    expect(buscarNoCatalogo(cat, 'omega masc').map((i) => i.nome)).toEqual(['Máscara Ômega']);
  });
});

describe('produtos da planilha de portfólio', () => {
  it('entram todos na lista, com código e linha, sem duplicar ao semear de novo', async () => {
    const { semearProdutos } = await import('@/server/seed');
    const { PRODUTOS_PLANILHA } = await import('@/lib/produtos-planilha');
    await S.carregarArteAntiga(ctx(PMO), { produto: 'GENOMA - MASCARA PRO-GENO 200G UNICA', peca: 'rotulo', paises: [], arquivo: await arquivo(PMO, 'g.png', 'g') });
    await semearProdutos(repo);
    await semearProdutos(repo);
    const cat = (await S.estado(repo, ctx(SOL).user, agora)).catalogo;
    expect(cat.length).toBe(PRODUTOS_PLANILHA.length);
    expect(PRODUTOS_PLANILHA.length).toBe(136);
    const g = cat.find((i) => i.nome === 'GENOMA - MASCARA PRO-GENO 200G UNICA')!;
    expect(g).toMatchObject({ codigo: '4000100007', linha: 'GENOMA', naGaleria: ['rotulo'] });
    expect(cat.find((i) => i.nome === 'Gloss labial 6ml - MIRRA')).toMatchObject({ codigo: null, linha: 'MIRRA' });
    // A galeria continua só com o que tem arte.
    expect((await S.estado(repo, ctx(SOL).user, agora)).produtos.filter((p) => p.versoes.length > 0)).toHaveLength(1);
    // Escolher da lista não pede "produto novo" e usa o nome cadastrado.
    const { id } = await S.criarPedido(ctx(SOL), { produto: 'genoma - mascara pro-geno 200g unica', volumetria: 200, pecas: ['etiqueta'], dataDesejada: '2027-06-01' });
    expect((await pedido(id)).produto).toBe('GENOMA - MASCARA PRO-GENO 200G UNICA');
  });
});

describe('volumetria do ERP (simulado)', () => {
  it('lê a medida do nome e responde pelo código do produto', async () => {
    const { volumeDoNome } = await import('@/lib/erp');
    expect(volumeDoNome('GENOMA - SHAMPOO PRO-GENO 500ML UNICA')).toEqual({ volumetria: 500, unidade: 'ml' });
    expect(volumeDoNome('BOTULINICA - SHAMPOO ANTI AGE 1L BIOTOX')).toEqual({ volumetria: 1000, unidade: 'ml' });
    expect(volumeDoNome('TERRA COCO - MASCARA TODA DE COCO 1KG UNICA')).toEqual({ volumetria: 1000, unidade: 'g' });
    expect(volumeDoNome('100Tímetros Condicionador - Anti-queda Fashion Gold 300g')).toEqual({ volumetria: 300, unidade: 'g' });
    expect(volumeDoNome('KIT FASHION GOLD - DEEP CARE')).toBeNull();

    const { semearProdutos } = await import('@/server/seed');
    await semearProdutos(repo);
    expect(await S.consultarErp(ctx(SOL), { produto: 'genoma - shampoo pro-geno 500ml unica' })).toMatchObject({
      encontrado: true, codigo: '4000100015', volumetria: 500, unidade: 'ml', fonte: 'ERP (simulado)',
    });
    expect(await S.consultarErp(ctx(SOL), { produto: 'KIT FASHION GOLD - DEEP CARE' })).toMatchObject({ encontrado: true, volumetria: null });
    expect(await S.consultarErp(ctx(SOL), { produto: 'Gloss labial 6ml - MIRRA' })).toMatchObject({ encontrado: false, motivo: expect.stringContaining('sem código') });
    expect(await S.consultarErp(ctx(SOL), { produto: 'Produto que não existe' })).toMatchObject({ encontrado: false, motivo: expect.stringContaining('Produto novo') });

    // Volumetria diferente da do ERP: a solicitação abre, e a diferença fica no histórico.
    const base = { produto: 'GENOMA - SHAMPOO PRO-GENO 500ML UNICA', pecas: ['etiqueta'], dataDesejada: '2027-06-01' };
    const igual = await S.criarPedido(ctx(SOL), { ...base, volumetria: 500 });
    expect((await pedido(igual.id)).historico.some((h) => h.acao === 'Volumetria diferente do ERP')).toBe(false);
    const dif = await S.criarPedido(ctx(SOL), { ...base, volumetria: 250 });
    expect((await pedido(dif.id)).historico.find((h) => h.acao === 'Volumetria diferente do ERP')!.obs).toBe('ERP (simulado): 500 ml. Informada: 250.');
  });
});

describe('ficha técnica vinda de outro sistema (simulado)', () => {
  it('chega preenchida pelo código do produto, na solicitação e na alteração', async () => {
    const { semearProdutos } = await import('@/server/seed');
    await semearProdutos(repo);
    const { id } = await S.criarPedido(ctx(SOL), { produto: 'GENOMA - SHAMPOO PRO-GENO 500ML UNICA', volumetria: 500, pecas: ['arte'], dataDesejada: '2027-06-01' });
    const p = await pedido(id);
    expect(p.etapa).toBe('criacao');
    expect(p.fichas).toHaveLength(1);
    expect(p.fichas[0]).toMatchObject({ v: 1, origem: 'Sistema de fichas técnicas (simulado)', campos: { nome: 'GENOMA - SHAMPOO PRO-GENO 500ML UNICA', linha: 'GENOMA', volume: '500 ml' } });
    expect(p.historico.some((h) => h.acao === 'Ficha técnica preenchida pelo Sistema de fichas técnicas (simulado)')).toBe(true);
    const prod = await produto(p.produtoKey);
    expect(prod.fichas).toHaveLength(1);
    // O Marketing ainda pode salvar uma versão nova.
    await S.salvarFicha(ctx(MKT), { id, campos: { ...p.fichas[0]!.campos, marca: 'Ybera' } });
    expect((await pedido(id)).fichas).toHaveLength(2);
    // Produto novo: sem ficha no sistema, o Marketing preenche.
    const novo = await S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Sérum Novo', volumetria: 30, pecas: ['arte'], dataDesejada: '2027-06-01' });
    expect((await pedido(novo.id)).fichas).toHaveLength(0);
  });

  it('pedidos parados em etapas que saíram do fluxo vão para a Criação das peças', async () => {
    const { id } = await S.criarPedido(ctx(SOL), { produtoNovo: true, produto: 'Antigo', volumetria: 60, pecas: ['etiqueta'], dataDesejada: '2027-12-31' });
    const velho = await pedido(id);
    await repo.put('pedido', id, { ...velho, etapa: 'reg_prearte', plano: ['prearte', 'reg_prearte', 'criacao', 'sauana', 'reg_final', 'suprimentos', 'laboratorio', 'concluido'] });
    expect(await S.migrarEtapasAntigas(repo, agora)).toBe(1);
    const p = await pedido(id);
    expect(p.etapa).toBe('criacao');
    expect(p.plano).toEqual(['criacao', 'reg_final', 'suprimentos', 'laboratorio', 'concluido']);
    expect(await S.migrarEtapasAntigas(repo, agora)).toBe(0);
  });
});
