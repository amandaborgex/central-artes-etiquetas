import { diasCorridosEntre, diasUteisEntre, horasUteisEntre } from './tempo';
import { ETAPAS, ETAPAS_COM_PRAZO, type EtapaId, type Gravidade, type Pedido, type RegEtapa, type Setor } from './tipos';

export type Filtro = { fluxo: 'todos' | 'exportacao'; dias: 30 | 90 | 365 | null };

export type LinhaEtapa = { etapa: EtapaId; avaliadas: number; atrasadas: number; pct: number; tetUteis: number | null; prazoMedioUteis: number | null };
export type Descumprimento = { pedidoId: string; codigo: string; produto: string; etapa: EtapaId; indice: number; prazoAte: number; fim: number | null; atrasoUteis: number; capa: string | null };

export type Indicadores = {
  pedidos: number;
  as: { avaliadas: number; atrasadas: number; pct: number };
  nnc: { total: number; porSetor: Record<'marketing' | 'regulatorio' | 'suprimentos', Record<Gravidade, number>> };
  tef: { concluidos: number; realizadoMedio: number | null; previstoMedio: number | null; lista: { codigo: string; produto: string; realizado: number; previsto: number }[] };
  revisoes: number;
  porEtapa: LinhaEtapa[];
  descumprimentos: Descumprimento[];
  setores: LinhaSetor[];
  parado: LinhaParado[];
  voltas: { total: number; solicitacoes: LinhaVoltas[] };
};

/** Atraso por setor: só as etapas que o setor executa. Tempo em dias úteis de 10 h (7h-17h). */
export type LinhaSetor = {
  setor: Setor;
  etapas: EtapaId[];
  passagens: number;
  avaliadas: number;
  atrasadas: number;
  pct: number;
  paradoMedio: number | null;
  atrasoMedio: number | null;
  emAndamento: number;
  atrasadasAgora: number;
  devolveu: number;
};

/** Quantas solicitações estão em cada etapa agora e há quanto tempo. */
export type LinhaParado = {
  etapa: EtapaId;
  agora: number;
  atrasadasAgora: number;
  paradoAgoraMedio: number | null;
  maisAntigo: { pedidoId: string; codigo: string; produto: string; dias: number } | null;
  paradoMedio: number | null;
  passagens: number;
  devolveu: number;
  recebeuDeVolta: number;
};

/** Volta para revisão: a solicitação saiu de uma etapa para outra igual ou anterior (ajuste, devolução ou NC). */
export type Volta = { de: EtapaId; para: EtapaId; em: number };
export type LinhaVoltas = { pedidoId: string; codigo: string; produto: string; etapaAtual: EtapaId; voltas: number; ajustes: number; ncs: number; detalhe: Volta[] };

/** Uma etapa é avaliável quando terminou, ou quando ainda está aberta mas já passou do prazo. */
function avaliavel(r: RegEtapa, agora: number): boolean {
  return r.prazoAte !== null && (r.fim !== null || agora > r.prazoAte);
}
function atrasada(r: RegEtapa, agora: number): boolean {
  return r.prazoAte !== null && (r.fim ?? agora) > r.prazoAte;
}

