import { describe, expect, it } from 'vitest';
import { leadTime } from '@/lib/prazos';
import { prazosIniciais } from '@/lib/prazos';
import {
  diasUteisEntre,
  ehDiaUtil,
  feriados,
  fmtData,
  fmtDataHora,
  pascoa,
  situacaoPrazo,
  somarDiasCorridos,
  somarDiasUteis,
  somarHorasUteis,
} from '@/lib/tempo';

// Instante em Brasília (UTC-3).
const br = (s: string) => Date.parse(`${s}-03:00`);

describe('calendário', () => {
  it('calcula a Páscoa e a Sexta-feira Santa', () => {
    expect(pascoa(2026)).toEqual({ y: 2026, m: 3, d: 5 });
    expect(pascoa(2027)).toEqual({ y: 2027, m: 2, d: 28 });
    expect(feriados(2026).map((f) => f.data)).toContain('2026-04-03');
    expect(feriados(2026)).toHaveLength(10);
  });
  it('carnaval e Corpus Christi contam como dia útil', () => {
    expect(ehDiaUtil({ y: 2026, m: 1, d: 17 })).toBe(true); // terça de carnaval
    expect(ehDiaUtil({ y: 2026, m: 5, d: 4 })).toBe(true); // Corpus Christi
    expect(ehDiaUtil({ y: 2026, m: 10, d: 20 })).toBe(false); // Consciência Negra
  });
  it('N dias úteis vencem às 17h do N-ésimo dia útil depois da entrada', () => {
    // sexta 18/12/2026 → 2 dias úteis: seg 21 e ter 22
    expect(fmtDataHora(somarDiasUteis(br('2026-12-18T10:00:00'), 2))).toBe('22/12/26 17:00');
    // quinta 24/12 → 1 dia útil: 25 é Natal, sábado e domingo, então segunda 28
    expect(fmtDataHora(somarDiasUteis(br('2026-12-24T09:00:00'), 1))).toBe('28/12/26 17:00');
  });
  it('dias corridos', () => {
    expect(fmtDataHora(somarDiasCorridos(br('2026-12-18T10:00:00'), 15))).toBe('02/01/27 17:00');
  });
  it('horas úteis só contam no expediente', () => {
    expect(fmtDataHora(somarHorasUteis(br('2026-12-08T15:00:00'), 3))).toBe('09/12/26 08:00');
    expect(fmtDataHora(somarHorasUteis(br('2026-12-11T18:30:00'), 8))).toBe('14/12/26 15:00'); // sexta à noite → segunda
    expect(fmtDataHora(somarHorasUteis(br('2026-12-08T06:00:00'), 24))).toBe('10/12/26 11:00');
  });
  it('dias úteis entre duas datas', () => {
    expect(diasUteisEntre(br('2026-12-18T10:00:00'), br('2026-12-22T10:00:00'))).toBe(2);
    expect(diasUteisEntre(br('2026-12-22T10:00:00'), br('2026-12-18T10:00:00'))).toBe(-2);
  });
  it('mensagens de prazo', () => {
    const prazo = br('2026-12-10T17:00:00');
    expect(situacaoPrazo(prazo, br('2026-12-08T09:00:00')).texto).toBe('Faltam 2 dias úteis');
    expect(situacaoPrazo(prazo, br('2026-12-09T09:00:00')).texto).toBe('Falta 1 dia útil');
    expect(situacaoPrazo(prazo, br('2026-12-10T09:00:00')).texto).toBe('Vence hoje às 17h');
    expect(situacaoPrazo(prazo, br('2026-12-14T09:00:00'))).toMatchObject({ texto: 'Atrasado 2 dias úteis', atrasado: true });
  });
  it('datas no formato dd/mm/aa', () => {
    expect(fmtData(br('2027-01-05T12:00:00'))).toBe('05/01/27');
  });
  it('lead time total, sem ajustes', () => {
    const lt = leadTime(prazosIniciais(), br('2026-12-08T09:00:00'));
    const alta = lt.find((l) => l.prio === 'alta')!;
    // alta: 2+1+2+1+2 dias úteis, 20 dias corridos de Suprimentos, 2 dias úteis de laboratório
    expect(alta.semEtiqueta.fim).toBeLessThan(alta.comEtiqueta.fim);
    expect(alta.comEtiqueta.uteis).toBeGreaterThan(alta.semEtiqueta.uteis);
    expect(lt.map((l) => l.prio)).toEqual(['alta', 'media', 'baixa']);
  });
});
