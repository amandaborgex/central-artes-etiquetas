import { cookies } from 'next/headers';
import { json } from '@/server/http';
import { COOKIE } from '@/server/sessao';

export async function POST() {
  (await cookies()).delete(COOKIE);
  return json({ ok: true });
}
