/**
 * Exemplos visuais dos modelos padrão da aba Páginas: uma página montada parte
 * por parte, na ordem que as instruções de cada modelo (lib/pages/seeds/*.md)
 * mandam. Servem só para escolher o modelo; a IA não lê nada daqui.
 *
 * Se a estrutura de um modelo mudar em seeds/, mude aqui também.
 */

export interface Part { title: string; about: string; html: string; cls?: string }
export interface Example { note?: string; variants?: { key: string; label: string }[]; parts: Part[]; theme: Theme; sticky?: boolean }
type Theme = 'medico' | 'bemestar' | 'noticia' | 'vsl' | 'laranja' | 'vinho' | 'vermelho' | 'dourado' | 'oferta' | 'amarelo';

const p = (title: string, about: string, html: string, cls = ''): Part => ({ title, about, html, cls });
const cta = (text: string, cls = '') => `<span class="cta ${cls}">${text}</span>`;
const img = (text: string, cls = '') => `<div class="img ${cls}"><span>Imagem: ${text}</span></div>`;
const play = (text = '') => `<div class="video"><i class="play"></i>${text ? `<span>${text}</span>` : ''}</div>`;
const list = (items: string[]) => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`;

const footer = p('Rodapé legal', 'Termos, privacidade e aviso de saúde.',
  '<p>Política de Privacidade &nbsp;|&nbsp; Termos de Uso &nbsp;|&nbsp; Aviso Legal</p><p>Este site não fornece aconselhamento médico. As informações são apenas informativas. Resultados individuais podem variar.</p><p>© [Ano] [Nome do portal]</p>', 'foot');

const SYMPTOMS: [string, number][] = [
  ['Cansaço depois das refeições', 1], ['Esquecimentos simples do dia a dia', 1], ['Dificuldade leve para dormir', 1], ['Falta de motivação de vez em quando', 1],
  ['Névoa mental frequente', 2], ['Dores de cabeça que voltam sempre', 2], ['Falta de energia o dia todo', 2], ['Irritação sem motivo claro', 2],
  ['Esquecer conversas de ontem', 3], ['Perder o fio no meio da frase', 3], ['Cansaço extremo mesmo após dormir', 3], ['Ficar confuso em lugar conhecido', 3],
];
const LEVEL = ['', 'Leve', 'Moderado', 'Urgente'];
const quiz = `<div class="quiz"><p class="count">Você identificou <b id="qn">0</b> de 12 sintomas</p><div class="bar"><i id="qb"></i></div>
<p class="ask">Marque os sintomas que você sente:</p>
${SYMPTOMS.map(([s, w]) => `<label><input type="checkbox" data-w="${w}"><span>${s}</span><em class="l${w}">${LEVEL[w]}</em></label>`).join('')}
<div id="qc" hidden><span class="cta" id="qt"></span><p id="qs"></p></div><p class="hint" id="qh">O botão fica escondido até o visitante marcar o primeiro sintoma. Marque alguns para ver como ele muda.</p></div>`;

const HOOK = 'Dr. [Nome], da [Universidade], descobre por que pessoas saudáveis estão perdendo a memória';
const SUB = 'Ele passou 14 anos atrás de uma resposta. O culpado invisível pode estar agora mesmo na sua cozinha.';

const awareness = `<p>Se isso está acontecendo com você, saiba que não está sozinho. E não é “só a idade”.</p>
<p>Você entra no quarto e esquece por quê? Lê o mesmo parágrafo três vezes? O nome de um amigo antigo some na hora de falar?</p>
<p>Milhões de pessoas passam por isso em silêncio. Muitas ouvem que é normal e voltam para casa sem resposta.</p>
<p>Só que esses sinais não param sozinhos. Começa com as chaves. Depois são os remédios. Depois, os rostos.</p>`;
const story = `<p>Margaret, 67 anos, olhava uma foto na mesa da cozinha. Uma mulher e duas crianças sorriam para ela. E a mente ficou em branco.</p>
<p>“Essa é a nossa filha”, disse o marido, baixinho. Naquele dia, algo quebrou dentro dela.</p>`;
const turn = `<p>Então a filha encontrou o trabalho de um pesquisador da [Universidade]. O que ele descobriu não estava em nenhum livro.</p>`;
const hope = `<p>Quando Margaret entendeu o que vinha acontecendo com ela, chorou. Mas, pela primeira vez em meses, não era de desespero. O que ela viu naquela noite…</p>`;

const fiveSections = (): Part[] => [
  p('Gancho, subtítulo e vídeo', 'Título com nome específico da VSL, capa com botão de play que leva à VSL e o primeiro botão.',
    `<h1>${HOOK}</h1><p class="sub">${SUB}</p>${play('Capa clicável: leva para a VSL')}${cta('Descubra a verdade')}`, 'center'),
  p('Diagnóstico interativo', '12 sintomas em 3 níveis. O botão aparece e fica mais urgente a cada marcação.', `<h2>Quantos destes sinais você reconhece?</h2>${quiz}`, 'alt'),
  p('Conscientização', 'Título na dor, 4 parágrafos curtos e botão.', `<h2>Se você esquece onde deixou as chaves, leia isto</h2>${awareness}${cta('Veja por que isso acontece')}`),
  p('A verdadeira causa', 'Conta o que causa o problema, mas não como. O resto fica para o vídeo.',
    `<h2>Não é a idade. É o culpado que ninguém procurou</h2>${img('a causa do problema')}<p>A equipe do Dr. [Nome] apontou um processo silencioso ligado a algo que muita gente come todos os dias.</p><p>O que acontece depois disso é a parte que quase ninguém explica, e está no vídeo.</p>${cta('Conheça o culpado invisível')}`, 'alt'),
  p('História interrompida', 'Sofrimento, revelação e esperança em até 200 palavras. Para no clímax.', `<h2>O dia em que Margaret não reconheceu a própria filha</h2>${img('a personagem da história')}${story}${turn}${hope}${cta('Veja o que Margaret descobriu')}`),
  footer,
];
const ANGLES = [{ key: 'medico', label: 'Físico' }, { key: 'bemestar', label: 'Emocional' }, { key: 'noticia', label: 'Social' }];
const theme = (v?: string): Theme => (v === 'bemestar' || v === 'noticia' ? v : 'medico');

const comments = `<h2>Comentários</h2>${[['Linda M.', 'Ocala, FL', 'Meu marido percebeu antes de mim'], ['Robert T.', 'Dayton, OH', 'Assisti até o fim com a minha irmã'], ['Carol S.', 'Mesa, AZ', 'Queria ter visto isto no ano passado']]
  .map(([n, c, t]) => `<div class="com"><b class="av">${n[0]}</b><div><strong>${n}</strong> <small>${c}</small><div class="stars">★★★★★</div><strong>${t}</strong><p>Relato realista, de 3 a 5 frases, com detalhes da vida da pessoa e sem citar o produto.</p></div></div>`).join('')}`;

const pots = (n: number, tag: string, price: string, best = false) => `<div class="pot pot${n} ${best ? 'best' : ''}">${best ? '<b class="badge">Melhor oferta</b>' : ''}<small>${tag}</small><div class="jars">${'<i></i>'.repeat(n)}</div><strong>${n} potes</strong><div class="price">$${price}<small> por pote</small></div>${cta('Comprar agora')}</div>`;

const REAL = 'Depoimentos e comentários só entram se você enviar os reais; sem eles, a IA tira essa parte.';
const head = (label = '[Editoria]', ad = true) => p('Cabeçalho do portal', `Nome do seu portal, sem menu${ad ? ', com o aviso de publicidade' : ''}.`, `<div class="mast"><strong>[Nome do portal]</strong>${ad ? '<small>Publicidade</small>' : ''}</div><div class="strip"><b>${label}</b> [Data]</div>`, 'bleed');
const byline = '<p class="by">Por equipe do [Nome do portal] · [Data]</p>';
const qa = '<p><strong>[Portal]:</strong> O que faz essa explicação ser diferente?</p><p><strong>Dr. [Nome]:</strong> [Fala tirada da VSL: conta a causa, sem entregar a solução.]</p>';
const quotes = ['[Nome, idade]', '[Nome, idade]'].map(n => `<p class="box">“[Relato real enviado por você]” <strong>${n}</strong></p>`).join('');
const side = `<aside>${img('cartão 1')}<strong>Título curto que leva ao vídeo</strong>${img('cartão 2')}<strong>Outro título sobre o tema</strong></aside>`;
const also = `<h2>Veja também</h2><div class="also">${['O hábito comum que passa despercebido', 'Cinco sinais que muita gente ignora', 'O que muda na rotina depois dos 50'].map(t => `<div>${img('tema')}<strong>${t}</strong></div>`).join('')}</div>`;
const signs = `<div class="box signs"><strong>Você se reconhece?</strong>${list(['Entra no quarto e esquece por quê', 'Relê o mesmo parágrafo', 'Troca o nome de quem conhece', 'Perde o fio no meio da frase'])}</div>`;
const real = (n: number) => `<div class="com"><b class="av">N</b><div><strong>[Nome]</strong><p>[Relato real enviado por você]</p></div></div>`.repeat(n);
const bubbles = `<div class="com"><b class="av">N</b><div class="bub"><strong>[Nome]</strong><p>[Comentário real enviado por você]</p></div></div>`.repeat(3);
const realComments = p('Comentários', 'Só os reais que você enviar no formulário.', `<h2>Comentários</h2>${bubbles}`);
const pitch = '<p class="reveal">Escondido até o tempo do pitch</p>';
const steps = (n: number) => `<div class="card"><small>Passo 1 de ${n}</small><div class="bar"><i style="width:${100 / n}%"></i></div><h2>Quais são os seus objetivos?</h2>${['Mais foco', 'Lembrar nomes', 'Mais energia', 'Dormir melhor'].map(t => `<div class="opt">${t}<i></i></div>`).join('')}${cta('Continuar')}<p class="small center">Pular e ver os pacotes</p></div>`;
const offer = (title: string) => `${pitch}<h2>${title}</h2><div class="pots">${pots(2, '60 dias', '79')}${pots(6, '180 dias', '49', true)}${pots(3, '90 dias', '69')}</div>`;
const guarantee = `${pitch}<div class="guar"><b>✓</b><div><h2>Garantia de [X] dias</h2><p>Texto curto com as condições do produtor.</p></div></div>`;

export const EXAMPLES: Record<string, (variant?: string) => Example> = {
  // ── Tirados das páginas de referência do dono ──────────────────────────────
  'bridge-noticia-lateral': () => ({ theme: 'noticia', parts: [
    head(),
    p('Manchete e capa', 'Título de notícia, autoria e imagem. No computador, dois cartões na lateral.', `<div class="wside"><div><small class="kick">SAÚDE</small><h1>Pesquisa aponta por que a memória falha mesmo em quem se cuida</h1>${byline}${img('capa da matéria', 'tall')}</div>${side}</div>`, 'tight'),
    p('Abertura', 'De 5 a 7 parágrafos bem curtos.', '<p>O estudo começou com uma pergunta simples. A resposta <strong>surpreendeu a própria equipe</strong>.</p><p>Não era a idade. Também não era falta de exercício.</p><p>Era algo que muita gente faz todos os dias, sem saber.</p>', 'tight'),
    p('Falas de leitores', 'Até 3 citações, só com relatos reais que você enviar.', quotes, 'tight'),
    p('Primeiro link', 'Um link de texto, não um botão.', '<p class="tlink">Veja o que a equipe encontrou</p>', 'center tight'),
    p('Conversa com o especialista', '2 ou 3 trocas de pergunta e resposta, com foto.', `${img('a conversa')}${qa}`, 'tight'),
    p('Chamada para o vídeo', 'Capa clicável e botão largo.', `${play('Capa clicável: leva para a VSL')}${cta('Assistir ao vídeo', 'wide')}`, 'center tight'),
    p('Veja também', 'Cartões sobre o tema, que levam ao mesmo vídeo.', also),
    realComments,
    footer,
  ], note: REAL }),

  'bridge-entrevista-fotos': () => ({ theme: 'laranja', parts: [
    head(),
    p('Título centralizado', 'O trecho mais forte vem em cor.', `<h1>A rotina da manhã que <em class="hl">mudou a conversa</em> sobre memória depois dos 50</h1>${byline}`, 'center tight'),
    p('Abertura', 'Frases soltas, terminando em pergunta.', '<p>Muita gente ouviu falar dessa rotina.</p><p>Alguns dizem que é simples demais.</p><p><strong>Mas o que ela tem de diferente?</strong></p><p><strong>Leia até o fim.</strong></p>', 'tight'),
    p('Foto principal e contexto', 'Por que o portal foi atrás do assunto.', `${img('foto principal, clicável', 'tall')}<p>Nossa equipe conversou com quem estudou o tema de perto.</p>`, 'tight'),
    p('Pergunta 1', 'Foto e, embaixo, quem pergunta.', `${img('quem pergunta')}<p><strong class="hl">[Portal]:</strong> Isso é verdade ou é boato?</p>`, 'tight'),
    p('Resposta 1', 'Foto e, embaixo, quem responde.', `${img('quem responde')}<p><strong>Dr. [Nome]:</strong> [Fala tirada da VSL, em 3 ou 4 frases curtas.]</p>`, 'tight'),
    p('Pergunta 2', 'O ritmo se repete de 4 a 6 vezes.', `${img('quem pergunta')}<p><strong class="hl">[Portal]:</strong> Como é essa rotina no dia a dia?</p>`, 'tight'),
    p('Resposta 2', 'Conta uma parte e deixa o resto para o vídeo.', `${img('quem responde')}<p><strong>Dr. [Nome]:</strong> [Fala tirada da VSL. O passo a passo fica no vídeo.]</p>`, 'tight'),
    p('Capa do vídeo e botão', 'O único botão da página.', `<p>O passo a passo completo está no vídeo.</p>${play('Capa clicável: leva para a VSL')}${cta('Clique para assistir', 'big')}`, 'center tight'),
    realComments,
    footer,
  ], note: REAL }),

  'bridge-investigacao': () => ({ theme: 'vinho', parts: [
    head('REPORTAGEM ESPECIAL', false),
    p('Manchete, linha de apoio, capa do vídeo e botão', 'Título longo, apoio em itálico, a capa clicável e o botão logo abaixo.', `<h1>O sinal que milhões ignoram, e a pergunta que quase ninguém faz sobre a memória</h1><p class="sub"><em>Um pesquisador passou anos atrás da resposta. Ela estava onde ninguém procurou.</em></p>${play('Capa clicável: leva para a VSL')}${cta('Assistir à entrevista completa', 'wide')}${byline}`, 'tight'),
    p('Abertura', 'Uma cena forte em letra maior.', `<p class="sub">Ele fazia tudo certo. Dormia bem, caminhava, comia direito. Mesmo assim, os nomes começaram a sumir.</p><p>Se isso soa familiar, <strong class="hl">talvez a culpa nunca tenha sido sua.</strong></p>`, 'tight'),
    p('Capítulo 1: o sintoma não é a causa', 'Por que o problema sempre volta.', `<h2>“É como cuidar da fumaça e esquecer o fogo”</h2><p>As pessoas tratam o que aparece. O que está por trás continua ali.</p>${img('a rotina de quem sofre')}`, 'tight'),
    p('Capítulo 2: a causa com nome', 'O mecanismo do problema, com imagem que explica.', `<h2>O nome do problema</h2><p>O Dr. [Nome] chama de <strong class="hl">[nome do problema na VSL]</strong>.</p>${img('ilustração da causa')}`, 'tight'),
    p('Capítulo 3: quando virou pessoal', 'A história do especialista ou do personagem.', `<h2>A noite em que deixou de ser teoria</h2><p>[História tirada da VSL.]</p>`, 'tight'),
    p('Você se reconhece?', 'Caixa com 4 sinais concretos e o botão do meio.', `${signs}${cta('Ver o vídeo da investigação', 'wide')}`, 'tight'),
    p('Capítulo 4: por que pouca gente fala disso', 'Número grande e citação, sempre com fonte.', '<h2>O que os números mostram</h2><div class="stat">1 em [X]</div><p class="center small">Número com fonte. Sem fonte, entra uma frase.</p><p class="box">“[Citação tirada da VSL]”<br><strong>Dr. [Nome]</strong></p>', 'tight'),
    p('Capítulo 5: a pista', 'O lugar, o alimento ou o estudo que levou à solução.', `<h2>A pista estava longe do laboratório</h2>${img('o lugar ou o ingrediente')}<p>O que a equipe encontrou ali mudou o rumo da pesquisa.</p>`, 'tight'),
    p('Capítulo 6: o que falta contar', 'Diz o que ficou só no vídeo, com o botão final.', `<h2>A parte que não cabe aqui</h2><p>O passo que liga tudo está na apresentação.</p>${cta('Assistir à apresentação', 'wide')}`, 'tight'),
    realComments,
    footer,
  ], note: `É a mais longa: até 1.500 palavras. ${REAL}` }),

  'bridge-tres-relatos': () => ({ theme: 'noticia', parts: [
    head(),
    p('Manchete e capa', 'Parte do momento mais forte do primeiro relato.', `<div class="wside"><div><h1>Três pessoas, o mesmo sinal, e a explicação que nenhuma delas esperava</h1>${byline}${img('capa, com legenda', 'tall')}</div>${side}</div>`, 'tight'),
    p('Abertura em frases curtas', 'Apresenta as pessoas e depois o que têm em comum.', '<p>Uma professora. Um motorista. Uma avó de cinco netos.</p><p>As três notaram o mesmo sinal. E ouviram a mesma resposta: “é da idade”.</p><p class="quote sub">“[Citação de abertura tirada da VSL]”</p>', 'tight'),
    p('Relato 1', 'Retrato e fala em blocos curtos.', `${img('retrato da pessoa 1', 'portrait')}<p><strong>[Nome]:</strong> <em>[Relato real, em 3 ou 4 blocos curtos.]</em></p>`, 'tight'),
    p('A explicação', 'O especialista dá nome à causa.', `<h2>O que as três histórias têm em comum</h2><p>O Dr. [Nome] viu um padrão: <strong class="hl">[nome do problema na VSL]</strong>.</p>${img('ilustração da causa')}`, 'tight'),
    p('Você se reconhece?', 'Caixa com 4 sinais e o primeiro botão.', `${signs}${cta('Ver o vídeo curto')}`, 'tight'),
    p('A pista', 'De onde veio a solução.', `<h2>Onde a resposta apareceu</h2>${img('o lugar ou o ingrediente')}<p>Ela começa com algo comum. A combinação está no vídeo.</p>`, 'tight'),
    p('Relato 2', 'Mesmo formato do primeiro.', `${img('retrato da pessoa 2', 'portrait')}<p><strong>[Nome]:</strong> <em>[Relato real, em 3 ou 4 blocos curtos.]</em></p>`, 'tight'),
    p('Capa do vídeo e botão', 'Diz o que falta contar.', `${play('Capa clicável: leva para a VSL')}${cta('Assistir agora')}`, 'center tight'),
    p('Veja também', 'Cartões sobre o tema.', also),
    realComments,
    footer,
  ], note: `Sem relatos reais, a IA troca as pessoas por situações do dia a dia. ${REAL}` }),

  'bridge-historia-familia': () => ({ theme: 'vermelho', parts: [
    head(),
    p('Manchete', 'Termina com uma frase curta em vermelho.', `<h1>A esposa do pesquisador esquecia o caminho de casa. <em class="hl">Foi aí que ele mudou a pergunta</em></h1>${byline}${img('capa: a família', 'tall')}`, 'tight'),
    p('A história', 'Parágrafos de uma ou duas frases.', '<p>[Nome] já tinha tentado de tudo.</p><p>Vieram <strong>os nomes trocados, as panelas no fogo, a vergonha</strong>.</p><p>Até que alguém da própria casa resolveu procurar outra explicação.</p>', 'tight'),
    p('Quem está por trás', 'Apresenta o especialista e a ligação dos dois.', '<p>Quem encontrou a resposta foi <strong>o Dr. [Nome], marido dela</strong>.</p>', 'tight'),
    p('Entrevista', '3 trocas com foto: a causa, a rotina e se dá para fazer em casa.', `${img('a entrevista')}${qa}${img('a entrevista')}<p><strong>[Portal]:</strong> Dá para fazer em casa?</p><p><strong>Dr. [Nome]:</strong> [Fala tirada da VSL.]</p>`, 'tight'),
    p('Bloco do vídeo', 'Botão em cima, capa e botão embaixo.', `<p class="hl"><strong>VEJA O PASSO A PASSO NO VÍDEO</strong></p>${cta('Clique para assistir', 'wide')}${play('Capa clicável: leva para a VSL')}${cta('Ver o vídeo completo')}`, 'center tight'),
    p('Depoimentos', 'Foto redonda, nome e texto. Só relatos reais.', real(3), 'tight'),
    p('Veja também', 'Cartões sobre o tema.', also),
    footer,
  ], note: REAL }),

  'bridge-receita-incompleta': () => ({ theme: 'dourado', parts: [
    p('Cabeçalho escuro', 'Nome do portal e faixa com os termos da campanha.', '<div class="portal navy"><strong>[Nome do <span class="hl">portal]</span></strong><small>Publicidade</small></div><div class="tick pale">EM ALTA: [termo 1] · [termo 2] · [termo 3]</div>', 'bleed'),
    p('Título e subtítulo', 'A receita tem duas versões.', `<h1>A receita da internet tem duas versões. A mais famosa pula uma etapa</h1><p class="sub">A que circula deixa de fora <strong>o ingrediente e a ordem</strong>. O vídeo mostra os dois.</p>${byline}`, 'tight'),
    p('Vídeo logo no começo', 'Capa com play, legenda e botão.', `${play('Capa clicável: leva para a VSL')}${cta('Ver a receita completa →', 'gold')}`, 'center tight'),
    p('Por que não funcionou', 'Primeira letra grande e frase destacada.', `<p class="drop">Muita gente testou e não sentiu nada. A explicação é direta: faltava uma etapa.</p><p class="quote sub">“[Frase tirada da VSL sobre a etapa que falta]”</p>${cta('Quero o método completo →', 'gold')}`, 'tight'),
    p('Por que o horário importa', 'Etiqueta colorida e dois parágrafos.', `<b class="tag">POR QUE O HORÁRIO IMPORTA</b><p>O que você faz nos primeiros minutos do dia muda o resto dele.</p>${cta('Ver o horário certo →', 'gold')}`, 'tight'),
    p('O que fica de fora', 'Caixa cinza e o que o vídeo mostra.', `<b class="tag">O QUE AS VERSÕES DA INTERNET NÃO CONTAM</b><p class="box">A quantidade, a ordem e o momento de usar.</p>${cta('Mostrar a receita →', 'gold')}`, 'tight'),
    p('O que as pessoas dizem', 'Dois cartões, só com relatos reais.', `<div class="cards two">${['[Nome]', '[Nome]'].map(n => `<div><p><em>[Relato real enviado por você]</em></p><strong>${n}</strong></div>`).join('')}</div>`, 'tight'),
    p('A história em 3 passos', 'Antes, descoberta e o que ver antes de tentar.', ['Anos tentando de tudo', 'O ingrediente que mudou a rotina', 'Veja antes de tentar'].map((t, i) => `<div class="step"><b>${i + 1}</b><div><strong>${t}</strong><p>Um parágrafo curto.</p></div></div>`).join(''), 'tight'),
    p('Fechamento', 'Caixa escura e botão escuro.', `<div class="darkbox"><strong class="hl">Assista antes de tentar em casa.</strong> O vídeo mostra a quantidade, a ordem e o horário.</div>${cta('Ver a receita agora →', 'navy')}`, 'tight'),
    footer,
  ], note: `Um botão em cada parte, sempre com texto diferente. ${REAL}` }),

  'bridge-5-secoes': v => ({ variants: ANGLES, theme: theme(v), sticky: true, parts: fiveSections(), note: 'O ângulo muda o visual e o tom. Para escolher um, escreva no campo “Ângulo / gancho desejado”.' }),
  'bridge-definitivo': v => ({ variants: ANGLES, theme: theme(v), sticky: true, parts: fiveSections(), note: 'As instruções deste modelo pedem a mesma estrutura da Bridge de 5 seções. Para escolher o ângulo, escreva no campo “Ângulo / gancho desejado”.' }),

  'bridge-gerador': () => ({ theme: 'bemestar', parts: [
    p('Cabeçalho do portal', 'Nome do portal, sem menu.', '<strong>[Nome do portal]</strong><small>Pesquisa independente em saúde</small>', 'head'),
    p('Título principal', 'Número, coisa específica e resultado inesperado.', '<h1>Pesquisadores apontam 1 ingrediente esquecido que pode explicar por que você não perde peso</h1>', 'tight'),
    p('Subtítulo', 'Dá contexto e aumenta a curiosidade.', '<p class="sub">Não tem a ver com dieta, academia ou força de vontade. E a maioria das pessoas nunca ouviu falar disso.</p>', 'tight'),
    p('Abertura da história', 'Apresenta uma pessoa parecida com o leitor.', `${img('a personagem no dia a dia')}<p>Maria, 54 anos, tentou de tudo. Contou calorias, cortou o pão, caminhou toda manhã. A balança não mexeu.</p>`),
    p('Agitação do problema', 'Sintomas, frustração e o vilão.', `<h2>Não é culpa sua</h2><p>Se você se reconhece aqui, o problema pode ser outro:</p>${list(['Fome logo depois de comer', 'Roupa que servia e não fecha mais', 'Cansaço no meio da tarde'])}<p>Existe um processo no corpo que trabalha contra você enquanto isso.</p>`),
    p('Virada e descoberta', 'Revela só uma parte da solução.', '<h2>Foi então que a Dra. [Nome] notou algo estranho</h2><p>O achado ia contra o que ela aprendeu na faculdade. E começava com um item comum de cozinha.</p>'),
    p('Botão principal', 'Grande, colorido e em primeira pessoa, com frase de urgência embaixo.', `${cta('Quero descobrir o truque agora →', 'big')}<p class="urg">Atenção: este vídeo pode sair do ar a qualquer momento</p>`, 'center'),
    p('Prova social e autoridade', '2 ou 3 depoimentos curtos. Parte opcional do modelo.', `<div class="cards">${['Sandra, 58', 'Patrícia, 49', 'Helena, 63'].map(n => `<div><div class="stars">★★★★★</div><p>Depoimento curto, com um detalhe real da rotina.</p><strong>${n}</strong></div>`).join('')}</div>`, 'alt'),
    p('Suspense final', 'Por que assistir agora.', '<h2>No vídeo, você vai ver qual é o ingrediente</h2><p>E como ele é usado em casa, em menos de 30 segundos.</p>'),
    p('Botão final', 'Repete o botão com outro texto e uma frase que tranquiliza.', `${cta('Assistir ao vídeo gratuito →', 'big')}<p class="small">É gratuito e não precisa de cadastro.</p>`, 'center'),
    footer,
  ] }),

  'bridge-modelo-pagina': () => ({ theme: 'medico', sticky: true, parts: [
    p('Título e subtítulo', 'Dor e curiosidade logo na abertura.', `<h1>Por que sua memória falha justo quando você mais precisa dela?</h1><p class="sub">Não é distração nem “só a idade”. O culpado invisível pode estar agora mesmo na sua cozinha.</p>`, 'center tight'),
    p('Capa do vídeo', 'Simula um player, com play pulsando. A área toda leva à VSL.', play('Capa clicável: leva para a VSL'), 'tight'),
    p('Bloco de texto 1', 'Texto, imagem e botão. Cada bloco termina com um botão.', `<div class="split">${img('situação do dia a dia')}<div><h2>Começa com coisas pequenas</h2><p>Um nome que some. Uma panela esquecida no fogo. Você ri, mas por dentro se preocupa.</p>${cta('Entenda o que está por trás')}</div></div>`),
    p('Bloco de texto 2', 'Aprofunda a dor, com outra imagem e outro botão.', `<div class="split rev">${img('a família percebendo')}<div><h2>E quem está perto já notou</h2><p>As frases terminadas por outra pessoa. Os olhares. As perguntas com jeito de cuidado.</p>${cta('Veja o vídeo completo')}</div></div>`, 'alt'),
    p('Bloco de texto 3', 'Último empurrão, sem revelar a solução.', `<div class="split">${img('o elemento misterioso')}<div><h2>A resposta não está onde você procurou</h2><p>Existe uma explicação. Ela é mais simples do que parece, e está toda no vídeo.</p>${cta('Assistir agora')}</div></div>`),
    footer,
  ], note: 'A quantidade de blocos pode variar. A regra do modelo é: cada bloco de texto termina com um botão.' }),

  'vsl-page-creator': v => ({ theme: 'vsl', variants: [{ key: 'A', label: 'Botão no player' }, { key: 'B', label: 'Potes na página' }], parts: [
    p('Barra de atenção', 'Uma faixa fina no topo, sem menu.', '<strong>[Nome do portal]</strong> · Apresentação especial disponível hoje', 'top'),
    p('Título', 'Continua o gancho da bridge.', '<h1>O que o Dr. [Nome] descobriu sobre a memória está neste vídeo</h1><p class="sub">Assista até o fim</p>', 'dark center tight'),
    p('Vídeo da VSL', v === 'B' ? 'O player da VTurb é o destaque da página.' : 'O player da VTurb é o destaque da página. O botão de compra aparece dentro dele, no pitch.', `${play('Player da VTurb')}<p class="sound">Confira se o som está ligado.</p>`, 'dark center tight'),
    ...(v === 'B' ? [
      p('Potes (só depois do pitch)', 'Ficam escondidos até o tempo do pitch. Depois a página rola até eles.', `<p class="reveal">Escondido até o tempo do pitch</p><h2>Escolha o seu pacote</h2><div class="pots">${pots(2, '60 dias', '79')}${pots(6, '180 dias', '49', true)}${pots(3, '90 dias', '69')}</div>`, 'center'),
      p('Garantia (só depois do pitch)', 'Aparece junto com os potes.', '<p class="reveal">Escondido até o tempo do pitch</p><div class="guar"><b>✓</b><div><h2>Garantia de [X] dias</h2><p>Texto curto com as condições do produtor.</p></div></div>', 'alt'),
    ] : []),
    p('Comentários', 'Sempre visíveis, sem citar o produto.', comments),
    footer,
  ], note: v === 'B' ? 'Se a pessoa tentar voltar ou sair, vai para o advertorial. Preços de exemplo.' : 'Se a pessoa tentar voltar ou sair, vai para o advertorial.' }),

  'vsl-video-comentarios': () => ({ theme: 'amarelo', parts: [
    p('Faixa do topo', 'Linha fina que diz o que a pessoa vai assistir.', '<strong>ASSISTA AGORA: a rotina da manhã explicada passo a passo</strong>', 'top preta'),
    p('Nome do portal e título', 'Continua o gancho da bridge, com o trecho mais forte em destaque.', '<p class="pn">[NOME DO]<b>[PORTAL]</b> | Publicidade</p><h1>A rotina de três ingredientes que o Dr. [Nome] explicou, <em>sem dieta e sem complicação</em></h1><p class="sub">O vídeo mostra como a rotina funciona. Assista até o fim.</p>', 'dark center tight'),
    p('Vídeo da VSL', 'Player da VTurb, em pé. O botão de compra aparece dentro dele, no tempo que você configurar na VTurb.', `<div class="vert">${play('Player da VTurb')}<div class="inbtn">${cta('Botão da VTurb, no pitch')}</div></div><p class="sound"><strong>Confira se o som está ligado.</strong> Assista até o fim.</p>`, 'dark center tight'),
    p('Comentários', 'Cartões logo abaixo do vídeo, visíveis desde o início. Só reais.', `<h2>Comentários</h2><div class="ccards">${[['Nome 1', 'Cidade, UF'], ['Nome 2', 'Cidade, UF'], ['Nome 3', 'Cidade, UF']].map(([n, c], i) => `<div class="com"><b class="av">${i + 1}</b><div><strong>[${n}]</strong> <small>[${c}]</small><br><strong>[Título do comentário]</strong><p>[Comentário real que você enviou no formulário.]</p></div></div>`).join('')}</div>`, 'alt ytop'),
    footer,
  ], note: 'Sem potes, sem preço e sem nada escondido na página. Sem comentários reais, entram perguntas e respostas sobre o vídeo no mesmo lugar.' }),

  'vsl-quiz-oferta-completa': () => ({ theme: 'oferta', parts: [
    head(),
    p('Título', 'Cara de notícia, com frase de apoio.', '<h1>Por que tanta gente depois dos 50 está mudando a primeira hora do dia</h1><p class="sub">O Dr. [Nome] explica no vídeo.</p>', 'white tight'),
    p('Vídeo da VSL', 'Player da VTurb, com autoria embaixo.', `${play('Player da VTurb')}${byline}`, 'white tight'),
    p('Questionário (só depois do pitch)', '5 passos, um por vez, com barra de progresso.', `${pitch}${steps(5)}`, 'alt'),
    p('Resumo das respostas (só depois do pitch)', 'Mostra o que a pessoa marcou e leva aos pacotes.', `${pitch}<div class="card"><h2>Suas respostas</h2><p>Objetivo: mais foco · Idade: 55+ · Sinal: esquecer nomes</p>${cta('Ver os pacotes')}</div>`, 'alt center'),
    p('Potes (só depois do pitch)', 'O de 6 potes maior, no centro.', offer('Escolha o seu pacote'), 'white center'),
    p('Benefícios (só depois do pitch)', 'Perguntas que abrem e fecham, ao lado da foto.', `${pitch}<div class="split"><div><h2>Como ele ajuda</h2>${['[Benefício 1]', '[Benefício 2]', '[Benefício 3]', '[Benefício 4]'].map(t => `<div class="acc">${t}<b>+</b></div>`).join('')}</div>${img('foto do produto')}</div>`, 'alt'),
    p('Garantia (só depois do pitch)', 'Selo e condições do produtor.', guarantee, 'white'),
    p('Avaliações (só depois do pitch)', 'Só avaliações reais.', `${pitch}${real(2)}`, 'alt'),
    p('Potes de novo (só depois do pitch)', 'Repete os três pacotes.', offer('Comece hoje'), 'white center'),
    footer,
  ], note: `Os comentários reais, se houver, ficam logo abaixo do vídeo. Preços de exemplo. ${REAL}` }),

  'vsl-comentarios-destaque': () => ({ theme: 'vsl', parts: [
    head(),
    p('Título', 'Linha em itálico e frase principal em letra leve.', '<p><em>Um pesquisador explica…</em></p><h1 class="light">A rotina de 1 minuto que virou assunto entre quem passou dos 50</h1>', 'tight'),
    p('Vídeo da VSL', 'O player ocupa quase a tela toda.', play('Player da VTurb'), 'tight widein'),
    p('Questionário (só depois do pitch)', 'De 3 a 5 passos, com link para pular.', `${pitch}${steps(5)}`, 'alt'),
    p('Potes (só depois do pitch)', 'Três pacotes, com o de 6 em destaque.', offer('Escolha o seu pacote'), 'center'),
    p('Garantia (só depois do pitch)', 'Selo grande ao lado do texto.', guarantee, 'alt'),
    p('Comentários', 'Visíveis desde o início, logo abaixo do vídeo. Só reais.', `<h2>Comentários</h2>${bubbles}`),
    footer,
  ], note: `Antes do pitch, os comentários ficam colados no vídeo. Sem comentários reais, entram perguntas e respostas. Preços de exemplo.` }),

  'vsl-direta-potes': () => ({ theme: 'vermelho', parts: [
    head(),
    p('Título', 'Curto, em até 16 palavras.', '<h1>O hábito de uma ilha que chamou a atenção dos pesquisadores</h1>', 'center tight'),
    p('Vídeo da VSL', 'Nada para ler antes do vídeo.', play('Player da VTurb'), 'tight'),
    p('Potes (só depois do pitch)', 'Os três pacotes, com total e botão grande.', offer('Garanta o seu <span class="hl">[Produto]</span>'), 'alt center'),
    footer,
  ], note: 'A mais enxuta das páginas de VSL: sem comentários e sem depoimentos. Preços de exemplo.' }),

  'advertorial-backredirect': () => ({ theme: 'noticia', parts: [
    p('Barra do portal', 'Nome do portal, hora da atualização e faixa de notícias.', '<div class="portal"><strong>[Nome do portal]</strong><small>Atualizado há 12 minutos</small></div><div class="tick">ÚLTIMAS: descoberta sobre memória chama atenção · Especialistas comentam o caso</div>', 'bleed'),
    p('Manchete', 'Formato de notícia, com número e autoridade.', '<h1>Cientistas investigam por que a memória falha mais cedo depois dos 50</h1>', 'tight'),
    p('Subtítulo', 'Amplia a manchete com emoção.', '<p class="sub quote">Famílias relatam os mesmos sinais, e uma pesquisa aponta para um hábito comum.</p>', 'tight'),
    p('Assinatura e capa', 'Jornalista, data e imagem de capa.', `<p class="by">Por [Nome do jornalista] · [Data] · Atualizado há 2 horas</p>${img('capa da reportagem', 'tall')}`, 'tight'),
    p('Abertura', 'Um fato forte ou uma cena concreta.', '<p>Era uma terça-feira comum quando Robert, 61 anos, saiu do mercado e não soube voltar para casa.</p>', 'tight'),
    p('Contexto', 'O tamanho do problema.', '<p>Casos assim lotam consultórios. Para muitas famílias, a resposta é sempre a mesma: “é da idade”.</p>', 'tight'),
    p('Revelação', 'Apresenta o mecanismo sem entregar tudo.', '<p>O Dr. [Nome] discorda. Ele aponta um processo pouco conhecido, e um jeito caseiro de lidar com ele.</p>', 'tight'),
    p('Botão 1', 'Leva para a OTO.', `${cta('Ver a descoberta completa', 'big')}<p class="urg">Este conteúdo pode sair do ar a qualquer momento</p>`, 'center'),
    p('Depoimentos', '3 relatos no formato de avaliação de loja.', `<div class="cards">${['Susan K.', 'James R.', 'Donna P.'].map(n => `<div><strong>${n}</strong><div class="stars">★★★★★</div><p>Relato curto e específico, sem promessa de cura.</p><small>47 pessoas acharam útil</small></div>`).join('')}</div>`, 'alt'),
    p('Aprofundamento', 'Como funciona, com uma fonte de autoridade.', '<h2>O que a pesquisa mostra</h2><p>Explicação em linguagem simples, com o estudo e a universidade citados na VSL.</p>'),
    p('Botão 2', 'Repete o caminho para a OTO.', cta('Quero saber como funciona', 'big'), 'center tight'),
    p('Aviso de urgência', 'Estoque ou prazo.', '<div class="warn">Atenção: a disponibilidade é limitada nesta semana.</div>', 'tight'),
    p('Botão 3', 'Última chamada.', cta('Verificar disponibilidade', 'big'), 'center tight'),
    p('Rodapé com aviso de publicidade', 'Diz que é um anúncio, com aviso da FDA.', '<p>Privacidade &nbsp;|&nbsp; Termos &nbsp;|&nbsp; Aviso Legal</p><p>PUBLICIDADE: esta página é um anúncio pago. Estas declarações não foram avaliadas pela FDA. O produto não se destina a diagnosticar, tratar, curar ou prevenir doenças.</p>', 'foot'),
  ], note: 'Se a pessoa apertar voltar, também vai para a OTO.' }),
};

const THEMES: Record<Theme, string> = {
  medico: '--c:#1261a6;--bg:#fff;--alt:#eef4fa;--ink:#16222e;--mut:#5b6b7a;--f:Arial,Helvetica,sans-serif;--h:Arial,Helvetica,sans-serif',
  bemestar: '--c:#c2552d;--bg:#fffdf9;--alt:#f8efe4;--ink:#33261f;--mut:#7b685d;--f:Georgia,serif;--h:Georgia,serif',
  noticia: '--c:#b3121d;--bg:#fff;--alt:#f3f3f3;--ink:#151515;--mut:#606060;--f:Arial,Helvetica,sans-serif;--h:Georgia,"Times New Roman",serif',
  vsl: '--c:#e07a12;--bg:#fff;--alt:#f6f6f6;--ink:#1a1a1a;--mut:#5f5f5f;--f:Arial,Helvetica,sans-serif;--h:Arial,Helvetica,sans-serif',
  laranja: '--c:#d9541e;--bg:#fff;--alt:#faf5f1;--ink:#262626;--mut:#666;--f:Georgia,serif;--h:Georgia,serif',
  vinho: '--c:#b01c38;--bg:#fff;--alt:#fbf1f3;--ink:#1c1c1c;--mut:#666;--f:Georgia,serif;--h:Georgia,serif',
  vermelho: '--c:#b80d0d;--bg:#fff;--alt:#f5f5f5;--ink:#1b1b1b;--mut:#626262;--f:Arial,Helvetica,sans-serif;--h:Georgia,"Times New Roman",serif',
  amarelo: '--c:#f7cb00;--bg:#fff;--alt:#f6f6f6;--ink:#1a1a1a;--mut:#5f5f5f;--f:Arial,Helvetica,sans-serif;--h:"Arial Black",Arial,sans-serif',
  dourado: '--c:#e8a020;--bg:#fff;--alt:#f4f5f7;--ink:#1a2940;--mut:#5b6472;--f:Arial,Helvetica,sans-serif;--h:"Arial Black",Arial,sans-serif',
  oferta: '--c:#96702f;--bg:#fff;--alt:#f4f0e6;--ink:#14264a;--mut:#5c6374;--f:Arial,Helvetica,sans-serif;--h:Georgia,serif',
};

const CSS = `*{box-sizing:border-box}[hidden]{display:none!important}html{scroll-behavior:smooth}body{margin:0;overflow-x:hidden;background:var(--bg);color:var(--ink);font:18px/1.65 var(--f)}
section{position:relative;padding:44px 24px}section>.in{max-width:760px;margin:0 auto}section.alt{background:var(--alt)}section.tight{padding-top:16px;padding-bottom:16px}section.hero{padding-top:90px}section:first-child.tight{padding-top:56px}
.chip{position:absolute;left:12px;top:8px;z-index:3;background:#5e6ad2;color:#fff;font:600 13px/1 Arial,sans-serif;padding:6px 9px;border-radius:6px}
.labels section{border-top:2px dashed #5e6ad2;padding-top:52px!important}.labels section:first-child{border-top:0}
section.on{outline:4px solid #5e6ad2;outline-offset:-4px}
h1{font:700 40px/1.2 var(--h);margin:0 0 14px}h2{font:700 28px/1.25 var(--h);margin:0 0 14px}p{margin:0 0 16px}.sub{font-size:21px;color:var(--mut);line-height:1.5}.center{text-align:center}ul{margin:0 0 16px;padding-left:24px}
.cta{display:block;width:fit-content;max-width:100%;margin:22px auto 6px;background:var(--c);color:#fff;font:700 19px/1.3 Arial,sans-serif;padding:16px 30px;border-radius:8px;text-align:center;animation:pulse 2s infinite}.cta.big{font-size:23px;padding:20px 38px}
@keyframes pulse{50%{transform:scale(1.025)}}@keyframes shake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.img{display:grid;place-items:center;height:240px;margin:0 0 20px;border-radius:8px;background:repeating-linear-gradient(135deg,#d9dee4 0 14px,#e4e8ed 14px 28px);color:#4b5661;font:600 15px Arial,sans-serif;text-align:center;padding:12px}.img.tall{height:340px}
.video{position:relative;aspect-ratio:16/9;background:#20262e;border-radius:8px;display:grid;place-items:center;margin:8px 0}.video span{position:absolute;bottom:14px;left:0;right:0;text-align:center;color:#dfe5ec;font:600 15px Arial,sans-serif}.play{width:92px;height:92px;border-radius:50%;background:var(--c);display:grid;place-items:center;animation:pulse 1.4s infinite}.play:after{content:"";border-left:30px solid #fff;border-top:19px solid transparent;border-bottom:19px solid transparent;margin-left:8px}
.head{border-bottom:1px solid #ddd;text-align:center;padding:18px}.head strong{font-size:24px;display:block}.head small,.small{color:var(--mut);font-size:15px}
.urg{color:#b3121d;font-weight:700;font-size:15px;text-align:center}.stars{color:#d18a00;letter-spacing:2px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.cards>div{background:#fff;border:1px solid #ddd;border-radius:8px;padding:18px;font-size:15px}.cards small{color:var(--mut)}
.split{display:grid;grid-template-columns:1fr 1fr;gap:28px;align-items:center}.split.rev .img{order:2}.split .cta{margin-left:0}
.foot{background:#ececec;color:#565656;text-align:center;font-size:13px;padding:28px 24px}.foot p{margin:0 0 8px}
.quiz{background:#fff;border:1px solid #d5dbe1;border-radius:10px;padding:22px;font-family:Arial,sans-serif;color:#1b2530}.quiz .count,.quiz .ask{margin:0 0 10px}.ask{font-weight:700}.bar{height:9px;background:#e6e9ed;border-radius:9px;overflow:hidden;margin-bottom:16px}.bar i{display:block;height:100%;width:0;background:#2e9e4f;transition:.4s}
.quiz label{display:flex;gap:12px;align-items:center;padding:10px;border-top:1px solid #e8ebee;font-size:16px;cursor:pointer}.quiz label span{flex:1}.quiz label:has(:checked){background:#eaf7ee}.quiz input{width:20px;height:20px;accent-color:#2e9e4f;flex:none}.quiz em{font:700 12px Arial,sans-serif;padding:4px 9px;border-radius:20px}.l1{background:#fff0b8;color:#6b5200}.l2{background:#ffdcb5;color:#803f00}.l3{background:#ffd0d0;color:#951111}
.hint,#qs{font-size:14px;text-align:center;margin:14px 0 0;color:#4d5964}
.top{background:var(--c);color:#fff;text-align:center;font-size:15px;padding:12px}.dark{background:#0f1114;color:#fff}.dark .sub,.sound{color:#c3c8ce;font-size:16px}
.com{display:flex;gap:14px;border-top:1px solid #e2e2e2;padding:18px 0;font-size:16px}.com p{margin:4px 0 0}.com small{color:var(--mut)}.av{width:46px;height:46px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;flex:none}
.reveal{display:inline-block;border:1px dashed #6b6b6b;color:#4d4d4d;border-radius:6px;padding:4px 10px;font-size:14px}.pots{display:grid;grid-template-columns:1fr 1.15fr 1fr;gap:16px;align-items:center;margin-top:18px}.pot{position:relative;border:1px solid #d2d2d2;border-radius:10px;padding:24px 10px;background:#fff}.pot.best{border:3px solid var(--c);background:#fffaf3}.badge{position:absolute;top:-15px;left:50%;transform:translateX(-50%);background:var(--c);color:#fff;font-size:13px;border-radius:20px;padding:3px 12px;white-space:nowrap}.jars{display:flex;justify-content:center;gap:4px;margin:12px 0}.jars i{width:20px;height:42px;border-radius:5px;background:linear-gradient(#444 0 9px,var(--c) 9px)}.price{font-size:38px;font-weight:700}.price small{font-size:13px;font-weight:400}.pot .cta{font-size:16px;padding:12px 16px}
.guar{display:flex;gap:20px;align-items:center}.guar>b{width:80px;height:80px;border-radius:50%;background:#23793a;color:#fff;font-size:40px;display:grid;place-items:center;flex:none}.guar h2,.guar p{margin:0 0 6px}
.bleed{padding:0}.bleed>.in{max-width:none}.portal{background:#151515;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:14px 24px}.tick{background:var(--c);color:#fff;font-size:14px;font-weight:700;padding:7px 24px;white-space:nowrap;overflow:hidden}.labels .bleed .portal{margin-top:0}
.quote{border-left:4px solid var(--c);padding-left:16px}.by{font-size:14px;color:var(--mut);border-bottom:1px solid #ddd;padding-bottom:12px}.warn{background:#fff3cd;border:2px solid #dca21a;color:#6b4e00;border-radius:8px;padding:18px;text-align:center;font-weight:700}
.sticky{display:none}html:has(.mini){overflow:hidden}
.mast{display:flex;justify-content:space-between;align-items:center;padding:16px 24px;border-bottom:1px solid #ddd;font-size:22px}.mast small{font-size:13px;color:var(--mut)}.strip{padding:9px 24px;font-size:13px;background:var(--alt)}.strip b{background:var(--c);color:#fff;padding:3px 9px;margin-right:8px}
.hl{color:var(--c)}.kick{color:var(--c);font-weight:700}.tlink{color:#1a56c4;font-weight:700;text-decoration:underline}.wide{width:100%}.box{border-left:4px solid var(--c);background:var(--alt);padding:16px 18px}.signs{margin-bottom:16px}.signs ul{margin:8px 0 0}.stat{font:700 56px/1.2 var(--h);color:var(--c);text-align:center}
.wside aside{display:none}.wside aside .img{height:110px;margin:0 0 6px;font-size:12px}.wside aside strong{display:block;font-size:14px;line-height:1.35;margin-bottom:18px}.also{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.also .img{height:130px;margin-bottom:8px}.also strong{font-size:16px;line-height:1.35;display:block}
.img.portrait{height:420px;max-width:360px;margin:0 auto 20px}.bub{background:#f0f2f5;border-radius:14px;padding:12px 16px;flex:1}.cards.two{grid-template-columns:1fr 1fr}
.navy{background:#1a2940}.pale{background:#f4f5f7;color:#4a5260}.cta.gold{color:#1a2940;box-shadow:0 5px 0 #1a2940}.cta.navy{background:#1a2940;box-shadow:0 5px 0 var(--c)}.drop+*{clear:both}.drop::first-letter{float:left;font:700 58px/.85 var(--h);margin:5px 9px 0 0}.tag{display:inline-block;background:var(--c);color:#1a2940;font-size:13px;padding:4px 10px;margin-bottom:12px}.step{display:flex;gap:14px}.step>b{width:32px;height:32px;border-radius:50%;background:var(--c);display:grid;place-items:center;flex:none}.darkbox{background:#1a2940;color:#fff;border-left:6px solid var(--c);border-radius:4px;padding:20px 24px}
.card{background:#fff;border:1px solid #ddd3bd;border-radius:18px;padding:26px;max-width:480px;margin:0 auto;box-shadow:0 8px 24px rgba(0,0,0,.07)}.opt{display:flex;justify-content:space-between;align-items:center;border:1px solid #ddd;border-radius:10px;padding:12px 16px;margin-bottom:10px}.opt i{width:18px;height:18px;border:1px solid #888;border-radius:50%}.card .bar i{display:block}.acc{display:flex;justify-content:space-between;border:1px solid var(--ink);border-radius:6px;padding:12px 14px;margin-bottom:10px;font-weight:700}.light{font-weight:400}section.widein>.in{max-width:940px}
@media(min-width:960px){.wside{display:grid;grid-template-columns:1fr 170px;gap:28px}.wside aside{display:block;padding-top:130px}section:has(.wside)>.in{max-width:940px}}
.top.preta{background:#000;color:var(--c);border-bottom:3px solid var(--c)}.pn{font-size:13px;letter-spacing:1px;color:#a5abb3}.pn b,.dark h1 em{color:var(--c)}.vert{position:relative;max-width:420px;margin:0 auto}.vert .video{aspect-ratio:4/5}.vert .video span{bottom:92px}.vert .play:after{border-left-color:#1a1a1a}.inbtn{position:absolute;left:16px;right:16px;bottom:16px}.inbtn .cta{color:#1a1a1a;font-size:16px;margin:0 auto}.sound strong{color:var(--c)}.ytop{border-top:5px solid var(--c)}.ccards .com{background:#fff;border:1px solid #ddd;border-left:4px solid var(--c);border-radius:4px;padding:18px;margin:0 0 14px}.ccards .av{color:#1a1a1a}
@media(max-width:767px){body{font-size:17px}.also,.cards.two{grid-template-columns:1fr 1fr}.cards.two{grid-template-columns:1fr}.stat{font-size:46px}.mast,.strip{padding-left:18px;padding-right:18px}h1{font-size:29px}h2{font-size:24px}.sub{font-size:18px}section{padding:34px 18px}.cards,.split,.pots{grid-template-columns:1fr}.split.rev .img{order:0}.split .cta{margin-left:auto}.pot6{order:1}.pot3{order:2}.pot2{order:3}.pots{gap:24px}.cta.big{font-size:20px;padding:18px 24px}.img{height:200px}.img.tall{height:220px}.portal{padding:12px 16px;font-size:15px}
.sticky.show{display:block;position:fixed;bottom:0;left:0;right:0;z-index:9;background:#fff;padding:10px 14px;border-top:1px solid #ccc}.sticky .cta{width:100%;margin:0}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;scroll-behavior:auto!important}}`;

// Teste de sintomas (pontos e estados do modelo), botão fixo do celular e "ir até a parte".
const JS = `(function(){var $=function(i){return document.getElementById(i)},b=document.querySelectorAll('[data-w]');
var S=[[1,'#64788c','Esses sintomas podem ser um alerta: veja a solução','',''],[4,'#d9730d','Seu corpo pede socorro: descubra a causa','Ignorar pode piorar.','pulse 1.6s infinite'],[8,'#d32020','⚠ Seu quadro é preocupante: veja agora','Frase de prova social: muitas pessoas com esse perfil já assistiram.','shake .5s infinite'],[13,'#8e0f0f','⚠ Situação crítica: você precisa ver isto','Esse nível de sintomas pode indicar um problema mais sério.','pulse .8s infinite']];
function up(){var n=0,s=0;b.forEach(function(x){if(x.checked){n++;s+=+x.dataset.w}});$('qn').textContent=n;$('qb').style.width=n/12*100+'%';var st=null;S.forEach(function(x){if(s>=x[0])st=x});$('qc').hidden=!st;$('qh').hidden=!!st;$('qb').style.background=s>=8?'#d32020':s>=4?'#d9730d':s>0?'#e0b400':'#2e9e4f';if(st){$('qt').style.background=st[1];$('qt').textContent=st[2];$('qt').style.animation=st[4]||'none';$('qs').textContent=n+(n>1?' sintomas marcados. ':' sintoma marcado. ')+st[3]}}
b.forEach(function(x){x.addEventListener('change',up)});
var k=document.querySelector('.sticky'),f=document.querySelector('section');if(k)addEventListener('scroll',function(){k.classList.toggle('show',scrollY>f.offsetHeight*.8)});
addEventListener('message',function(e){if(e.source!==parent||!e.data||typeof e.data.part!=='number')return;document.querySelectorAll('section').forEach(function(s,i){var on=i===e.data.part;s.classList.toggle('on',on);if(on)s.scrollIntoView({block:'start'})})})})()`;

/** HTML do exemplo. Com `labels`, cada parte leva o número e o nome dela. */
export function exampleHtml(ex: Example, labels: boolean) {
  const body = ex.parts.map((x, i) => `<section class="${x.cls || ''}">${labels ? `<b class="chip">${i + 1}. ${x.title}</b>` : ''}<div class="in">${x.html}</div></section>`).join('');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{${THEMES[ex.theme]}}${CSS}</style></head><body class="${labels ? 'labels' : 'mini'}">${body}${ex.sticky ? `<div class="sticky">${cta('Descubra a verdade')}</div>` : ''}${labels ? `<script>${JS}</script>` : ''}</body></html>`;
}
