/**
 * Hostinger pela API oficial (developers.hostinger.com), com o token criado em
 * hpanel.hostinger.com/profile/api.
 *
 * O envio não usa o "deploy" da Hostinger, que apaga o site inteiro: cada
 * arquivo sobe sozinho (protocolo TUS, igual ao servidor MCP oficial deles)
 * para dentro de uma pasta do public_html. As outras páginas do domínio ficam
 * como estão; só o arquivo de mesmo nome naquela pasta é substituído.
 */

const API = 'https://developers.hostinger.com';

export interface HostingerSite { domain: string; username: string; enabled: boolean; type: string | null; parent: string | null }

async function call(token: string, method: string, path: string, body?: any) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data?.message === 'string' ? data.message : '';
    if (res.status === 401) throw new Error('A Hostinger recusou o token. Crie um novo em hPanel → Perfil → API e cole de novo.');
    if (res.status === 429) throw new Error('Muitos pedidos à Hostinger no mesmo minuto. Espere um pouco e tente de novo.');
    if (res.status === 409) throw new Error('A Hostinger ainda está preparando este site. Tente de novo em alguns minutos.');
    throw new Error(`Hostinger respondeu ${res.status}${msg ? `: ${msg.slice(0, 200)}` : ''}`);
  }
  return data;
}

/** Sites da hospedagem (domínios, subdomínios e domínios extras) com o usuário de cada um. */
export async function listSites(token: string): Promise<HostingerSite[]> {
  const out: HostingerSite[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await call(token, 'GET', `/api/hosting/v1/websites?page=${page}&per_page=100`);
    const list: any[] = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
    for (const w of list) {
      if (!w?.domain || !w?.username) continue;
      out.push({ domain: String(w.domain), username: String(w.username), enabled: w.is_enabled !== false, type: w.vhost_type || null, parent: w.parent_domain || null });
    }
    const last = data?.meta?.last_page ?? data?.meta?.pagination?.total_pages;
    if (!list.length || !last || page >= Number(last)) break;
  }
  return out.sort((a, b) => a.domain.localeCompare(b.domain));
}

interface UploadCreds { url: string; auth: string; rest: string }

async function uploadCreds(token: string, username: string, domain: string): Promise<UploadCreds> {
  let last: any;
  for (const wait of [0, 1500, 4000]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    try {
      const data = await call(token, 'POST', '/api/hosting/v1/files/upload-urls', { username, domain });
      if (!data?.url || !data?.auth_key || !data?.rest_auth_key) throw new Error('A Hostinger não devolveu o acesso de envio de arquivos.');
      return { url: String(data.url).replace(/\/$/, ''), auth: data.auth_key, rest: data.rest_auth_key };
    } catch (e) { last = e; }
  }
  throw last;
}

/** Caminho seguro dentro do public_html: letras, números, - _ . e barras. */
export function safePath(path: string): string {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  if (!parts.length || parts.some(p => p === '..' || p === '.' || !/^[\w.\-]+$/.test(p))) throw new Error(`Caminho inválido: ${path}`);
  return parts.join('/');
}

async function putFile(c: UploadCreds, path: string, bytes: Uint8Array) {
  const target = `${c.url}/${safePath(path).split('/').map(encodeURIComponent).join('/')}?override=true`;
  const base = { 'X-Auth': c.auth, 'X-Auth-Rest': c.rest, 'Tus-Resumable': '1.0.0' };
  const create = await fetch(target, {
    method: 'POST',
    headers: { ...base, 'Upload-Length': String(bytes.byteLength), 'Upload-Offset': '0' },
    signal: AbortSignal.timeout(60_000),
  });
  if (create.status !== 201) throw new Error(`Hostinger recusou criar ${path} (${create.status}) ${(await create.text().catch(() => '')).slice(0, 150)}`);
  const send = await fetch(target, {
    method: 'PATCH',
    headers: { ...base, 'Upload-Offset': '0', 'Content-Type': 'application/offset+octet-stream' },
    body: bytes as any,
    signal: AbortSignal.timeout(120_000),
  });
  if (send.status !== 204 && send.status !== 200) throw new Error(`Hostinger recusou o conteúdo de ${path} (${send.status}) ${(await send.text().catch(() => '')).slice(0, 150)}`);
}

/** Sobe vários arquivos para o site, um a um (caminhos relativos ao public_html). */
export async function uploadFiles(token: string, site: { username: string; domain: string }, files: { path: string; bytes: Uint8Array }[]) {
  const creds = await uploadCreds(token, site.username, site.domain);
  for (const f of files) await putFile(creds, f.path, f.bytes);
}
