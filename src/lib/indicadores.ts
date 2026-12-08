import { diasCorridosEntre, diasUteisEntre } from './tempo';
import { ETAPAS_COM_PRAZO, type EtapaId, type Gravidade, type Pedido, type RegEtapa } from './tipos';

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
};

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

  return {
    pedidos: pedidos.length,
    as: { avaliadas: aval.length, atrasadas: atr.length, pct: aval.length ? (atr.length / aval.length) * 100 : 0 },
    nnc: { total: totalNc, porSetor },
    tef: { concluidos: concluidos.length, realizadoMedio: media(lista.map((x) => x.realizado)), previstoMedio: media(lista.map((x) => x.previsto)), lista },
    revisoes: pedidos.filter((p) => p.revisaoReg !== null).length,
    porEtapa,
    descumprimentos,
  };
}
