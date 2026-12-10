import 'server-only';
import nodemailer from 'nodemailer';
import { CorreioTeste, type Correio, type Email, type ResultadoEnvio } from '@/lib/correio';

// Configuração por variáveis de ambiente (arquivo .env.local, nunca no repositório):
//   SMTP_HOST   ex.: smtp.office365.com (Outlook/Office 365) ou smtp.gmail.com
//   SMTP_PORT   587 (STARTTLS, padrão) ou 465 (SSL)
//   SMTP_USER   a conta que envia
//   SMTP_PASS   a senha dessa conta (no Gmail, uma "senha de app")
//   SMTP_FROM   remetente exibido, ex.: "Central de artes <artes@ybera.com>"
// Sem SMTP_HOST, o sistema fica no modo de teste: registra o e-mail e não envia.

class CorreioSmtp implements Correio {
  private transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === '465',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    disableFileAccess: true,
    disableUrlAccess: true,
  });

  async enviar(e: Email): Promise<ResultadoEnvio> {
    try {
      await this.transporte.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: e.para,
        subject: e.assunto,
        text: e.texto,
      });
      return { modo: 'smtp', ok: true };
    } catch (err) {
      // Só a mensagem do erro: nunca a configuração (que tem a senha).
      console.error('Falha ao enviar e-mail:', (err as Error).message);
      return { modo: 'smtp', ok: false, erro: 'O servidor de e-mail recusou o envio. Use os botões abaixo para enviar pelo seu e-mail.' };
    }
  }
}

let correio: Correio | null = null;
export function getCorreio(): Correio {
  correio ??= process.env.SMTP_HOST ? new CorreioSmtp() : new CorreioTeste();
  return correio;
}
