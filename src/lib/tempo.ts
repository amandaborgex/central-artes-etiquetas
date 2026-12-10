// Calendário do procedimento SLA-GQ-001: expediente de segunda a sexta, das 7h às 17h,
// sem feriados nacionais (fixos + Sexta-feira Santa). Carnaval e Corpus Christi contam como dia útil.
//
// Todas as contas usam o relógio de Brasília. O Brasil não tem horário de verão desde 2019,
// então o fuso é fixo em UTC-3: "parede" = instante - 3h, lido com os getters UTC.

export const OFFSET_MS = 3 * 3600_000;
const DIA_MS = 86_400_000;
export const INICIO_EXPEDIENTE = 7;
export const FIM_EXPEDIENTE = 17;

export type Unidade = 'hu' | 'du' | 'dc'; // horas úteis, dias úteis, dias corridos
export type Prazo = { v: number; u: Unidade };

export const UNIDADES: Record<Unidade, { singular: string; plural: string }> = {
  hu: { singular: 'hora útil', plural: 'horas úteis' },
  du: { singular: 'dia útil', plural: 'dias úteis' },
  dc: { singular: 'dia corrido', plural: 'dias corridos' },
};

export function descreverPrazo(p: Prazo): string {
  const u = UNIDADES[p.u];
  return `${p.v} ${p.v === 1 ? u.singular : u.plural}`;
}

type Dia = { y: number; m: number; d: number }; // m: 0-11

