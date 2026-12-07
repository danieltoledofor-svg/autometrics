---
name: vsl-page-creator
description: >
  Cria páginas VSL (Video Sales Letter) completas em HTML para campanhas de saúde no mercado americano.
  Use esta skill sempre que o usuário mencionar "página VSL", "VSL page", "landing page de vídeo", "página de vídeo de vendas",
  ou pedir para criar/montar/gerar uma página com player de vídeo para afiliado de saúde.
  Também ativa quando o usuário enviar transcrição de VSL, script embed Vturb, ou copy para montar em HTML.
  A skill é modular: Claude pergunta os blocos e o modo de CTA antes de gerar o HTML final.
  Obrigatoriamente integra a lógica do master-copywriter para geração de hooks e headlines.
  Inclui sistema completo de retenção: back-redirect para Advertorial + exit-intent após pitch.
---

# SKILL: VSL PAGE CREATOR

## OBJETIVO
Gerar páginas VSL completas em HTML, responsivas, prontas para tráfego pago, com congruência total à bridge page de origem. A página VSL é um ambiente de imersão no vídeo — o visitante não deve perceber que será feita uma oferta até o momento do pitch. Nenhuma informação de venda, produto, garantia ou menu deve aparecer antes do pitch.

A página inclui obrigatoriamente o **Sistema de Retenção em 3 camadas**:
1. Back-redirect (botão voltar) → Advertorial
2. Exit-intent (mouse leave no desktop) → Advertorial (janela configurável)
3. Propagação de UTMs entre todas as páginas do funil

---

## PRINCÍPIOS INEGOCIÁVEIS DE DESIGN

Estas regras se aplicam a TODA página gerada — sem exceção:

1. **Zero menus de navegação** — não existe nav, header com links, nem qualquer elemento de navegação. Apenas logo/nome do portal em texto simples.
2. **Zero copy de venda antes do pitch** — nenhuma menção a produto, preço, garantia, ingredientes ou benefícios do suplemento antes do bloco `.esconder` ser revelado.
3. **Zero emojis** — a página não usa emojis em nenhum lugar: nem headlines, nem bullets, nem comentários, nem barra de atenção.
4. **Imagens via URL externa** — logos, avatares e imagens decorativas são carregados de CDNs públicos. Nunca usar placeholders vazios.
5. **Congruência de cores** — a paleta da VSL page espelha a paleta da bridge page fornecida.
6. **Comentários sem emojis, realistas e específicos** — detalhes pessoais concretos, sem exagero, calibrados ao avatar do nicho.

---

## FLUXO OBRIGATÓRIO

### ETAPA 1 — COLETA DE INSUMOS

Verificar antes de qualquer geração:

**Obrigatórios:**
- [ ] Nicho / condição de saúde
- [ ] Script embed completo do Vturb (usuário cola o código gerado na plataforma)
- [ ] Nome do portal — se não fornecido, Claude sugere um alinhado ao nicho
- [ ] Bridge page fornecida — Claude extrai cores, personagem e hook final
- [ ] Transcrição da VSL — usada para extrair mecanismo nomeado, personagem, promessa, tom emocional, linguagem dos comentários e subtítulo da página
- [ ] **URL do Advertorial** (página de destino do back-redirect e exit-intent)

> **Regra de solicitação ativa:** Se a transcrição não foi fornecida, Claude DEVE pedi-la explicitamente antes de avançar para a Etapa 2. Claude não deve presumir os elementos da VSL a partir da bridge page.

**Opcionais:**
- [ ] Comentários/depoimentos reais do produtor para calibrar linguagem dos testimonials

---

### ETAPA 2 — ESCOLHA DO MODO DE CTA

Claude pergunta ao usuário:

**MODO A — DTC (CTA dentro do Vturb)**
O botão de compra está configurado dentro do player Vturb e aparece no pitch automaticamente. A página não contém pricing externo.
- Insumos adicionais: nenhum (além da URL do Advertorial para o sistema de retenção)
- Estrutura: `barra de atenção → headline → player → lembrete de som → comentários → footer`