export function filtrar(pedidos: Pedido[], f: Filtro, agora: number): Pedido[] {
  const desde = f.dias === null ? -Infinity : agora - f.dias * 86_400_000;
  return pedidos.filter((p) => p.criadoEm >= desde && (f.fluxo === 'todos' || p.fluxo === 'exportacao'));
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const HORAS_DIA = 10;
/** Tempo parado na etapa, em dias úteis (fração), até a saída ou até agora. */
export const diasParado = (r: RegEtapa, agora: number) => horasUteisEntre(r.inicio, r.fim ?? agora) / HORAS_DIA;
const ORDEM = Object.keys(ETAPAS) as EtapaId[];

export function voltasDoPedido(p: Pedido): Volta[] {
  const v: Volta[] = [];
  for (let i = 0; i + 1 < p.etapas.length; i++) {
    const a = p.etapas[i]!;
    const b = p.etapas[i + 1]!;
    if (ORDEM.indexOf(b.etapa) <= ORDEM.indexOf(a.etapa)) v.push({ de: a.etapa, para: b.etapa, em: b.inicio });
  }
  return v;
}

const SETORES_EXECUTORES: Setor[] = ['marketing', 'regulatorio', 'suprimentos', 'laboratorio'];

export function calcular(todos: Pedido[], f: Filtro, agora: number): Indicadores {
  const pedidos = filtrar(todos, f, agora);
  const regs = pedidos.flatMap((p) => p.etapas.map((r, i) => ({ p, r, i })));
  const aval = regs.filter(({ r }) => avaliavel(r, agora));
  const atr = aval.filter(({ r }) => atrasada(r, agora));

  const porSetor = {
    marketing: { leve: 0, moderada: 0, critica: 0 },
    regulatorio: { leve: 0, moderada: 0, critica: 0 },
    suprimentos: { leve: 0, moderada: 0, critica: 0 },
  };
  let totalNc = 0;
  for (const p of pedidos)
    for (const nc of p.ncs) {
      porSetor[nc.setor][nc.gravidade]++;
      totalNc++;
    }

  const concluidos = pedidos.filter((p) => p.concluidoEm !== null);
  const lista = concluidos.map((p) => ({
    codigo: p.codigo,
    produto: p.produto,
    realizado: diasCorridosEntre(p.criadoEm, p.concluidoEm as number),
    previsto: diasCorridosEntre(p.criadoEm, p.previsaoInicial),
  }));

  const porEtapa: LinhaEtapa[] = ETAPAS_COM_PRAZO.map((etapa) => {
    const daEtapa = aval.filter(({ r }) => r.etapa === etapa);
    const n = daEtapa.filter(({ r }) => atrasada(r, agora)).length;
    const fechadas = daEtapa.filter(({ r }) => r.fim !== null);
    return {
      etapa,
      avaliadas: daEtapa.length,
      atrasadas: n,
      pct: daEtapa.length ? (n / daEtapa.length) * 100 : 0,
      tetUteis: media(fechadas.map(({ r }) => diasUteisEntre(r.inicio, r.fim as number))),
      prazoMedioUteis: media(daEtapa.map(({ r }) => diasUteisEntre(r.inicio, r.prazoAte as number))),
    };
  });

  const descumprimentos: Descumprimento[] = atr
    .filter(({ p }) => p.fluxo === 'exportacao')
    .map(({ p, r, i }) => ({
      pedidoId: p.id,
      codigo: p.codigo,
      produto: p.produto,
      etapa: r.etapa,
      indice: i,
      prazoAte: r.prazoAte as number,
      fim: r.fim,
      atrasoUteis: Math.max(0, diasUteisEntre(r.prazoAte as number, r.fim ?? agora)),
      capa: r.capa,
    }))
    .sort((a, b) => b.prazoAte - a.prazoAte);

  // Revisões: voltas de etapa por solicitação do período.
  const voltasPorPedido = pedidos.map((p) => ({ p, v: voltasDoPedido(p) }));
  const todasVoltas = voltasPorPedido.flatMap(({ v }) => v);
  const solicitacoes: LinhaVoltas[] = voltasPorPedido
    .filter(({ p, v }) => v.length || p.ajustes || p.ncs.length)
    .map(({ p, v }) => ({ pedidoId: p.id, codigo: p.codigo, produto: p.produto, etapaAtual: p.etapa, voltas: v.length, ajustes: p.ajustes, ncs: p.ncs.length, detalhe: v }))
    .sort((a, b) => b.voltas - a.voltas || b.ncs - a.ncs);

  // Retrato de agora: todas as solicitações em andamento, sem filtro de período.
  const abertas = todos.filter((p) => p.concluidoEm === null && p.etapa !== 'concluido' && (f.fluxo === 'todos' || p.fluxo === 'exportacao'));

  const parado: LinhaParado[] = ETAPAS_COM_PRAZO.map((etapa) => {
    const nela = abertas.flatMap((p) => {
      const r = p.etapas.at(-1);
      return p.etapa === etapa && r && r.etapa === etapa ? [{ p, r }] : [];
    });
    const tempos = nela.map(({ p, r }) => ({ p, dias: diasParado(r, agora), atrasada: r.prazoAte !== null && agora > r.prazoAte }));
    const velho = [...tempos].sort((a, b) => b.dias - a.dias)[0];
    const passagens = regs.filter(({ r }) => r.etapa === etapa);
    return {
      etapa,
      agora: nela.length,
      atrasadasAgora: tempos.filter((t) => t.atrasada).length,
      paradoAgoraMedio: media(tempos.map((t) => t.dias)),
      maisAntigo: velho ? { pedidoId: velho.p.id, codigo: velho.p.codigo, produto: velho.p.produto, dias: velho.dias } : null,
      paradoMedio: media(passagens.map(({ r }) => diasParado(r, agora))),
      passagens: passagens.length,
      devolveu: todasVoltas.filter((v) => v.de === etapa).length,
      recebeuDeVolta: todasVoltas.filter((v) => v.para === etapa).length,
    };
  });

  const setores: LinhaSetor[] = SETORES_EXECUTORES.map((setor) => {
    const etapas = ETAPAS_COM_PRAZO.filter((e) => ETAPAS[e].setor === setor);
    const passagens = regs.filter(({ r }) => etapas.includes(r.etapa as never));
    const avaliadas = passagens.filter(({ r }) => avaliavel(r, agora));
    const atrasadas = avaliadas.filter(({ r }) => atrasada(r, agora));
    const linhas = parado.filter((l) => etapas.includes(l.etapa as never));
    return {
      setor,
      etapas,
      passagens: passagens.length,
      avaliadas: avaliadas.length,
      atrasadas: atrasadas.length,
      pct: avaliadas.length ? (atrasadas.length / avaliadas.length) * 100 : 0,
      paradoMedio: media(passagens.map(({ r }) => diasParado(r, agora))),
      atrasoMedio: media(atrasadas.map(({ r }) => horasUteisEntre(r.prazoAte as number, r.fim ?? agora) / HORAS_DIA)),
      emAndamento: linhas.reduce((n, l) => n + l.agora, 0),
      atrasadasAgora: linhas.reduce((n, l) => n + l.atrasadasAgora, 0),
      devolveu: todasVoltas.filter((v) => etapas.includes(v.de as never)).length,
    };
  });

  return {
    setores,
    parado,
    voltas: { total: todasVoltas.length, solicitacoes },
    pedidos: pedidos.length,
    as: { avaliadas: aval.length, atrasadas: atr.length, pct: aval.length ? (atr.length / aval.length) * 100 : 0 },
    nnc: { total: totalNc, porSetor },
    tef: { concluidos: concluidos.length, realizadoMedio: media(lista.map((x) => x.realizado)), previstoMedio: media(lista.map((x) => x.previsto)), lista },
    revisoes: pedidos.filter((p) => p.revisaoReg !== null).length,
    porEtapa,
    descumprimentos,
  };
}