function parede(ms: number): Date {
  return new Date(ms - OFFSET_MS);
}
export function diaDe(ms: number): Dia {
  const w = parede(ms);
  return { y: w.getUTCFullYear(), m: w.getUTCMonth(), d: w.getUTCDate() };
}
export function instante(dia: Dia, hora = 0, minuto = 0): number {
  return Date.UTC(dia.y, dia.m, dia.d, hora, minuto) + OFFSET_MS;
}
function somarDias(dia: Dia, n: number): Dia {
  const t = new Date(Date.UTC(dia.y, dia.m, dia.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
}
export function chaveDia(dia: Dia): string {
  return `${dia.y}-${String(dia.m + 1).padStart(2, '0')}-${String(dia.d).padStart(2, '0')}`;
}
function ordinalDia(dia: Dia): number {
  return Math.round(Date.UTC(dia.y, dia.m, dia.d) / DIA_MS);
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function pascoa(ano: number): Dia {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return { y: ano, m: mes - 1, d: dia };
}

const FIXOS: [number, number, string][] = [
  [1, 1, 'Confraternização Universal'],
  [4, 21, 'Tiradentes'],
  [5, 1, 'Dia do Trabalho'],
  [9, 7, 'Independência do Brasil'],
  [10, 12, 'Nossa Senhora Aparecida'],
  [11, 2, 'Finados'],
  [11, 15, 'Proclamação da República'],
  [11, 20, 'Dia Nacional de Zumbi e da Consciência Negra'],
  [12, 25, 'Natal'],
];

export type Feriado = { data: string; nome: string };

const cacheFeriados = new Map<number, Map<string, string>>();
function mapaFeriados(ano: number): Map<string, string> {
  let m = cacheFeriados.get(ano);
  if (!m) {
    m = new Map();
    for (const [mes, dia, nome] of FIXOS) m.set(chaveDia({ y: ano, m: mes - 1, d: dia }), nome);
    m.set(chaveDia(somarDias(pascoa(ano), -2)), 'Sexta-feira Santa');
    cacheFeriados.set(ano, m);
  }
  return m;
}

export function feriados(ano: number): Feriado[] {
  return [...mapaFeriados(ano).entries()]
    .map(([data, nome]) => ({ data, nome }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

export function ehDiaUtil(dia: Dia): boolean {
  const dow = new Date(Date.UTC(dia.y, dia.m, dia.d)).getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !mapaFeriados(dia.y).has(chaveDia(dia));
}

/** N dias úteis: vence às 17h do N-ésimo dia útil depois do dia da entrada. */
export function somarDiasUteis(inicio: number, n: number): number {
  let dia = diaDe(inicio);
  let conta = 0;
  while (conta < n) {
    dia = somarDias(dia, 1);
    if (ehDiaUtil(dia)) conta++;
  }
  return instante(dia, FIM_EXPEDIENTE);
}

/** N dias corridos: vence às 17h do N-ésimo dia corrido depois do dia da entrada. */
export function somarDiasCorridos(inicio: number, n: number): number {
  return instante(somarDias(diaDe(inicio), n), FIM_EXPEDIENTE);
}

/** N horas úteis, contadas só dentro do expediente (7h-17h em dia útil). */
export function somarHorasUteis(inicio: number, horas: number): number {
  let resta = Math.round(horas * 60) * 60_000;
  let cursor = inicio;
  for (let guarda = 0; guarda < 2000; guarda++) {
    const dia = diaDe(cursor);
    const abre = instante(dia, INICIO_EXPEDIENTE);
    const fecha = instante(dia, FIM_EXPEDIENTE);
    if (!ehDiaUtil(dia) || cursor >= fecha) {
      cursor = instante(proximoDiaUtil(dia), INICIO_EXPEDIENTE);
      continue;
    }
    if (cursor < abre) cursor = abre;
    const disponivel = fecha - cursor;
    if (resta <= disponivel) return cursor + resta;
    resta -= disponivel;
    cursor = instante(proximoDiaUtil(dia), INICIO_EXPEDIENTE);
  }
  return cursor;
}

function proximoDiaUtil(dia: Dia): Dia {
  let d = somarDias(dia, 1);
  while (!ehDiaUtil(d)) d = somarDias(d, 1);
  return d;
}

export function aplicarPrazo(inicio: number, p: Prazo): number {
  switch (p.u) {
    case 'hu':
      return somarHorasUteis(inicio, p.v);
    case 'du':
      return somarDiasUteis(inicio, p.v);
    case 'dc':
      return somarDiasCorridos(inicio, p.v);
  }
}

/** Dias úteis no intervalo (dia de a, dia de b]. Negativo se b vem antes de a. */
export function diasUteisEntre(a: number, b: number): number {
  const da = diaDe(a);
  const db = diaDe(b);
  const oa = ordinalDia(da);
  const ob = ordinalDia(db);
  if (ob === oa) return 0;
  const [ini, fim, sinal] = ob > oa ? [da, ob, 1] : [db, oa, -1];
  let n = 0;
  let d = ini;
  while (ordinalDia(d) < fim) {
    d = somarDias(d, 1);
    if (ehDiaUtil(d)) n++;
  }
  return n * sinal;
}

/** Horas de expediente (7h-17h em dias úteis) entre dois instantes. 10 h = 1 dia útil. */
export function horasUteisEntre(a: number, b: number): number {
  if (b <= a) return 0;
  let total = 0;
  let d = diaDe(a);
  const fim = ordinalDia(diaDe(b));
  while (ordinalDia(d) <= fim) {
    if (ehDiaUtil(d)) {
      const ini = Math.max(a, instante(d, INICIO_EXPEDIENTE));
      const fe = Math.min(b, instante(d, FIM_EXPEDIENTE));
      if (fe > ini) total += fe - ini;
    }
    d = somarDias(d, 1);
  }
  return total / 3600_000;
}

export function diasCorridosEntre(a: number, b: number): number {
  return ordinalDia(diaDe(b)) - ordinalDia(diaDe(a));
}

export function mesmoDia(a: number, b: number): boolean {
  return ordinalDia(diaDe(a)) === ordinalDia(diaDe(b));
}

function plural(n: number, s: string, p: string): string {
  return `${n} ${n === 1 ? s : p}`;
}

export type SituacaoPrazo = { texto: string; atrasado: boolean; hoje: boolean };

/** Mensagens do procedimento: "Faltam N dias úteis", "Vence hoje às 17h", "Atrasado N dias úteis". */
export function situacaoPrazo(prazoAte: number, agora: number): SituacaoPrazo {
  if (agora > prazoAte) {
    const n = diasUteisEntre(prazoAte, agora);
    if (n <= 0) return { texto: `Atrasado desde ${fmtHora(prazoAte)} de hoje`, atrasado: true, hoje: true };
    return { texto: `Atrasado ${plural(n, 'dia útil', 'dias úteis')}`, atrasado: true, hoje: false };
  }
  if (mesmoDia(prazoAte, agora)) return { texto: `Vence hoje às ${fmtHora(prazoAte)}`, atrasado: false, hoje: true };
  const n = diasUteisEntre(agora, prazoAte);
  if (n <= 0) return { texto: `Vence em ${fmtData(prazoAte)}`, atrasado: false, hoje: false };
  return { texto: `${n === 1 ? 'Falta' : 'Faltam'} ${plural(n, 'dia útil', 'dias úteis')}`, atrasado: false, hoje: false };
}

// Formatos pt-BR (dd/mm/aa), sempre no horário de Brasília.
const dd = (n: number) => String(n).padStart(2, '0');
export function fmtData(ms: number): string {
  const w = parede(ms);
  return `${dd(w.getUTCDate())}/${dd(w.getUTCMonth() + 1)}/${String(w.getUTCFullYear()).slice(2)}`;
}
export function fmtHora(ms: number): string {
  const w = parede(ms);
  const h = w.getUTCHours();
  const m = w.getUTCMinutes();
  return m === 0 ? `${h}h` : `${h}h${dd(m)}`;
}
export function fmtDataHora(ms: number): string {
  const w = parede(ms);
  return `${fmtData(ms)} ${dd(w.getUTCHours())}:${dd(w.getUTCMinutes())}`;
}
/** "AAAA-MM-DD" (campo de data) para o instante das 17h daquele dia. */
export function dataCampoParaMs(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return instante({ y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) }, FIM_EXPEDIENTE);
}
export function fmtDataCampo(s: string | null | undefined): string {
  if (!s) return '';
  const ms = dataCampoParaMs(s);
  return ms === null ? s : fmtData(ms);
}

/** Último instante (23:59:59,999 em Brasília) da data AAAA-MM-DD, para validades. */
export function fimDoDiaCampo(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return instante({ y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) }, 24) - 1;
}
