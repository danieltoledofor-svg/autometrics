/**
 * Privacy Policy, Terms of Service e Disclaimer em pop-up.
 *
 * Os três links do rodapé abrem o texto na própria página, sem sair dela. Entra
 * na saída (prévia, publicar, copiar, baixar), como as imagens: vale para as
 * páginas que já existem e o HTML guardado continua curto.
 *
 * Os textos descrevem o que as páginas fazem de verdade (am.js, player da
 * VTurb, anúncios). Mudou o rastreamento? Confira a política aqui também.
 */
type Key = 'privacy' | 'terms' | 'disclaimer';
type Doc = { title: string; parts: [string, string][] };
type Pack = { close: string; updated: string } & Record<Key, Doc>;

const KEYS: Key[] = ['privacy', 'terms', 'disclaimer'];

const PACKS: Record<string, Pack> = {
  en: {
    close: 'Close', updated: 'Last updated: December 27, 2026',
    privacy: { title: 'Privacy Policy', parts: [
      ['', 'This Privacy Policy explains what information {site} ("we", "us") collects when you visit this page, how it is used and the choices you have.'],
      ['Information we collect', 'When you visit, we automatically collect technical information: IP address and the approximate location it indicates, browser and device type, the page you came from, the pages you view, the time you spend, the links you click and how you interact with the video. If you arrived from an ad, we also receive the click identifier and campaign details included in the link. We do not ask for your name, email address or payment details on this page.'],
      ['Cookies and similar technologies', 'We and our service providers use cookies, local storage and similar technologies to make the page and the video work, to recognize a returning visit and to measure results. You can block or delete them in your browser settings. Some parts of the page may stop working as expected.'],
      ['How we use information', 'We use this information to operate and improve the page, to understand which ads and content bring visitors, to measure purchases that result from a visit, to prevent fraud and invalid traffic, and to comply with the law.'],
      ['Who receives information', 'We share information with companies that help us run the page, such as hosting, video, analytics and advertising measurement providers, and with advertising platforms such as Google, which may receive the ad click identifier and the result of the visit. We may also disclose information when the law requires it.'],
      ['Links to other websites', 'This page can lead to websites run by other companies, including the store where a purchase is completed. The information you give them is handled under their own privacy policies.'],
      ['How long we keep it', 'We keep information for as long as it is needed for the purposes above or as required by law.'],
      ['Your choices and rights', 'Depending on where you live, you may have the right to access, correct or delete your personal information, or to object to certain uses, including targeted advertising. You can manage how Google personalizes ads at adssettings.google.com.'],
      ['Children', 'This page is intended for adults. We do not knowingly collect personal information from children under 13.'],
      ['Changes', 'We may update this policy. The current version is always available on this page.'],
    ] },
    terms: { title: 'Terms of Service', parts: [
      ['', 'By using this page, operated by {site}, you agree to these terms. If you do not agree, please do not use it.'],
      ['Use of the page', 'You must be at least 18 years old. You may use this page for personal, lawful and non-commercial purposes only. You may not interfere with how it works, copy it in bulk or use it to mislead others.'],
      ['Information only', 'The content is provided for general information. It is not medical, legal or financial advice and does not create a professional relationship. Please also read the Disclaimer.'],
      ['Products and purchases', 'Products mentioned here may be sold by other companies. Price, payment, shipping, guarantee and refunds follow the terms of the seller shown at checkout. Review them before you buy.'],
      ['Content and trademarks', 'The text, images and layout of this page belong to {site} or its licensors and may not be reproduced without permission. Trademarks belong to their respective owners.'],
      ['Third-party links', 'We do not control the websites this page links to and are not responsible for their content or practices.'],
      ['No warranties', 'This page is provided "as is" and "as available". To the extent permitted by law, we make no warranties about its accuracy, completeness or availability.'],
      ['Limitation of liability', 'To the extent permitted by law, {site} is not liable for indirect, incidental or consequential damages arising from the use of this page. Nothing in these terms limits rights that the law does not allow to be limited.'],
      ['Changes', 'We may change this page or these terms at any time. The version shown here is the one in effect.'],
    ] },
    disclaimer: { title: 'Disclaimer', parts: [
      ['Advertisement', 'This page is an advertisement. It is not a news article, an independent review or a consumer protection update. {site} may receive compensation when you click a link or buy a product presented here.'],
      ['Not medical advice', 'The content is for informational purposes only and does not replace the advice, diagnosis or treatment of a physician or other qualified professional. Talk to your doctor before you start a diet, exercise program or supplement, especially if you are pregnant or nursing, have a medical condition or take medication. Never stop or delay treatment because of something you read or watched here. In an emergency, call 911 or your local emergency number.'],
      ['FDA statement', 'These statements have not been evaluated by the Food and Drug Administration. Any product mentioned is not intended to diagnose, treat, cure or prevent any disease.'],
      ['Results', 'Results vary from person to person and depend on many factors. No result is promised or guaranteed. Stories, comments and examples shown on this page should not be taken as typical results.'],
      ['Images', 'Images may be illustrative and may have been created or edited digitally. The people shown may not be the people described in the text.'],
      ['No affiliation', 'This page is not part of, endorsed by or sponsored by Google, YouTube, Meta or any other advertising platform, or by any media outlet, university or government agency.'],
    ] },
  },
  pt: {
    close: 'Fechar', updated: 'Atualizado em 27 de dezembro de 2026',
    privacy: { title: 'Política de Privacidade', parts: [
      ['', 'Esta Política de Privacidade explica quais informações {site} ("nós") coleta quando você visita esta página, como elas são usadas e quais são as suas escolhas.'],
      ['Informações que coletamos', 'Na visita, coletamos automaticamente informações técnicas: endereço IP e a localização aproximada que ele indica, navegador e tipo de aparelho, a página de onde você veio, as páginas que você vê, o tempo de permanência, os links em que clica e como interage com o vídeo. Se você veio de um anúncio, recebemos também o identificador do clique e os dados da campanha que vêm no link. Não pedimos nome, e-mail nem dados de pagamento nesta página.'],
      ['Cookies e tecnologias parecidas', 'Nós e nossos prestadores de serviço usamos cookies, armazenamento local e tecnologias parecidas para a página e o vídeo funcionarem, para reconhecer uma nova visita e para medir resultados. Você pode bloquear ou apagar esses dados no navegador. Partes da página podem deixar de funcionar como esperado.'],
      ['Como usamos as informações', 'Usamos as informações para manter e melhorar a página, entender quais anúncios e conteúdos trazem visitantes, medir compras que resultam de uma visita, evitar fraude e tráfego inválido e cumprir a lei.'],
      ['Quem recebe as informações', 'Compartilhamos informações com empresas que nos ajudam a manter a página, como hospedagem, vídeo, análise e medição de anúncios, e com plataformas de anúncios como o Google, que podem receber o identificador do clique e o resultado da visita. Também podemos informar dados quando a lei exigir.'],
      ['Links para outros sites', 'Esta página pode levar a sites de outras empresas, inclusive a loja onde a compra é concluída. As informações que você der a elas seguem as políticas de privacidade delas.'],
      ['Por quanto tempo guardamos', 'Guardamos as informações pelo tempo necessário para os usos acima ou exigido por lei.'],
      ['Suas escolhas e direitos', 'Conforme a lei do lugar onde você mora, inclusive a LGPD, você pode ter direito de acessar, corrigir ou apagar seus dados pessoais, ou de se opor a certos usos, como a publicidade direcionada. A personalização de anúncios do Google pode ser ajustada em adssettings.google.com.'],
      ['Crianças', 'Esta página é destinada a adultos. Não coletamos de propósito dados pessoais de crianças.'],
      ['Mudanças', 'Podemos atualizar esta política. A versão atual está sempre disponível nesta página.'],
    ] },
    terms: { title: 'Termos de Uso', parts: [
      ['', 'Ao usar esta página, mantida por {site}, você concorda com estes termos. Se não concordar, não a utilize.'],
      ['Uso da página', 'É preciso ter pelo menos 18 anos. Use esta página só para fins pessoais, legais e não comerciais. Não é permitido atrapalhar o funcionamento dela, copiá-la em massa ou usá-la para enganar outras pessoas.'],
      ['Só informação', 'O conteúdo é informativo. Não é aconselhamento médico, jurídico ou financeiro e não cria relação profissional. Leia também o Aviso Legal.'],
      ['Produtos e compras', 'Os produtos citados podem ser vendidos por outras empresas. Preço, pagamento, entrega, garantia e reembolso seguem os termos do vendedor informado no checkout. Leia antes de comprar.'],
      ['Conteúdo e marcas', 'Os textos, as imagens e o layout desta página pertencem a {site} ou a seus licenciadores e não podem ser reproduzidos sem permissão. As marcas pertencem aos respectivos donos.'],
      ['Links de terceiros', 'Não controlamos os sites para os quais esta página leva e não respondemos pelo conteúdo nem pelas práticas deles.'],
      ['Sem garantias', 'Esta página é oferecida "como está" e "conforme disponível". Na medida permitida por lei, não damos garantia de que ela seja exata, completa ou esteja sempre disponível.'],
      ['Limite de responsabilidade', 'Na medida permitida por lei, {site} não responde por danos indiretos ou decorrentes do uso desta página. Nada nestes termos limita direitos que a lei não permite limitar.'],
      ['Mudanças', 'Podemos mudar esta página ou estes termos a qualquer momento. Vale a versão mostrada aqui.'],
    ] },
    disclaimer: { title: 'Aviso Legal', parts: [
      ['Publicidade', 'Esta página é um anúncio. Não é notícia, avaliação independente nem informe de defesa do consumidor. {site} pode receber comissão quando você clica em um link ou compra um produto apresentado aqui.'],
      ['Não é aconselhamento médico', 'O conteúdo é só informativo e não substitui a orientação, o diagnóstico ou o tratamento de um médico ou outro profissional habilitado. Fale com o seu médico antes de começar dieta, exercício ou suplemento, principalmente se estiver grávida ou amamentando, tiver alguma doença ou tomar remédio. Nunca pare nem adie um tratamento por causa do que leu ou viu aqui. Em uma emergência, ligue para o serviço de emergência da sua região.'],
      ['Suplementos', 'Os produtos citados não se destinam a diagnosticar, tratar, curar ou prevenir doenças. As afirmações desta página não foram avaliadas por autoridade sanitária.'],
      ['Resultados', 'Os resultados variam de pessoa para pessoa e dependem de muitos fatores. Nenhum resultado é prometido ou garantido. Relatos, comentários e exemplos desta página não devem ser entendidos como resultados típicos.'],
      ['Imagens', 'As imagens podem ser ilustrativas e podem ter sido criadas ou editadas digitalmente. As pessoas mostradas podem não ser as descritas no texto.'],
      ['Sem vínculo', 'Esta página não faz parte, não é apoiada nem patrocinada por Google, YouTube, Meta ou outra plataforma de anúncios, nem por veículo de imprensa, universidade ou órgão do governo.'],
    ] },
  },
  es: {
    close: 'Cerrar', updated: 'Última actualización: 27 de diciembre de 2026',
    privacy: { title: 'Política de Privacidad', parts: [
      ['', 'Esta Política de Privacidad explica qué información recopila {site} ("nosotros") cuando visitas esta página, cómo se usa y qué opciones tienes.'],
      ['Información que recopilamos', 'Durante la visita recopilamos automáticamente información técnica: dirección IP y la ubicación aproximada que indica, navegador y tipo de dispositivo, la página de la que vienes, las páginas que ves, el tiempo de permanencia, los enlaces en los que haces clic y cómo interactúas con el video. Si llegaste desde un anuncio, también recibimos el identificador del clic y los datos de la campaña incluidos en el enlace. No pedimos nombre, correo electrónico ni datos de pago en esta página.'],
      ['Cookies y tecnologías similares', 'Nosotros y nuestros proveedores usamos cookies, almacenamiento local y tecnologías similares para que la página y el video funcionen, para reconocer una nueva visita y para medir resultados. Puedes bloquearlos o borrarlos en tu navegador. Algunas partes de la página podrían no funcionar como se espera.'],
      ['Cómo usamos la información', 'Usamos la información para operar y mejorar la página, entender qué anuncios y contenidos traen visitantes, medir las compras que resultan de una visita, evitar fraude y tráfico no válido y cumplir la ley.'],
      ['Quién recibe la información', 'Compartimos información con empresas que nos ayudan a operar la página, como las de alojamiento, video, análisis y medición de anuncios, y con plataformas publicitarias como Google, que pueden recibir el identificador del clic y el resultado de la visita. También podemos divulgarla cuando la ley lo exija.'],
      ['Enlaces a otros sitios', 'Esta página puede llevar a sitios de otras empresas, incluida la tienda donde se completa la compra. La información que les des se rige por sus propias políticas de privacidad.'],
      ['Cuánto tiempo la conservamos', 'Conservamos la información el tiempo necesario para los usos anteriores o el que exija la ley.'],
      ['Tus opciones y derechos', 'Según el lugar donde vivas, puedes tener derecho a acceder a tus datos personales, corregirlos o borrarlos, o a oponerte a ciertos usos, como la publicidad personalizada. Puedes ajustar la personalización de anuncios de Google en adssettings.google.com.'],
      ['Menores', 'Esta página está dirigida a adultos. No recopilamos a sabiendas datos personales de menores de 13 años.'],
      ['Cambios', 'Podemos actualizar esta política. La versión vigente está siempre disponible en esta página.'],
    ] },
    terms: { title: 'Términos de Servicio', parts: [
      ['', 'Al usar esta página, operada por {site}, aceptas estos términos. Si no estás de acuerdo, no la uses.'],
      ['Uso de la página', 'Debes tener al menos 18 años. Puedes usar esta página solo con fines personales, legales y no comerciales. No puedes interferir en su funcionamiento, copiarla de forma masiva ni usarla para engañar a otras personas.'],
      ['Solo información', 'El contenido es informativo. No es asesoramiento médico, legal ni financiero y no crea una relación profesional. Lee también el Aviso Legal.'],
      ['Productos y compras', 'Los productos mencionados pueden ser vendidos por otras empresas. El precio, el pago, el envío, la garantía y los reembolsos siguen los términos del vendedor indicado al pagar. Revísalos antes de comprar.'],
      ['Contenido y marcas', 'Los textos, las imágenes y el diseño de esta página pertenecen a {site} o a sus licenciantes y no pueden reproducirse sin permiso. Las marcas pertenecen a sus respectivos dueños.'],
      ['Enlaces de terceros', 'No controlamos los sitios a los que lleva esta página y no respondemos por su contenido ni por sus prácticas.'],
      ['Sin garantías', 'Esta página se ofrece "tal cual" y "según disponibilidad". En la medida permitida por la ley, no garantizamos que sea exacta, completa o que esté siempre disponible.'],
      ['Límite de responsabilidad', 'En la medida permitida por la ley, {site} no responde por daños indirectos o derivados del uso de esta página. Nada en estos términos limita derechos que la ley no permite limitar.'],
      ['Cambios', 'Podemos cambiar esta página o estos términos en cualquier momento. Rige la versión que se muestra aquí.'],
    ] },
    disclaimer: { title: 'Aviso Legal', parts: [
      ['Publicidad', 'Esta página es un anuncio. No es una noticia, una reseña independiente ni un aviso de protección al consumidor. {site} puede recibir una compensación cuando haces clic en un enlace o compras un producto presentado aquí.'],
      ['No es consejo médico', 'El contenido es solo informativo y no sustituye el consejo, el diagnóstico ni el tratamiento de un médico u otro profesional calificado. Habla con tu médico antes de comenzar una dieta, un programa de ejercicio o un suplemento, sobre todo si estás embarazada o amamantando, tienes alguna enfermedad o tomas medicamentos. Nunca dejes ni retrases un tratamiento por algo que leíste o viste aquí. En una emergencia, llama al número de emergencias de tu zona.'],
      ['Declaración de la FDA', 'Estas declaraciones no han sido evaluadas por la Administración de Alimentos y Medicamentos de EE. UU. (FDA). Los productos mencionados no están destinados a diagnosticar, tratar, curar ni prevenir ninguna enfermedad.'],
      ['Resultados', 'Los resultados varían de una persona a otra y dependen de muchos factores. No se promete ni se garantiza ningún resultado. Los relatos, comentarios y ejemplos de esta página no deben tomarse como resultados típicos.'],
      ['Imágenes', 'Las imágenes pueden ser ilustrativas y pueden haber sido creadas o editadas digitalmente. Las personas que aparecen pueden no ser las descritas en el texto.'],
      ['Sin afiliación', 'Esta página no forma parte de Google, YouTube, Meta ni de otra plataforma publicitaria, ni de ningún medio, universidad u organismo público, y no cuenta con su respaldo ni patrocinio.'],
    ] },
  },
};

