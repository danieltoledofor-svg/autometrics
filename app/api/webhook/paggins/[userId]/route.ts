import { supabaseAdmin } from '@/lib/googleAds/server';

/**
 * Webhook da Paggins (Extensões → Webhooks no painel dela).
 *
 * Primeira etapa: só guarda cada envio como chegou, em webhook_inbox (migration_paggins.sql),
 * para conhecer o formato antes de transformar em venda, checkout e reembolso.
 * Responde 200 sempre: um erro faria a Paggins repetir o envio ou desativar o webhook.
 */
const MAX_BODY = 200_000;
const SKIP_HEADERS = /^(cookie|authorization|x-forwarded-|x-real-ip|cf-|true-client-ip|forwarded)/i;

/** O nome do evento, onde ele costuma vir num webhook. */
function eventOf(body: any, headers: Record<string, string>): string | null {
    const fromHeader = Object.entries(headers).find(([k]) => /event|topic|type/i.test(k) && !/content-type/i.test(k))?.[1];
    const v = body && typeof body === 'object' ? (body.event ?? body.type ?? body.event_type ?? body.topic ?? body.name) : null;
    const out = typeof v === 'string' ? v : fromHeader;
    return out ? String(out).slice(0, 120) : null;
}

async function capture(request: Request, userId: string): Promise<Response> {
    const ok = () => new Response('OK', { status: 200 });
    try {
        if (!/^[0-9a-f-]{36}$/i.test(userId)) return ok();
        const text = (await request.text()).slice(0, MAX_BODY);
        let body: any = null;
        try { body = text ? JSON.parse(text) : null; } catch { /* não é JSON: fica em raw */ }
        if (!body && text && /=/.test(text) && !/[{}]/.test(text)) body = Object.fromEntries(new URLSearchParams(text));
        const headers: Record<string, string> = {};
        request.headers.forEach((v, k) => { if (!SKIP_HEADERS.test(k)) headers[k] = v.slice(0, 500); });
        const query = new URL(request.url).search.slice(1, 2000) || null;

        const row = { user_id: userId, source: 'paggins', event: eventOf(body, headers), body, raw: body ? null : text || null, headers, query };
        const { error } = await supabaseAdmin().from('webhook_inbox').insert(row);
        if (error) console.warn(`[Paggins] Não guardou o envio (${error.message}):`, JSON.stringify(row).slice(0, 4000));
        else console.log(`[Paggins] Envio guardado. user_id=${userId} evento=${row.event || '-'}`);
    } catch (e: any) {
        console.warn('[Paggins] Erro ao ler o envio:', e?.message);
    }
    return ok();
}

type Ctx = { params: Promise<{ userId: string }> };

export async function POST(request: Request, { params }: Ctx) {
    return capture(request, (await params).userId);
}

/** Algumas plataformas testam o endereço com GET antes de salvar. */
export async function GET(request: Request, { params }: Ctx) {
    return capture(request, (await params).userId);
}
