// Envio de e-mail pelo sistema. O servidor escolhe o carteiro: SMTP de verdade quando
// configurado (Outlook/Office 365, Gmail ou outro), ou o de teste, que só registra.

export type Email = { para: string[]; assunto: string; texto: string };

export type ResultadoEnvio = {
  /** "smtp": saiu pelo servidor de e-mail. "teste": registrado, não saiu (SMTP não configurado). */
  modo: 'smtp' | 'teste';
  ok: boolean;
  erro?: string;
};

export interface Correio {
  enviar(e: Email): Promise<ResultadoEnvio>;
}

/** Registro de todo e-mail que o sistema tentou enviar (só inclusão). */
export type RegistroEmail = {
  id: string;
  em: number;
  por: string;
  nome: string;
  pedidoId: string | null;
  pedido: string | null;
  para: string[];
  assunto: string;
  texto: string;
  modo: ResultadoEnvio['modo'];
  ok: boolean;
  erro: string | null;
};

export class CorreioTeste implements Correio {
  enviados: Email[] = [];
  async enviar(e: Email): Promise<ResultadoEnvio> {
    this.enviados.push(e);
    return { modo: 'teste', ok: true };
  }
}