**MODO B — Pricing na página (potes com links externos)**
Os potes ficam na página HTML, ocultos com `.esconder`, revelados no pitch com scroll automático.
- Insumos adicionais que Claude deve solicitar:
  1. **URL da página do produtor** — Claude faz web_fetch para extrair imagens dos potes, nome do produto e preços reais
  2. **Links de checkout de cada pote (BuyGoods)** — URLs completas incluindo parâmetros de afiliado
  3. **Tempo do pitch em minutos:segundos** (ex: "44:50") — Claude converte para segundos automaticamente

**Em ambos os modos**, Claude deve solicitar:
- [ ] **URL do Advertorial** — para onde o back-redirect e o exit-intent vão apontar
- [ ] **Janela de tempo do sistema de retenção** — minuto de início e minuto de fim (ex: arma aos 5min, desarma aos 20min). Se o usuário quiser que ative junto com o reveal do pitch, Claude usa o mesmo `delaySeconds`.

---

### ETAPA 3 — CONGRUÊNCIA + HOOKS

**Consultar `/mnt/skills/user/master-copywriter/SKILL.md` obrigatoriamente.**

#### 3.1 — Extração das cores da bridge page
Identificar e mapear:
- Cor primária (botões, destaques)
- Cor de fundo principal
- Cor de texto
- Cor de acento (alertas, urgência)

#### 3.2 — Os 5 elementos de congruência

| Elemento | O que extrair | Exemplo |
|---|---|---|
| Mecanismo nomeado | Conceito central com nome próprio | "neurosludge" |
| Personagem | Protagonista da história | "Dr. Robert Anderson" |
| Promessa específica | Resultado com número ou prazo | "crystal-clear memory in 21 days" |
| Inimigo | Vilão da narrativa | "Big Pharma / mycotoxins" |
| Origem do segredo | Fonte da solução | "Arctic village / Elena from Estonia" |

Claude lista os 5 elementos explicitamente antes dos hooks.

#### 3.3 — Regra de Ouro

> A headline da VSL page é a continuação direta do gancho final da bridge — não um reinício. Mesmo mecanismo, mesmo personagem, mesmo tom emocional.

#### 3.4 — Os 3 hooks (com tradução PT-BR)

**Variação A — Cliffhanger / Continuação:**
> "[Personagem] Found [X]. What He Discovered About [mecanismo] — And the [origem] That [promessa] — Is In This Video."

**Variação B — Número + Prazo + Resultado:**
> "More than [X] Americans are [resultado] in just [Y] days using this [mecanismo]."

**Variação C — Segredo / Inimigo Comum:**
> "[Personagem] Exposes [inimigo]'s Biggest Lie — And the [origem] That Actually [promessa]."

---

### ETAPA 4 — GERAÇÃO DO HTML

#### 4.1 — Extração da página do produtor (Modo B)
Claude usa `web_fetch` na URL fornecida para extrair nome exato do produto, URLs das imagens dos potes, preços e nomes das opções.

#### 4.2 — Regras de geração
- HTML único, auto-contido
- Fonte: Inter via Google Fonts
- Paleta extraída da bridge page
- Embed Vturb colado exatamente como fornecido — sem reescrever
- Sem menus de navegação
- Sem emojis em qualquer lugar
- Sem copy de venda antes do `.esconder`
- Avatares de comentários: `https://ui-avatars.com/api/?name=NOME&background=HEX&color=fff&size=80`
- Mobile-first, breakpoint principal em 768px

#### 4.2.1 — Hierarquia visual: o vídeo é o herói da página

**Tamanho e proporção:**
- Container do player: `max-width: 760px` para vídeo horizontal, `max-width: 420px` para vídeo vertical
- Em mobile: player ocupa 100% da largura da viewport, borda a borda, sem padding lateral

