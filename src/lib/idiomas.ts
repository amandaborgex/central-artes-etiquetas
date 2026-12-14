// Requisitos de etiqueta por país: em que idioma(s) a etiqueta/rótulo tem que sair.
// Ponto de partida: planilha "PORTAFOLIO COMPLETO EXPORTAÇÃO" (linha "RÓTULO OU ETIQUETA - IDIOMA"),
// trazida pela PO em 2026-12-14. Muda com o tempo: o cadastro fica na tela "Idiomas por país".
import { PAISES, type Setor } from './tipos';

export type RequisitoPais = {
  pais: string;
  idiomas: string[];
  obs: string;
  em: number;
  por: string;
  nome: string;
};

/** Registro de cada mudança no cadastro (só inclusão). */
export type MudancaIdioma = {
  em: number;
  por: string;
  nome: string;
  pais: string;
  antes: { idiomas: string[]; obs: string } | null;
  depois: { idiomas: string[]; obs: string } | null;
};

export type CadastroIdiomas = { linhas: RequisitoPais[]; mudancas: MudancaIdioma[] };

/** O que a solicitação guarda no momento em que é aberta (o cadastro pode mudar depois). */
export type IdiomaPedido = { pais: string; idiomas: string[]; obs: string };

/** Quem mantém o cadastro: só o PMO (decisão da PO, 2026-12-14). Todos consultam. */
export const SETORES_IDIOMAS: Setor[] = ['pmo'];
export const podeEditarIdiomas = (setor: Setor | null | undefined) => !!setor && SETORES_IDIOMAS.includes(setor);

export const IDIOMAS_SUGERIDOS = ['Português', 'Espanhol', 'Inglês', 'Francês', 'Holandês', 'Alemão', 'Italiano', 'Lituano', 'Polonês', 'Esloveno', 'Árabe'];

const AMERICA_LATINA = ['Argentina', 'Bolívia', 'Chile', 'Colômbia', 'Equador', 'México', 'Paraguai', 'Peru', 'Uruguai'];

/** Carga inicial, a partir da planilha. */
export function idiomasIniciais(): CadastroIdiomas {
  const base = { em: 0, por: 'planilha', nome: 'Planilha de exportação' };
  const linhas: RequisitoPais[] = [
    ...AMERICA_LATINA.map((pais) => ({ ...base, pais, idiomas: ['Espanhol'], obs: 'Na planilha: "América Latina".' })),
    { ...base, pais: 'Espanha', idiomas: ['Espanhol'], obs: '' },
    { ...base, pais: 'França', idiomas: ['Francês'], obs: '' },
    { ...base, pais: 'Lituânia', idiomas: ['Lituano'], obs: '' },
    { ...base, pais: 'Polônia', idiomas: ['Inglês'], obs: '' },
    { ...base, pais: 'Eslovênia', idiomas: ['Inglês'], obs: '' },
    // Versão Europa: produtos com código EU saem numa etiqueta só, em três idiomas (decisão da PO, 2026-12-14).
    { ...base, pais: 'Europa (versão EU)', idiomas: ['Francês', 'Inglês', 'Holandês'], obs: 'Produtos com código EU: uma etiqueta para a Europa.' },
    { ...base, pais: 'Estados Unidos', idiomas: [], obs: 'Ainda não definido.' },
  ];
  return { linhas: ordenar(linhas), mudancas: [] };
}

export function ordenar(l: RequisitoPais[]): RequisitoPais[] {
  return [...l].sort((a, b) => a.pais.localeCompare(b.pais));
}

/** Os requisitos dos países escolhidos, na ordem dos países. Países sem cadastro vêm sem idioma. */
export function idiomasDosPaises(cad: CadastroIdiomas, paises: string[]): IdiomaPedido[] {
  return paises.map((pais) => {
    const r = cad.linhas.find((x) => x.pais === pais);
    return { pais, idiomas: r?.idiomas ?? [], obs: r?.obs ?? '' };
  });
}

/** Idiomas sem repetir, para resumir ("Espanhol, Francês"). */
export function resumoIdiomas(l: IdiomaPedido[]): string[] {
  return [...new Set(l.flatMap((x) => x.idiomas))];
}

/** Países que aparecem para escolher: a lista fixa mais os cadastrados (antes de "Outro"). */
export function paisesDisponiveis(cad: CadastroIdiomas | undefined): string[] {
  const extras = (cad?.linhas ?? []).map((x) => x.pais).filter((p) => !PAISES.includes(p));
  const semOutro = PAISES.filter((p) => p !== 'Outro');
  return [...[...semOutro, ...extras].sort((a, b) => (a === 'Brasil' ? -1 : b === 'Brasil' ? 1 : a.localeCompare(b))), 'Outro'];
}
