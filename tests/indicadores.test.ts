import { describe, expect, it } from 'vitest';
import { calcular, voltasDoPedido } from '@/lib/indicadores';
import { horasUteisEntre } from '@/lib/tempo';
import type { EtapaId, Pedido, RegEtapa } from '@/lib/tipos';

// Instante em Brasília (UTC-3).
const br = (s: string) => Date.parse(`${s}-03:00`);

function reg(etapa: EtapaId, inicio: string, fim: string | null, prazoAte: string): RegEtapa {
  return { etapa, inicio: br(inicio), fim: fim ? br(fim) : null, prazo: { v: 1, u: 'du' }, prazoAte: br(prazoAte), respostaAte: null, assumidoEm: null, capa: null } as RegEtapa;
}

function pedido(codigo: string, etapas: RegEtapa[], extra: Partial<Pedido> = {}): Pedido {
  const ultima = etapas.at(-1)!;
  return {
    id: codigo,
    codigo,
    produto: `Produto ${codigo}`,
    fluxo: 'arte',
    criadoEm: etapas[0]!.inicio,
    etapa: ultima.fim === null ? ultima.etapa : 'concluido',
    etapas,
    ncs: [],
    ajustes: 0,
    devolucoes: [],
    concluidoEm: ultima.fim,
    previsaoInicial: etapas[0]!.inicio,
    revisaoReg: null,
    ...extra,
  } as Pedido;
}

describe('horas úteis', () => {
  it('conta só o expediente de dias úteis', () => {
    // Sexta 16h até segunda 9h: 1 h na sexta + 2 h na segunda.
    expect(horasUteisEntre(br('2026-12-04T16:00'), br('2026-12-07T09:00'))).toBe(3);
    expect(horasUteisEntre(br('2026-12-07T09:00'), br('2026-12-07T08:00'))).toBe(0);
  });
});

describe('indicadores por setor e etapa', () => {
  const agora = br('2026-12-10T12:00');
  // A: voltou do Reg. arte final para a Criação (ajuste) e está parada na Criação, com prazo vencido.
  const a = pedido(
    'A',
    [
      reg('criacao', '2026-12-01T08:00', '2026-12-02T08:00', '2026-12-03T17:00'),
      reg('reg_final', '2026-12-02T08:00', '2026-12-03T08:00', '2026-12-04T17:00'),
      reg('criacao', '2026-12-03T08:00', null, '2026-12-08T17:00'),
    ],
    { ajustes: 1 },
  );
  // B: em Suprimentos dentro do prazo, sem voltas.
  const b = pedido('B', [reg('suprimentos', '2026-12-10T08:00', null, '2026-12-20T17:00')]);
  const ind = calcular([a, b], { fluxo: 'todos', dias: null }, agora);

  it('conta quantas solicitações estão em cada etapa agora', () => {
    const cri = ind.parado.find((l) => l.etapa === 'criacao')!;
    expect(cri.agora).toBe(1);
    expect(cri.atrasadasAgora).toBe(1);
    expect(cri.maisAntigo?.codigo).toBe('A');
    // 03/12 8h até 10/12 12h: 03, 04, 07, 08, 09 (9+10+10+10+10 = 49 h) + 10/12 até 12h (5 h) = 54 h = 5,4 d.u.
    expect(cri.maisAntigo?.dias).toBeCloseTo(5.4);
    expect(ind.parado.find((l) => l.etapa === 'suprimentos')!.agora).toBe(1);
    expect(ind.parado.find((l) => l.etapa === 'reg_final')!.agora).toBe(0);
  });

  it('conta as voltas para revisão e quem devolveu', () => {
    expect(voltasDoPedido(a)).toEqual([{ de: 'reg_final', para: 'criacao', em: br('2026-12-03T08:00') }]);
    expect(ind.voltas.total).toBe(1);
    expect(ind.voltas.solicitacoes.map((s) => s.codigo)).toEqual(['A']);
    expect(ind.parado.find((l) => l.etapa === 'reg_final')!.devolveu).toBe(1);
    expect(ind.parado.find((l) => l.etapa === 'criacao')!.recebeuDeVolta).toBe(1);
  });

  it('separa o atraso por setor', () => {
    const mkt = ind.setores.find((s) => s.setor === 'marketing')!;
    expect(mkt.passagens).toBe(2);
    expect(mkt.atrasadas).toBe(1);
    expect(mkt.atrasadasAgora).toBe(1);
    const reg_ = ind.setores.find((s) => s.setor === 'regulatorio')!;
    expect(reg_.devolveu).toBe(1);
    expect(reg_.atrasadas).toBe(0);
    expect(reg_.paradoMedio).toBeCloseTo(1); // 02/12 8h → 03/12 8h = 10 h
    expect(ind.setores.find((s) => s.setor === 'suprimentos')!.emAndamento).toBe(1);
  });
});