**CSS obrigatório para responsividade do player:**
```css
.player-container {
  width: 100%;
  max-width: 760px; /* 420px se vídeo vertical */
  margin: 0 auto;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 16px 48px rgba(0,0,0,0.30);
}
@media (max-width: 768px) {
  .player-container {
    max-width: 100%;
    border-radius: 0;
    box-shadow: none;
  }
  .vsl-wrapper {
    padding-left: 0 !important;
    padding-right: 0 !important;
  }
}
```

**Hierarquia tipográfica:**
- Headline: `font-size: clamp(17px, 3vw, 26px)`
- Subtítulo: `font-size: 13px`, `color: var(--text-muted)`, sem decoração
- Fundo do container: escuro (`#0d0d0d` ou `var(--navy)`) para o player "flutuar"

#### 4.3 — Lógica de reveal do Modo B

```javascript
// Pitch time configurado pelo usuário (em segundos)
var delaySeconds = [PITCH_TIME_SEGUNDOS]; // ex: 2690 para 44min50s

// Reveal via API do Vturb
var player = document.querySelector("vturb-smartplayer");
if (player) {
  player.addEventListener("player:ready", function() {
    player.displayHiddenElements(delaySeconds, [".esconder"], { persist: true });
  });
}

// Scroll automático quando o bloco se tornar visível
document.addEventListener("DOMContentLoaded", function() {
  var attempts = 0;
  var monitor = setInterval(function() {
    var el = document.getElementById('sales-content');
    if (el && window.getComputedStyle(el).display !== 'none') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      clearInterval(monitor);
    }
    if (++attempts > 14400) clearInterval(monitor);
  }, 500);
});
```

---

#### 4.4 — SISTEMA DE RETENÇÃO (OBRIGATÓRIO EM TODA VSL PAGE)

Este bloco de script deve ser incluído em TODA página VSL gerada, imediatamente antes do `</body>`.

Claude substitui os placeholders antes de gerar:
- `[URL_ADVERTORIAL]` → URL da página do Advertorial (back-redirect)
- `[INICIO_MINUTO]` / `[INICIO_SEGUNDO]` → quando o sistema arma (ex: 5, 0)
- `[FIM_MINUTO]` / `[FIM_SEGUNDO]` → quando o sistema desarma (ex: 20, 0)

Se o usuário escolher ativar junto com o reveal do pitch, usar:
- `[INICIO_MINUTO]` = minutos equivalentes ao `delaySeconds` (ex: 44)
- `[FIM_MINUTO]` = `[INICIO_MINUTO]` + 30 (janela de 30 minutos após o pitch)

```html
<!-- ============================================================
     SISTEMA DE RETENÇÃO — Back-redirect + Exit-intent
     Destino: [URL_ADVERTORIAL]
     Janela ativa: [INICIO_MINUTO]min[INICIO_SEGUNDO]s até [FIM_MINUTO]min[FIM_SEGUNDO]s
     ============================================================ -->
<script>
(function() {
  // --- CONFIGURAÇÃO ---
  var urlDestino = '[URL_ADVERTORIAL]';

  var inicioMs = (([INICIO_MINUTO] * 60) + [INICIO_SEGUNDO]) * 1000;
  var fimMs    = (([FIM_MINUTO]   * 60) + [FIM_SEGUNDO])    * 1000;

  var sistemaArmado   = false;
  var jaRedirecionou  = false;

  function realizarRedirect() {
    if (jaRedirecionou) return;
    jaRedirecionou = true;
    // Propaga UTMs da URL atual para o destino
    try {
      var dest = new URL(urlDestino);
      var atual = new URL(window.location.href);
      atual.searchParams.forEach(function(val, key) {
        if (!dest.searchParams.has(key)) dest.searchParams.set(key, val);
      });
      window.location.href = dest.toString();
    } catch(e) {
      window.location.href = urlDestino;
    }
  }

  // Arma o sistema no tempo de início
  setTimeout(function() {
    if (performance.now() > fimMs) return;
    sistemaArmado = true;
    history.pushState({ page: 'vsl' }, document.title, location.href);
    history.pushState({ page: 'vsl' }, document.title, location.href);
  }, inicioMs);

  // Desarma no tempo final
  setTimeout(function() {
    sistemaArmado = false;
  }, fimMs);

  // GATILHO A: Botão voltar (mobile + desktop)
  window.addEventListener('popstate', function() {
    if (sistemaArmado && !jaRedirecionou) realizarRedirect();
  });

  // GATILHO B: Mouse saindo pelo topo (desktop)
  document.addEventListener('mouseleave', function(e) {
    if (sistemaArmado && !jaRedirecionou && e.clientY < 10) realizarRedirect();
  });

})();
</script>

<!-- UTM PROPAGATION — Repassa UTMs para todos os links de saída -->
<script>
(function() {
  function propagarUTMs() {
    var search = window.location.search;
    if (!search || search.length < 2) return;
    var utms = new URLSearchParams(search);
    document.querySelectorAll('a[href]').forEach(function(a) {
      try {
        var dest = new URL(a.getAttribute('href'), window.location.origin);
        // Não propagar para links de email, tel ou âncoras
        if (!dest.hostname) return;
        utms.forEach(function(val, key) {
          if (!dest.searchParams.has(key)) dest.searchParams.set(key, val);
        });
        a.href = dest.toString();
      } catch(e) {}
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', propagarUTMs);
  } else {
    propagarUTMs();
  }
})();
</script>
```