const MATCH: [Key, RegExp][] = [
  ['privacy', /privac|confidentialit|datenschutz/i],
  ['terms', /^(terms|termos|t[ée]rminos|termini|condi[tcz]|conditions|agb|nutzungsbedingungen)/i],
  ['disclaimer', /disclaimer|aviso legal|avertissement|mentions l[ée]gales|haftungsausschluss|note legali/i],
];
const CONTACT = /^(contact|contato|contacto|fale conosco|kontakt|contatti)/i;
const DEAD = /^(#.*|javascript:.*|)$/i;
const SEP = '(?:\\s|&nbsp;|&middot;|&bull;|[|·•–-])*';
const BLOCK = /\s*<!--am-legal-->[\s\S]*?<!--\/am-legal-->/g;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `dialog.am-legal{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:calc(100% - 32px);max-width:680px;height:fit-content;max-height:85vh;padding:0;border:0;border-radius:10px;background:#fff;color:#222;overflow:auto;text-align:left;font:400 16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.35)}
dialog.am-legal:not([open]){display:none}
dialog.am-legal::backdrop{background:rgba(0,0,0,.6)}
dialog.am-legal .am-legal-top{position:sticky;top:0;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px;background:#fff;border-bottom:1px solid #e5e5e5}
dialog.am-legal h2{margin:0;padding:0;border:0;color:#111;font-family:inherit;font-size:20px;font-weight:700;line-height:1.3;text-align:left;text-transform:none;letter-spacing:0}
dialog.am-legal h3{margin:18px 0 4px;padding:0;border:0;color:#111;font-family:inherit;font-size:16px;font-weight:700;line-height:1.4;text-align:left;text-transform:none;letter-spacing:0}
dialog.am-legal p{margin:0 0 10px;padding:0;color:#333;font-family:inherit;font-size:15px;line-height:1.6;text-align:left}
dialog.am-legal .am-legal-body{padding:16px 20px 24px}
dialog.am-legal button{flex:none;width:auto;min-height:40px;margin:0;padding:0 16px;border:1px solid #bbb;border-radius:6px;background:#fff;color:#111;font:600 14px/1 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;cursor:pointer}
dialog.am-legal button:focus-visible{outline:2px solid #1a56db;outline-offset:2px}`;

const JS = `(function(){var last='';function shut(d){if(d.close)d.close();else d.removeAttribute('open')}
document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;var a=t.closest('a[data-am-legal]');
if(a){var d=document.getElementById('am-legal-'+a.getAttribute('data-am-legal'));if(!d)return;e.preventDefault();e.stopPropagation();if(d.open)return;if(d.showModal)d.showModal();else d.setAttribute('open','');d.scrollTop=0;last=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';return}
var box=t.closest('dialog.am-legal');if(box&&(t===box||t.closest('[data-am-close]'))){e.preventDefault();e.stopPropagation();shut(box);document.documentElement.style.overflow=last}},true);
[].forEach.call(document.querySelectorAll('dialog.am-legal'),function(d){d.addEventListener('close',function(){document.documentElement.style.overflow=last})})})();`;

/**
 * Os links do rodapé passam a abrir o pop-up. Página criada aqui (tem o
 * formulário guardado) sai sempre com os três; no clone, só os links sem
 * destino mudam, porque os outros podem levar à política real do site.
 */
export function withLegal(source: string, inputs?: any): string {
  let html = source.replace(BLOCK, '');
  const made = !!inputs?.niche;
  const lang = String(inputs?.lang || /<html\b[^>]*\slang\s*=\s*["']?([a-z]{2})/i.exec(html)?.[1] || 'en').toLowerCase().slice(0, 2);
  const pack = PACKS[lang] || PACKS.en;
  const site = esc(String(inputs?.portal || inputs?.domain || '').trim() || { pt: 'este site', es: 'este sitio' }[lang] || 'this website');

  const found = new Set<Key>();
  const links = [...html.replace(/<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<!--[\s\S]*?-->/gi, s => ' '.repeat(s.length)).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)]
    .map(m => {
      const text = m[2].replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      const href = (/\shref\s*=\s*(["'])(.*?)\1/i.exec(m[1])?.[2] || '').trim();
      const short = text.length > 0 && text.length <= 40;
      return { at: m.index!, end: m.index! + m[0].length, attrs: m[1], inner: m[2], dead: DEAD.test(href), key: short ? MATCH.find(([, re]) => re.test(text))?.[0] : undefined, contact: short && CONTACT.test(text) };
    })
    .filter(l => (l.key && (made || l.dead)) || (made && l.contact && l.dead));
  links.forEach(l => { if (l.key) found.add(l.key); });

  const open = (key: Key, attrs = '') => `<a href="#"${attrs.replace(/\s(?:href|target|rel|onclick|role|aria-haspopup|data-am-legal)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '').trimEnd()} role="button" aria-haspopup="dialog" data-am-legal="${key}">`;
  // "Contact" sem destino não leva a lugar nenhum: vira o Disclaimer; se já houver um, sai.
  const spare = made && !found.has('disclaimer') ? links.filter(l => l.contact).pop() : undefined;
  if (spare) found.add('disclaimer');
  const missing = made ? KEYS.filter(k => !found.has(k)) : [];
  const extra = missing.map(k => `${open(k)}${pack[k].title}</a>`).join(' &nbsp;|&nbsp; ');
  const lastLegal = links.filter(l => l.key || l === spare).pop();

  for (const l of [...links].reverse()) {
    let end = l.end, text = '';
    if (l === spare) text = `${open('disclaimer', l.attrs)}${pack.disclaimer.title}</a>`;
    else if (l.key) text = `${open(l.key, l.attrs)}${l.inner}</a>`;
    else {
      // Leva junto o separador que vinha antes do link retirado.
      const before = new RegExp(`${SEP}$`).exec(html.slice(0, l.at))![0];
      html = html.slice(0, l.at - before.length) + html.slice(end);
      continue;
    }
    if (l === lastLegal && extra) {
      // Se a linha terminava em "|", esse separador é aproveitado.
      const after = new RegExp(`^${SEP}(?=</)`).exec(html.slice(end))?.[0] || '';
      if (/[|·•–-]|&middot;|&bull;/.test(after)) end += after.length;
      text += ` &nbsp;|&nbsp; ${extra}`;
    }
    html = html.slice(0, l.at) + text + html.slice(end);
  }
  if (!lastLegal && !extra) return html;
  if (!lastLegal) {
    const row = `<p style="text-align:center;font-size:13px;margin:16px 0">${extra}</p>\n`;
    const at = Math.max(html.toLowerCase().lastIndexOf('</footer'), -1);
    html = at >= 0 ? html.slice(0, at) + row + html.slice(at) : beforeBody(html, row);
  }

  const used = made ? KEYS : KEYS.filter(k => found.has(k));
  const dialogs = used.map(k => `<dialog class="am-legal" id="am-legal-${k}" aria-labelledby="am-legal-${k}-t"><div class="am-legal-top"><h2 id="am-legal-${k}-t">${pack[k].title}</h2><button type="button" data-am-close>${pack.close}</button></div><div class="am-legal-body">${pack[k].parts.map(([h, p]) => `${h ? `<h3>${h}</h3>` : ''}<p>${p.split('{site}').join(site)}</p>`).join('')}<p>${pack.updated}</p></div></dialog>`).join('\n');
  return beforeBody(html, `\n<!--am-legal-->\n<style>${CSS}</style>\n${dialogs}\n<script>${JS}</script>\n<!--/am-legal-->\n`);
}

const beforeBody = (html: string, add: string) => {
  const at = html.toLowerCase().lastIndexOf('</body');
  return at >= 0 ? html.slice(0, at) + add + html.slice(at) : html + add;
};
