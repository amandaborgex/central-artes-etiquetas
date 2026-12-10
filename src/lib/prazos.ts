import { aplicarPrazo, diasCorridosEntre, diasUteisEntre, type Prazo } from './tempo';
import { montarPlano, type ConfigPrazos, type EtapaId, type Pedido, type Prioridade } from './tipos';

const hu = (v: number): Prazo => ({ v, u: 'hu' });
const du = (v: number): Prazo => ({ v, u: 'du' });
const dc = (v: number): Prazo => ({ v, u: 'dc' });

/** Valores iniciais da tabela (SLA-GQ-001). */
export function prazosIniciais(): ConfigPrazos {
  return {
    etapas: {
      resposta: { baixa: hu(24), media: hu(8), alta: hu(3) },
      prearte: { baixa: du(10), media: du(5), alta: du(2) },
      reg_prearte: { baixa: du(5), media: du(3), alta: du(1) },
      criacao: { baixa: dc(30), media: dc(15), alta: du(2) },
      sauana: { baixa: du(5), media: du(3), alta: du(1) },
      reg_final: { baixa: dc(15), media: dc(10), alta: du(2) },
      suprimentos: { baixa: dc(90), media: dc(60), alta: dc(20) },
      laboratorio: { baixa: dc(5), media: dc(3), alta: du(2) },
    },
    em: null,
    por: null,
    porNome: null,
  };
}

export function prazoDaEtapa(cfg: ConfigPrazos, etapa: EtapaId, prio: Prioridade): Prazo | null {
  if (etapa === 'concluido') return null;
  return cfg.etapas[etapa][prio];
}

/** Encadeia os prazos das etapas, sem ajustes, a partir de `inicio`. */
export function encadear(cfg: ConfigPrazos, etapas: EtapaId[], prio: Prioridade, inicio: number): number {
  let t = inicio;
  for (const e of etapas) {
    const p = prazoDaEtapa(cfg, e, prio);
    if (p) t = aplicarPrazo(t, p);
  }
  return t;
}

/** Previsão de conclusão de um pedido em andamento: prazo da etapa atual + as seguintes do plano. */
export function previsaoPedido(cfg: ConfigPrazos, p: Pick<Pedido, 'plano' | 'etapa' | 'prazoAte' | 'prioridade' | 'etapaDesde'>, agora: number): number | null {
  if (p.etapa === 'concluido') return null;
  const i = p.plano.indexOf(p.etapa);
  const atualFim = p.prazoAte ?? encadear(cfg, [p.etapa], p.prioridade, p.etapaDesde);
  return encadear(cfg, p.plano.slice(i + 1), p.prioridade, Math.max(atualFim, agora));
}

export type PrioridadePorData = {
  prioridade: Prioridade;
  /** false quando nem a prioridade alta conclui até a data desejada. */
  atende: boolean;
  previsoes: Record<Prioridade, number>;
};

/**
 * A prioridade sai da data desejada, nunca da escolha de quem pede: é a mais baixa cuja
 * previsão (soma dos prazos, sem ajustes) termina até a data. Se nenhuma termina, fica alta.
 */
export function prioridadePorData(cfg: ConfigPrazos, plano: EtapaId[], agora: number, alvo: number): PrioridadePorData {
  const previsoes = {
    baixa: encadear(cfg, plano, 'baixa', agora),
    media: encadear(cfg, plano, 'media', agora),
    alta: encadear(cfg, plano, 'alta', agora),
  };
  for (const p of ['baixa', 'media', 'alta'] as Prioridade[]) {
    if (previsoes[p] <= alvo) return { prioridade: p, atende: true, previsoes };
  }
  return { prioridade: 'alta', atende: false, previsoes };
}

export type LinhaLeadTime = {
  prio: Prioridade;
  comEtiqueta: { fim: number; corridos: number; uteis: number };
  semEtiqueta: { fim: number; corridos: number; uteis: number };
};

export function leadTime(cfg: ConfigPrazos, agora: number): LinhaLeadTime[] {
  const calc = (prio: Prioridade, etiqueta: boolean) => {
    const plano = montarPlano(etiqueta ? ['etiqueta'] : ['arte']);
    const fim = encadear(cfg, plano, prio, agora);
    return { fim, corridos: diasCorridosEntre(agora, fim), uteis: diasUteisEntre(agora, fim) };
  };
  return (['alta', 'media', 'baixa'] as Prioridade[]).map((prio) => ({
    prio,
    comEtiqueta: calc(prio, true),
    semEtiqueta: calc(prio, false),
  }));
}