**Notas de implementação:**
- O `history.pushState` duplo cria dois estados no histórico — o primeiro `popstate` "consome" um estado, o segundo aciona o redirect. Isso impede que o usuário saia com um único toque no botão voltar.
- O exit-intent (mouse leave) só dispara quando `e.clientY < 10` — saída pelo topo da janela, evitando falsos positivos ao mover o mouse lateralmente.
- A propagação de UTMs é passiva — não sobrescreve parâmetros já presentes no link de destino.
- Em Modo A (CTA dentro do Vturb), o sistema de retenção é idêntico.

---

#### 4.5 — Estrutura HTML por modo

**Modo A:**
```
<head> Google Fonts + Vturb preload + CSS inline </head>
<body>
  <div class="top-bar">        Barra de atenção — sem emojis
  <section class="vsl-wrap">
    <h1>                       Headline escolhida
    <p class="sub">            Subtítulo (opcional)
    [EMBED VTURB exato]
    <p class="sound-note">     "Make sure your sound is turned ON."
  </section>
  <section class="comments">   Sempre visível — sem emojis
  <footer>                     Disclaimers legais

  <!-- Scripts de reveal (Modo A não usa .esconder de pricing) -->
  <script> Sistema de retenção (back-redirect + exit-intent) </script>
  <script> UTM Propagation </script>
</body>
```

**Modo B:**
```
<head> Google Fonts + Vturb preload + CSS inline </head>
<body>
  <div class="top-bar">
  <section class="vsl-wrap">
    <h1>
    [EMBED VTURB exato]
    <p class="sound-note">
  </section>

  <div class="esconder" id="sales-content">    OCULTO até pitch
    <section class="pricing">   Cards com imagens reais + links BuyGoods
    <section class="guarantee">
  </div>

  <section class="comments">   SEMPRE visível — fora do esconder
  <footer>

  <script> Reveal Vturb + Scroll automático </script>
  <script> Sistema de retenção (back-redirect + exit-intent) </script>
  <script> UTM Propagation </script>
</body>
```

**Regra crítica:** Os comentários ficam SEMPRE fora do `.esconder`. Funcionam como prova social passiva enquanto o vídeo toca, sem revelar que existe um produto sendo vendido.

---

## PRICING CARDS — HIERARQUIA E ORDEM

### Estrutura obrigatória dos cards — link só no botão

**NUNCA envolver o card inteiro em uma tag `<a>`.**

```html
<div class="pricing-card card-Xb">
  <!-- conteúdo do card -->
  <a href="[CHECKOUT_URL_BUYGOODS]" class="card-cta" target="_blank" rel="noopener">Buy Now</a>
</div>
```

O link fica **apenas no botão CTA**, com `text-decoration: none` no CSS.

