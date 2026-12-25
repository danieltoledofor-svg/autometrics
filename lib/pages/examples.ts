/**
 * Exemplos visuais dos modelos padrão da aba Páginas: uma página montada parte
 * por parte, na ordem que as instruções de cada modelo (lib/pages/seeds/*.md)
 * mandam. Servem só para escolher o modelo; a IA não lê nada daqui.
 *
 * Se a estrutura de um modelo mudar em seeds/, mude aqui também.
 */

export interface Part { title: string; about: string; html: string; cls?: string }
export interface Example { note?: string; variants?: { key: string; label: string }[]; parts: Part[]; theme: Theme; sticky?: boolean }
type Theme = 'medico' | 'bemestar' | 'noticia' | 'vsl';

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

export const EXAMPLES: Record<string, (variant?: string) => Example> = {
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

  'bridge-hook-subheadline': () => ({ theme: 'noticia', parts: [
    p('Gancho', 'Até 15 palavras, com nome específico da VSL e as palavras da campanha.', `<h1>${HOOK}</h1>`, 'center hero'),
    p('Subtítulo', 'Até 25 palavras. Expande o gancho e cria mistério.', `<p class="sub">${SUB}</p>`, 'center tight'),
    p('Botão', 'Até 10 palavras, com curiosidade e sem falar em compra.', cta('Assista ao aviso do Dr. [Nome]', 'big'), 'center'),
    footer,
  ], note: 'É a página mais curta: cabe quase toda na primeira tela.' }),

  'bridge-conscientizacao': () => ({ theme: 'bemestar', parts: [
    p('Título na dor', 'Até 10 palavras. A pessoa se reconhece na hora.', '<h1>Se você esquece onde deixou as chaves, leia isto</h1>', 'tight'),
    p('Acolhimento', 'Mostra que a pessoa não está sozinha.', '<p>Se isso está acontecendo com você, saiba que não está sozinho. E não é “só a idade”. Também não é culpa sua.</p>', 'tight'),
    p('Lista de sinais', 'Perguntas em ritmo de lista, com palavras do dia a dia.', '<p>Você entra no quarto e esquece por quê? Lê o mesmo parágrafo três vezes? O nome de um amigo antigo some na hora de falar?</p>', 'tight'),
    p('Identificação', 'Muita gente passa pelo mesmo.', '<p>Você não está imaginando. Milhões de pessoas passam por isso em silêncio. Muitas ouvem que é normal e voltam para casa sem resposta.</p>', 'tight'),
    p('Urgência', 'O que acontece se a pessoa ignorar.', '<p>Só que esses sinais não param sozinhos. Começa com as chaves. Depois são os remédios. Depois, os rostos de quem você ama.</p>', 'tight'),
    p('Botão', 'De 5 a 8 palavras, só no final.', cta('Descubra por que isso acontece', 'big'), 'center'),
    footer,
  ], note: 'Página só de texto, curta, com um único botão no final.' }),

  'bridge-mecanismo-oculto': () => ({ theme: 'medico', parts: [
    p('Título na dor', 'Até 10 palavras, com foco na perda.', '<h1>Por que pessoas saudáveis estão perdendo a memória</h1>', 'tight'),
    p('Revelação do problema', 'Descoberta com universidade, cientista e o nome do problema.', '<p>O Dr. [Nome], da [Universidade], deu nome ao que chamou de <strong>“[nome do problema na VSL]”</strong>: o culpado por trás de casos que ninguém explicava.</p>', 'tight'),
    p('A razão, sem detalhes', 'Diz a causa, mas não explica como funciona.', '<p>Ele começa com algo escondido em alimentos comuns, que você talvez coma todos os dias. Mas o que acontece depois disso é a parte perturbadora.</p>', 'tight'),
    p('Consequências', 'O que acontece quando nada é feito.', '<p>Aos poucos, o rosto dos netos fica distante. Você não lembra se tomou o remédio. Quem mais te ama vira quase um estranho.</p>', 'tight'),
    p('Quebra de crença', 'Derruba o que a pessoa acreditava e aponta para o vídeo.', '<p><strong>Não é a idade. Não é genética.</strong> A equipe mostrou quais alimentos estão envolvidos, e a pesquisa completa está no vídeo.</p>', 'tight'),
    p('Botão', 'De 5 a 8 palavras, só no final.', cta('Assista à descoberta completa', 'big'), 'center'),
    footer,
  ], note: 'Mesmo tamanho da Conscientização. A diferença é o foco: aqui é a causa do problema; lá, os sinais que a pessoa sente.' }),

  'bridge-storytelling': () => ({ theme: 'bemestar', parts: [
    p('Título emocional', 'Até 12 palavras.', '<h1>O dia em que Margaret não reconheceu a própria filha</h1>', 'tight'),
    p('Ato 1: sofrimento', 'Personagem com nome e idade, no pior momento. Cerca de 40% do texto.', `${story}<p>Ela tentou palavras cruzadas, dieta, caminhada. Começou a evitar os netos para não ver a dúvida nos olhos deles.</p>`, 'tight'),
    p('Ato 2: revelação', 'A virada, sem contar o que foi descoberto.', turn, 'tight'),
    p('Ato 3: esperança', 'Mostra que algo mudou e para antes do final.', hope, 'tight'),
    p('Botão', 'Único caminho para saber o fim da história.', cta('Assista à história completa de Margaret', 'big'), 'center'),
    footer,
  ], note: 'Uma história corrida, de até 200 palavras, com um único botão.' }),

  'bridge-lista-sintomas': () => ({ theme: 'medico', parts: [
    p('Contador, sintomas e botão', 'Barra de progresso, 12 sintomas em 3 níveis e o botão, que muda de cor e de texto conforme a pontuação.', `<h2>Quantos destes sinais você reconhece?</h2>${quiz}`, 'alt'),
    footer,
  ], note: 'A página é praticamente só o teste. Marque os sintomas no exemplo para ver o botão mudar.' }),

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
@media(max-width:767px){body{font-size:17px}h1{font-size:29px}h2{font-size:24px}.sub{font-size:18px}section{padding:34px 18px}.cards,.split,.pots{grid-template-columns:1fr}.split.rev .img{order:0}.split .cta{margin-left:auto}.pot6{order:1}.pot3{order:2}.pot2{order:3}.pots{gap:24px}.cta.big{font-size:20px;padding:18px 24px}.img{height:200px}.img.tall{height:220px}.portal{padding:12px 16px;font-size:15px}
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
