import type { Peca, Produto, Versao } from './tipos';

/**
 * Foto do produto na galeria (decisão da PO, 2026-12-10): sempre a arte na versão final mais
 * recente que existir. Sem peça "Arte", vale a peça final mais recente de qualquer tipo.
 * Com filtro de peça, a versão mais recente daquela peça. Substituídas só entram se não houver outra.
 */
export function capaDoProduto(p: Produto, tipo?: Peca): Versao | undefined {
  const doTipo = (t?: Peca) => p.versoes.filter((v) => !t || v.tipo === t);
  const base = tipo ? doTipo(tipo) : doTipo('arte').length ? doTipo('arte') : doTipo();
  const atuais = base.filter((v) => v.status !== 'substituida');
  const lista = atuais.length ? atuais : base;
  return [...lista].sort((a, b) => b.em - a.em || b.n - a.n)[0];
}