### Destaque do card principal (6 potes / Best Value)
- `border: 3px solid var(--primary)`
- Badge "BEST VALUE" com `position: absolute; top: -14px`
- Fundo levemente diferenciado
- Preço em `font-size: 64px`
- `transform: translateY(-4px)`

### Ordem dos cards

**HTML:** `2 potes → 6 potes → 3 potes`

**Mobile (CSS `order`):**
```css
@media (max-width: 768px) {
  .card-6b { order: 1; }
  .card-3b { order: 2; }
  .card-2b { order: 3; }
}
```

---

## PADRAO DE COMENTARIOS

- Nenhum emoji
- Tom realista e específico
- Detalhes concretos: nome de familiar, situação, resultado mensurável
- Nomes americanos
- Cidades reais: FL, TX, NC, OH, GA, AZ, NJ, SC, TN

```html
<div class="comment-card">
  <div class="comment-header">
    <img src="https://ui-avatars.com/api/?name=NOME&background=HEX&color=fff&size=80"
         alt="NOME" class="comment-avatar">
    <div class="comment-meta">
      <strong class="comment-name">Nome S.</strong>
      <span class="comment-location">Cidade, ST</span>
      <div class="comment-stars">★★★★★</div>
    </div>
  </div>
  <p class="comment-title"><strong>Título específico e emocional, sem emoji</strong></p>
  <p class="comment-body">Texto do depoimento em 3 a 5 frases, realista, sem emojis.</p>
  <small class="comment-helpful">NN people found this helpful</small>
</div>
```

---

## CHECKLIST PRE-ENTREGA

**Insumos:**
- [ ] Transcrição da VSL recebida e usada para extrair mecanismo, personagem, promessa e tom
- [ ] URL do Advertorial coletada
- [ ] Janela de tempo do sistema de retenção definida

**Técnico:**
- [ ] Embed Vturb colado exatamente como fornecido
- [ ] Modo A: sem `.esconder` de pricing / Modo B: `.esconder` + reveal script + scroll automático
- [ ] Modo B: pitch time convertido de min:seg para segundos
- [ ] Modo B: imagens dos potes com URLs reais
- [ ] Sistema de retenção: back-redirect + exit-intent presentes com URL correta
- [ ] UTM Propagation incluído
- [ ] Avatares via ui-avatars.com com cor primária da paleta

**Visual e Copy:**
- [ ] Zero emojis na página inteira
- [ ] Zero menus ou links de navegação
- [ ] Zero copy de venda antes do `.esconder`
- [ ] Paleta espelha a bridge page
- [ ] Headline continua o hook final da bridge

**Congruência:**
- [ ] Mecanismo nomeado igual ao da bridge
- [ ] Personagem mencionado acima do player
- [ ] Tom emocional consistente bridge → VSL
- [ ] Comentários reforçam a promessa da VSL sem mencionar o produto

---

## COMPLIANCE — MERCADO AMERICANO

- Proibido: "cures", "treats", "prevents", "reverses" como disease claims
- Permitido: "supports", "helps maintain", "promotes healthy [X]"
- Footer obrigatório: "These statements have not been evaluated by the Food and Drug Administration. This product is not intended to diagnose, treat, cure or prevent any disease."
- Comentários: linguagem realista, sem claims clínicos

---

## FLUXO DO FUNIL — CONTEXTO DAS 3 PÁGINAS

```
Anúncio (Facebook/Google)
    ↓
VSL Page  ←─ esta skill
    │
    ├── CTA no pitch ──────────────────────────→ OTO Page (/oto-page-creator)
    │
    └── Botão voltar / exit-intent ───────────→ Advertorial (/advertorial-backredirect)
                                                      │
                                                      ├── CTA do Advertorial ──→ OTO Page
                                                      └── Botão voltar ─────────→ OTO Page
```

Skills relacionadas:
- `/advertorial-backredirect` — gera o Advertorial com back-redirect para OTO
- `/oto-page-creator` — gera a página final com os 3 kits e exit-intent modal
