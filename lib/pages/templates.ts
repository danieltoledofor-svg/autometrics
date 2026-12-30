import { SEED_TEXT } from './seeds.generated';

/**
 * Modelos padrão da aba Páginas: as skills e os prompts do dono, embutidos no
 * código (lib/pages/seeds/*.md → seeds.generated.ts). Os modelos que ele envia
 * pela tela ficam em page_templates e entram na mesma lista.
 */

export type PageKind = 'bridge' | 'vsl' | 'advertorial';
export const KIND_LABEL: Record<string, string> = {
  bridge: 'Bridge page', vsl: 'Página da VSL', advertorial: 'Advertorial', ecom: 'E-com', clone: 'Clone', skill: 'Skill de copy',
};

export interface Template {
  key: string;
  kind: PageKind | 'skill' | 'ecom';
  name: string;
  description: string;
  builtIn: boolean;
  instructions: string;
  html?: string | null;
}

const seed = (name: string) => SEED_TEXT[name] || '';

/** Modelos tirados das páginas de referência do dono: só a estrutura, mais as regras comuns. */
const bridgeRef = (name: string) => [seed(name), seed('regras-paginas-referencia'), seed('regras-bridge-referencia')].join('\n\n---\n\n');
/** Scripts de reveal, retenção e UTM: os mesmos da vsl-page-creator, para não ter duas cópias. */
const vslScripts = seed('vsl-page-creator').match(/#### 4\.3 [\s\S]*?(?=#### 4\.5 )/)?.[0] || '';
const vslRef = (name: string) => [seed(name), seed('regras-paginas-referencia'), seed('regras-vsl-referencia'), `# SCRIPTS\n\n${vslScripts}`].join('\n\n---\n\n');

/** Só o sistema de retenção e as UTMs, para a VSL que não tem oferta na página. */
const vslRetention = vslScripts.slice(Math.max(0, vslScripts.indexOf('#### 4.4 ')));

export const BUILT_IN: Template[] = [
  { key: 'skill-master-copywriter', kind: 'skill', name: 'Master Copywriter (cluster semântico + ganchos)', description: 'Entra em toda página criada: cluster dor + solução, ganchos, Hook → Story → Offer e compliance.', builtIn: true, instructions: seed('skill-master-copywriter') },
  { key: 'skill-auditoria-copy', kind: 'skill', name: 'Auditoria de copy (escorregador invisível)', description: 'Usada no botão "Auditar copy" de uma página pronta.', builtIn: true, instructions: seed('skill-auditoria-copy') },

  { key: 'guia-copy-pagina', kind: 'skill', name: 'Guia de copy dos livros: escrita da página', description: 'Entra em toda página criada: crença única, ordem das perguntas do leitor, abertura, história, prova e passagem para o vídeo.', builtIn: true, instructions: seed('guia-copy-pagina') },
  { key: 'guia-copy-headlines', kind: 'skill', name: 'Guia de copy dos livros: headlines', description: 'Usado ao criar as opções de headline e subheadline.', builtIn: true, instructions: seed('guia-copy-headlines') },
  { key: 'guia-copy-leitura', kind: 'skill', name: 'Guia de copy dos livros: leitura da VSL', description: 'Usado quando a IA lê a transcrição e preenche o cluster.', builtIn: true, instructions: seed('guia-copy-leitura') },
  { key: 'guia-copy-auditoria', kind: 'skill', name: 'Guia de copy dos livros: auditoria', description: 'Usado no botão "Auditar copy": congruência, força da copy e risco.', builtIn: true, instructions: seed('guia-copy-auditoria') },
  { key: 'guia-copy-anuncios', kind: 'skill', name: 'Guia de copy dos livros: anúncios', description: 'Usado no criador de campanhas, ao escrever títulos, descrições, sitelinks e frases de destaque.', builtIn: true, instructions: seed('guia-copy-anuncios') },

  { key: 'bridge-noticia-lateral', kind: 'bridge', name: 'Notícia com coluna lateral', description: 'Matéria de portal: manchete, abertura curta, conversa com o especialista, capa do vídeo e grade "Veja também".', builtIn: true, instructions: bridgeRef('bridge-noticia-lateral') },
  { key: 'bridge-entrevista-fotos', kind: 'bridge', name: 'Entrevista foto a foto', description: 'Foto e fala se alternam do começo ao fim, com um botão só, no final.', builtIn: true, instructions: bridgeRef('bridge-entrevista-fotos') },
  { key: 'bridge-investigacao', kind: 'bridge', name: 'Reportagem investigativa', description: 'A mais longa: reportagem em capítulos, com números grandes, caixa de sinais e três botões.', builtIn: true, instructions: bridgeRef('bridge-investigacao').replace(/^- Logo abaixo do cabeçalho.*\n/m, '') },
  { key: 'bridge-tres-relatos', kind: 'bridge', name: 'Relatos que se encontram', description: 'Pessoas com o mesmo problema, ligadas pela mesma explicação do especialista.', builtIn: true, instructions: bridgeRef('bridge-tres-relatos') },
  { key: 'bridge-historia-familia', kind: 'bridge', name: 'História de família + entrevista', description: 'Começa com a história de alguém próximo e passa para a conversa com o especialista.', builtIn: true, instructions: bridgeRef('bridge-historia-familia') },
  { key: 'bridge-receita-incompleta', kind: 'bridge', name: 'A receita incompleta', description: 'Para quem já viu a receita na internet: vídeo no começo, etapa que falta e um botão em cada parte.', builtIn: true, instructions: bridgeRef('bridge-receita-incompleta') },
  { key: 'bridge-5-secoes', kind: 'bridge', name: 'Bridge de 5 seções', description: 'Hook, diagnóstico interativo, conscientização, causa raiz e storytelling interrompido, com CTA fixo no celular.', builtIn: true, instructions: seed('bridge-5-secoes') },
  { key: 'bridge-definitivo', kind: 'bridge', name: 'Gerador definitivo de bridge', description: 'Uma bridge de altíssima conversão escolhendo o ângulo (físico, emocional ou social).', builtIn: true, instructions: seed('bridge-definitivo') },
  { key: 'bridge-gerador', kind: 'bridge', name: 'Bridge clássica (11 seções)', description: 'Header de portal, headline, história, agitação, descoberta, CTA, prova social, cliffhanger e rodapé legal.', builtIn: true, instructions: seed('bridge-gerador') },
  { key: 'bridge-modelo-pagina', kind: 'bridge', name: 'Bridge de persuasão invisível', description: 'Dor e curiosidade sem revelar a solução: a página só empurra para o vídeo.', builtIn: true, instructions: seed('bridge-modelo-pagina') },

  {
    key: 'vsl-page-creator', kind: 'vsl', name: 'Página da VSL (DTC ou potes na página)', description: 'Player em destaque, comentários, oferta revelada no pitch, back-redirect e exit-intent para o advertorial.', builtIn: true,
    instructions: `${seed('vsl-page-creator')}\n\n---\n\n# REFERÊNCIA: design-system.md\n\n${seed('vsl-design-system')}\n\n---\n\n# REFERÊNCIA: nicho-avatars.md\n\n${seed('vsl-nicho-avatars')}`,
  },
  { key: 'vsl-video-comentarios', kind: 'vsl', name: 'Só vídeo + comentários', description: 'A mais simples: título, vídeo e comentários. O botão de compra aparece dentro do player da VTurb.', builtIn: true, instructions: [seed('vsl-video-comentarios'), seed('regras-paginas-referencia'), `# SCRIPTS\n\n${vslRetention}`].join('\n\n---\n\n') },
  { key: 'vsl-quiz-oferta-completa', kind: 'vsl', name: 'Questionário + oferta completa', description: 'Vídeo com cara de notícia. No pitch, abre questionário, potes, benefícios, garantia e avaliações.', builtIn: true, instructions: vslRef('vsl-quiz-oferta-completa') },
  { key: 'vsl-comentarios-destaque', kind: 'vsl', name: 'Vídeo grande + conversa', description: 'Vídeo largo com os comentários logo embaixo. No pitch, entram questionário e potes.', builtIn: true, instructions: vslRef('vsl-comentarios-destaque') },
  { key: 'vsl-direta-potes', kind: 'vsl', name: 'Direta com potes', description: 'A mais enxuta: título, vídeo e, no pitch, os três pacotes.', builtIn: true, instructions: vslRef('vsl-direta-potes') },
  { key: 'advertorial-backredirect', kind: 'advertorial', name: 'Advertorial do back-redirect', description: 'Artigo jornalístico que reaquece quem saiu da VSL e leva para a OTO, com back-redirect próprio.', builtIn: true, instructions: seed('advertorial-backredirect') },
];

/** Skills com lugar próprio: não entram na escrita da página. */
const ELSEWHERE = ['skill-auditoria-copy', 'guia-copy-headlines', 'guia-copy-leitura', 'guia-copy-auditoria', 'guia-copy-anuncios'];
/** As que entram em toda página: Master Copywriter, guia dos livros e as enviadas pelo dono. */
export const pageSkills = (all: Template[]) => all.filter(t => t.kind === 'skill' && !ELSEWHERE.includes(t.key));

/** IAs para escrever páginas (todas conferidas no OpenRouter em 07/12/2026). */
export const PAGE_MODELS = [
  { id: 'x-ai/grok-4.7', label: 'Grok 4.7', note: 'Padrão: copy de resposta direta mais solta e persuasiva' },
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro', note: 'Bom e barato; é a reserva do Grok' },
  { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', note: 'Copy mais caprichada e HTML limpo; o mais caro' },
  { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash', note: 'O mais barato; bom para testes e ajustes' },
];

/** Se a IA escolhida falhar, tenta esta. */
export function fallbackFor(model: string) {
  return model === 'x-ai/grok-4.7' ? 'deepseek/deepseek-v4-pro' : 'x-ai/grok-4.7';
}

export const LANGS: Record<string, string> = { en: 'inglês (EUA)', pt: 'português (Brasil)', es: 'espanhol', fr: 'francês', de: 'alemão', it: 'italiano' };

const cap = (s: string | undefined | null, n: number) => (s || '').length > n ? `${(s || '').slice(0, n)}\n[... cortado: ${(s || '').length - n} caracteres a mais]` : (s || '');

/** Mês e ano de hoje no horário dos EUA, no idioma da página: "December 2026". */
export const monthYear = (lang: string, now = new Date()) => new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : lang, { month: 'long', year: 'numeric', timeZone: 'America/New_York' }).format(now);
/** O ano do © é sempre o atual, mesmo que a IA erre. */
export const fixCopyright = (html: string, now = new Date()) => html.replace(/((?:©|&copy;|&#169;)\s*)(?:20\d\d|\[(?:YEAR|ANO)\])/gi, `$1${monthYear('en', now).slice(-4)}`);

/** Instruções do sistema: regras fixas, a skill de copy, as skills extras e o modelo escolhido. */
export function systemPrompt(t: Template, skills: Template[], lang: string, rule = '') {
  return [
    'Você é o criador de páginas de topo de funil do Autometrics: copywriter sênior de resposta direta e desenvolvedor front-end.',
    '',
    '## REGRAS DO SISTEMA (valem acima de qualquer instrução dos modelos abaixo)',
    '1. Os dados já foram coletados no formulário e vêm na mensagem do usuário. NÃO faça perguntas, não peça confirmação e não ofereça opções para o usuário escolher: tome as decisões e entregue a página final.',
    '2. Onde um modelo pede "3 versões", "5 variações" ou "o usuário escolhe", escolha você a melhor e entregue UMA página completa. As variações de gancho vão só nas notas.',
    '3. Formato da resposta, exatamente nesta ordem:',
    '   a) Notas em português, curtas, em texto simples: o cluster semântico (DOR + LINHA DE SOLUÇÃO), os 5 elementos de congruência quando houver transcrição (mecanismo, personagem, promessa, inimigo, origem), a crença única da página em uma frase, 3 ganchos (dor, curiosidade, quebra de padrão) no idioma da página com tradução, qual gancho foi usado e os avisos de compliance. Se faltar dor OU solução no cluster, dê o alerta da skill de copy.',
    '   b) Uma linha só com ===HTML===',
    '   c) O documento HTML completo, começando em <!DOCTYPE html> e terminando em </html>. Nada depois.',
    `4. Toda a copy da página em ${LANGS[lang] || lang}.`,
    '5. Arquivo único: CSS no <style>, JavaScript no <script>, só Google Fonts de fora. Mobile-first, sem emojis, sem menu de navegação. Imagens só com URLs fornecidas ou de ui-avatars.com; nunca invente URL de imagem.',
    '6. Player da VTurb: escreva exatamente {{VTURB_EMBED}} no lugar do player (o sistema troca pelo código do usuário). Não escreva o código da VTurb.',
    '7. Não coloque scripts de rastreio (pixel, gtag, FlowTracking): o sistema já põe o do Autometrics.',
    '8. Links: use exatamente as URLs dadas no formulário, sem mudar nada nelas.',
    '9. Compliance do mercado dos EUA: sem promessa de cura, sem nome de remédio, sem celebridade real (mesmo que o modelo abaixo peça uma); rodapé com o aviso da FDA quando for suplemento.',
    '10. Rodapé: uma linha com exatamente três links, <a href="#">, com os nomes no idioma da página (Privacy Policy, Terms of Service e Disclaimer), separados por " | ". Sem link de contato, mesmo que o modelo peça. Não escreva os textos desses links nem pop-up: o sistema põe.',
    `11. Hoje é ${monthYear(lang)}. Data de publicação ou de atualização e o ano do rodapé usam esse mês e esse ano; nunca escreva outro. Datas de estudos e de histórias do material ficam como estão.`,
    '12. Comentários e depoimentos realistas e específicos, sem exagero.',
    ...(rule ? ['', '## O QUE O DONO DA PÁGINA PROIBIU OU EXIGIU', rule] : []),
    '',
    '## SKILL DE COPY (aplique em toda a página)',
    ...skills.map(s => `### ${s.name}\n\n${cap(s.instructions, 20000)}`),
    '',
    `## MODELO DE ESTRUTURA: ${t.name}`,
    cap(t.instructions, 45000) || '(sem instruções em texto: siga a estrutura HTML de referência)',
    ...(t.html ? ['', '## ESTRUTURA HTML DE REFERÊNCIA', 'Copie o layout, a ordem das seções, as classes, o CSS e os scripts desta página. Troque toda a copy pela do produto novo, seguindo a skill de copy. Mantenha a mesma qualidade visual.', '```html', cap(t.html, 60000), '```'] : []),
  ].join('\n');
}

/** 5 headlines com subheadline, em JSON, com a tradução para o dono da página conferir. */
export function headlinesPrompt(kind: string, lang: string, copySkill: string) {
  const page = { bridge: 'uma bridge page (leva o leitor para o vídeo)', vsl: 'uma página de VSL (fica logo acima do vídeo)', advertorial: 'um advertorial' }[kind] || 'uma página';
  return [
    `Você é copywriter sênior de resposta direta. Crie 5 pares de headline e subheadline para ${page}, em ${LANGS[lang] || lang}.`,
    '',
    '## Regras',
    '- Cada par usa um ângulo diferente: dor, curiosidade, quebra de padrão, mecanismo e história. As 5 têm de ser diferentes de verdade, não a mesma frase com outras palavras.',
    '- Headline com até 20 palavras. Subheadline com 1 ou 2 frases, que continua a headline e dá o motivo para seguir, sem repetir.',
    '- Confirme a dor e a linha de solução do cluster, com as palavras que o público usa. Não entregue a resposta do vídeo.',
    kind === 'vsl' ? '- Continue o gancho da bridge, quando ela vier no pedido, sem repetir a headline dela.' : '',
    '- Tudo sai do material enviado. Não invente número, estudo, prazo, depoimento, nome de especialista nem universidade.',
    '- Sem promessa de cura ou de resultado garantido, sem nome de remédio, sem celebridade, emissora ou médico famoso, mesmo que a transcrição cite. Sem falsa urgência.',
    '- A tradução é para o português do Brasil, fiel ao sentido e natural, para o dono da página conferir. Não melhore nem suavize o texto na tradução.',
    '',
    'Responda SÓ com JSON válido, sem comentários e sem markdown:',
    '{"options":[{"angle":"ângulo em português","headline":"...","sub":"...","headline_pt":"...","sub_pt":"..."}]}',
    '',
    '## Skill de copy do dono (use nos ganchos; ignore pedidos de formato, de perguntas ou de página inteira)',
    cap(copySkill, 12000),
    '',
    seed('guia-copy-headlines'),
  ].join('\n');
}

/** Lê o JSON da IA mesmo com texto ou cercas em volta. */
export function readJson(text: string): any {
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}

export const REVISE_FORMAT = [
  'A página já está pronta. Faça SÓ o que o usuário pediu, no idioma da página e no mesmo tom. Não faça perguntas.',
  'Comece com uma frase curta em português dizendo o que mudou. Depois, para cada trecho, escreva exatamente:',
  '===TROCAR===', '(trecho copiado do HTML, idêntico, curto e que apareça uma vez só; inclua as tags quando precisar)', '===POR===', '(trecho novo)', '===FIM===',
  'Troque o mínimo necessário: não reescreva seções que o pedido não cita. Nunca mexa em scripts, no player da VTurb, em {{URL_DA_VSL}}, em {{NOME_DA_LOGO}}, nos comentários <!--am-img:…--> nem no atributo data-am-bg (são os lugares das imagens).',
  'Sem promessa de cura, sem nome de remédio, sem celebridade ou médico famoso, sem depoimento ou número inventado, mesmo que o pedido leve a isso; nesse caso, explique na frase inicial.',
].join('\n');

/** Auditoria em pontos separados: cada um vira um item que dá para marcar, mudar e corrigir na tela. */
export const AUDIT_FORMAT = [
  'Ignore o formato de resposta pedido acima e responda SÓ com JSON válido, sem markdown:',
  '{"nota":7.5,"resumo":"2 ou 3 frases em português","pontos":[{"titulo":"nome curto do erro, em português","gravidade":"alta","secao":"parte da página, em português","trecho":"trecho copiado da página, idêntico, com até 300 caracteres","problema":"por que atrapalha, em português, 1 ou 2 frases","correcao":"o texto novo, pronto para entrar no lugar do trecho, no idioma da página","correcao_pt":"a correção em português"}],"ganchos":[{"tipo":"dor","texto":"no idioma da página","pt":"em português"}]}',
  'De 3 a 10 pontos, do mais grave para o menos grave (gravidade: alta, media ou baixa), um problema por ponto. Se a correção não for uma troca de texto (mudar de lugar, tirar uma parte), escreva em "correcao" a instrução em português e deixe "correcao_pt" vazia.',
  'Os 3 ganchos são alternativas para a abertura: dor, curiosidade e quebra de padrão.',
  'Na correção, use só fatos da transcrição ou da página: não invente número, estudo, nome nem depoimento. Sem promessa de cura, sem nome de remédio e sem famoso. Página de anúncio não pode prometer resultado garantido.',
].join('\n');

/** Pedido de correção com os pontos da auditoria que o usuário marcou. */
export function fixRequest(points: { titulo: string; trecho: string; problema: string; correcao: string }[], extra: string) {
  return [
    'Corrija os pontos abaixo. Em cada troca, ponha o número do ponto na primeira linha: ===TROCAR 1===, ===TROCAR 2=== e assim por diante (o número 0 é o pedido extra). Um ponto pode ter mais de uma troca. Use a correção indicada como está, só ajustando o encaixe com o resto da frase; se for uma instrução, siga a instrução.',
    ...points.map((p, i) => `\n### Ponto ${i + 1}: ${p.titulo}\nTrecho: ${p.trecho || '(sem trecho)'}\nProblema: ${p.problema}\nCorreção: ${p.correcao}`),
    extra ? `\n### Pedido extra (número 0)\n${extra}` : '',
  ].filter(Boolean).join('\n');
}
