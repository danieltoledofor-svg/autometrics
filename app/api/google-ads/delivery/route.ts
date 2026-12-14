import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/googleAds/server';
import { loadDelivery } from '@/lib/googleAds/delivery';

/**
 * GET → entrega das campanhas que subiram nos últimos 30 dias e as contas com
 * entrega rápida (lib/googleAds/delivery.ts). Só leitura.
 */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: 'Faça login novamente.' }, { status: 401 });
  try {
    return NextResponse.json(await loadDelivery(user.id));
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Não foi possível ler a entrega das campanhas.' }, { status: 500 });
  }
}
