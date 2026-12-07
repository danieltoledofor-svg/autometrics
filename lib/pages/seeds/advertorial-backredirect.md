---
name: advertorial-backredirect
description: >
  Gera páginas de Advertorial HTML completas para uso como destino do back-redirect da VSL page.
  Use esta skill quando o usuário mencionar "advertorial", "página de artigo", "native article",
  "página do back-redirect", "página que aparece quando o lead aperta voltar na VSL" ou
  pedir para criar a segunda página do funil de retenção.
  O Advertorial tem estrutura de artigo jornalístico falso (native ad), copy emocional baseado na
  transcrição da VSL, e seu próprio sistema de back-redirect apontando para a OTO page.
  Requer: transcrição da VSL (mesma usada na VSL page) + URL da OTO page.
---

# SKILL: ADVERTORIAL BACKREDIRECT

## PAPEL NO FUNIL

O Advertorial é a segunda página do funil de retenção. O lead chega aqui quando aperta o botão voltar (ou aciona o exit-intent) na VSL page. Ele NÃO assistiu o pitch ou saiu antes — está frio. O Advertorial tem uma missão: **reaquecer o interesse com um novo ângulo, depois levá-lo à OTO page**.

```
VSL Page → (back-redirect) → ADVERTORIAL ← esta skill
                                   │
                                   ├── CTA principal ─────────→ OTO Page
                                   └── Botão voltar ───────────→ OTO Page
```

---

## OBJETIVO DA PÁGINA

1. Capturar a atenção com formato jornalístico — parece uma notícia real
2. Reintroduzir o mecanismo com um ângulo diferente da VSL (não repetir o mesmo pitch)
3. Usar prova social de celebridades ou autoridade médica como âncora de credibilidade
4. Conduzir ao CTA principal que leva à OTO page
5. Ativar o back-redirect próprio que também leva à OTO page caso o lead tente sair

---

## FLUXO OBRIGATÓRIO

### ETAPA 1 — COLETA DE INSUMOS

**Obrigatórios:**
- [ ] Transcrição da VSL (mesmo arquivo usado na VSL page)
- [ ] URL da OTO page (destino de todos os CTAs e do back-redirect)
- [ ] Nome do portal/blog fictício (ex: "Health Daily Post", "Wellness Insider")
- [ ] Avatar do produto (nicho, gênero, faixa etária do comprador ideal)

> Se a transcrição não for fornecida, Claude solicita antes de avançar. O Advertorial deve manter congruência com a VSL — mesmo mecanismo, mesmo inimigo, mesmo tom.

**Opcionais:**
- [ ] Nome de celebridade a usar como âncora (se não fornecido, Claude sugere 2 opções adequadas ao nicho — sem usar nomes reais sem aprovação)
- [ ] Nome do médico/especialista fictício do Advertorial

---

### ETAPA 2 — EXTRAÇÃO DE CONGRUÊNCIA DA TRANSCRIÇÃO

Claude lê a transcrição e extrai os mesmos 5 elementos da VSL page:

| Elemento | Extraído da VSL | Ângulo do Advertorial |
|---|---|---|
| Mecanismo nomeado | Igual à VSL | Apresentado como "descoberta recente" |
| Personagem/autoridade | Médico da VSL ou novo especialista | Citado como fonte da descoberta |
| Promessa | Mesma da VSL | Reformulada com número diferente |
| Inimigo | Mesmo da VSL | Destacado mais no início para criar urgência |
| Origem do segredo | Mesmo da VSL | Pode ter detalhe novo (país, estudo, ano) |

**Regra de ouro:** O Advertorial não é uma repetição da VSL. É um novo ângulo que converge para a mesma solução. Se a VSL usou um médico como personagem, o Advertorial pode usar uma celebridade. Se a VSL teve tom científico, o Advertorial pode ter tom de confissão/revelação.

---

### ETAPA 3 — GERAÇÃO DO HTML

#### 3.1 — Estrutura obrigatória do Advertorial

```
1. BARRA SUPERIOR — nome do portal + data de atualização
2. MANCHETE (H1) — formato notícia + número + celebridade ou autoridade
3. SUBTÍTULO — amplia a manchete com contexto emocional
4. BYLINE — "By [Nome Jornalista], [Data] — Updated [X] hours ago"
5. LEAD (1º parágrafo) — fato chocante, número ou cena concreta
6. CONTEXTUALIZAÇÃO — o problema de fundo (avalanche de leads, crise de saúde)
7. REVELAÇÃO — o mecanismo (sem entregar tudo — curiosidade aberta)
8. CTA PRIMÁRIO — botão para OTO page
9. PROVA SOCIAL / DEPOIMENTOS — 3 depoimentos curtos em formato Amazon-style
10. APROFUNDAMENTO — como o mecanismo funciona (pseudociência credível)
11. CTA SECUNDÁRIO — repetição do botão
12. AVISO DE URGÊNCIA — escassez de estoque ou remoção do vídeo
13. CTA FINAL
14. FOOTER — disclaimer, privacidade, copyright
```

#### 3.2 — Padrões de headline por nicho

**Emagrecimento:**
> "WARNING: [Celebridade] Reveals the [Ingrediente] Trick That She and Other Celebrities Are Using to Lose [Número] Pounds [Prazo]"

**Cognição/Memória:**
> "Scientists Discover Why Americans Over 50 Are Losing Their Memory Faster — And the [Mecanismo] That's Helping [Número] People Recover It"

**Articulações/Dor:**
> "Rheumatologists Are Stunned: [Número] Patients Reversed [Condição] Using This [Origem] Compound"

**Fórmula geral do Advertorial:**
```
[ALERTA/WARNING]: [Celebridade OU Autoridade] Revela o [Mecanismo] Que [Número] [Avatar] Estão Usando Para [Promessa] — [Prazo]
```

#### 3.3 — CSS e design

```css
/* Paleta base do Advertorial — espelhar bridge/VSL */
:root {
  --primary:    [COR_PRIMARIA];   /* extraída da VSL page */
  --bg:         #ffffff;
  --text:       #1a1a1a;
  --text-muted: #666666;
  --accent:     #cc0000;          /* vermelho para alertas */
  --border:     #e0e0e0;
}

/* Portal header */
.portal-header {
  background: var(--primary);
  color: #fff;
  padding: 10px 16px;
  font-family: 'Inter', sans-serif;
  font-size: 13px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

/* Ticker / marquee */
.news-ticker {
  background: #cc0000;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  padding: 6px 0;
  overflow: hidden;
  white-space: nowrap;
}
.news-ticker span {
  display: inline-block;
  animation: ticker 20s linear infinite;
}
@keyframes ticker {
  0%   { transform: translateX(100vw); }
  100% { transform: translateX(-100%); }
}

/* Corpo do artigo */
.article-body {
  max-width: 720px;
  margin: 0 auto;
  padding: 24px 16px;
  font-family: 'Inter', sans-serif;
  font-size: 17px;
  line-height: 1.75;
  color: var(--text);
}

.article-headline {
  font-size: clamp(22px, 4vw, 36px);
  font-weight: 800;
  line-height: 1.2;
  margin-bottom: 12px;
  color: var(--text);
}

.article-sub {
  font-size: 18px;
  font-weight: 400;
  color: var(--text-muted);
  border-left: 4px solid var(--primary);
  padding-left: 14px;
  margin-bottom: 20px;
}

.byline {
  font-size: 13px;
  color: var(--text-muted);
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
}

/* CTA Button */
.cta-button {
  display: block;
  width: 100%;
  max-width: 480px;
  margin: 28px auto;
  padding: 18px 24px;
  background: var(--primary);
  color: #fff;
  font-family: 'Inter', sans-serif;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
  text-decoration: none;
  border-radius: 6px;
  border: none;
  cursor: pointer;
  animation: pulse-cta 2s ease-in-out infinite;
}
@keyframes pulse-cta {
  0%, 100% { transform: scale(1); box-shadow: 0 4px 16px rgba(0,0,0,0.2); }
  50%       { transform: scale(1.02); box-shadow: 0 8px 28px rgba(0,0,0,0.3); }
}

.cta-urgency {
  text-align: center;
  font-size: 13px;
  color: #cc0000;
  font-weight: 600;
  margin-top: -18px;
  margin-bottom: 24px;
}

/* Depoimentos Amazon-style */
.testimonial-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 20px;
  margin: 32px 0;
}

.testimonial-card {
  background: #f9f9f9;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 20px;
}

.testimonial-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.testimonial-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  object-fit: cover;
}

.testimonial-name { font-weight: 700; font-size: 15px; }
.testimonial-location { font-size: 12px; color: var(--text-muted); }
.testimonial-stars { color: #f4a900; font-size: 14px; }
.testimonial-title { font-weight: 700; font-size: 15px; margin-bottom: 8px; }
.testimonial-body { font-size: 14px; line-height: 1.6; }
.testimonial-helpful { font-size: 12px; color: var(--text-muted); margin-top: 10px; display: block; }

/* Urgency box */
.urgency-box {
  background: #fff3cd;
  border: 2px solid #e6a817;
  border-radius: 6px;
  padding: 16px 20px;
  margin: 24px 0;
  font-size: 14px;
  font-weight: 600;
  color: #856404;
  text-align: center;
}

/* Footer */
.advertorial-footer {
  background: #f4f4f4;
  border-top: 1px solid var(--border);
  padding: 24px 16px;
  text-align: center;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 1.6;
}
```

#### 3.4 — Imagem de capa do artigo

Usar uma imagem de alta confiabilidade visual. Opções:
- Imagem da celebridade/autoridade (se o usuário fornecer URL)
- Imagem genérica de saúde sem rostos identificáveis via Unsplash CDN
- Nunca usar `<img>` com src vazio ou placeholder.

Formato: `max-width: 100%; height: auto; border-radius: 6px; margin: 20px 0;`

---

#### 3.5 — SISTEMA DE BACK-REDIRECT DO ADVERTORIAL

O Advertorial tem seu próprio sistema de back-redirect apontando para a OTO page.

```html
<!-- ============================================================
     SISTEMA DE RETENÇÃO DO ADVERTORIAL
     Destino: [URL_OTO_PAGE]
     Comportamento: ativa imediatamente, sem janela de tempo
     ============================================================ -->
<script>
(function() {
  var urlDestino = '[URL_OTO_PAGE]';
  var jaRedirecionou = false;

  function realizarRedirect() {
    if (jaRedirecionou) return;
    jaRedirecionou = true;
    try {
      var dest  = new URL(urlDestino);
      var atual = new URL(window.location.href);
      // Propaga UTMs
      atual.searchParams.forEach(function(val, key) {
        if (!dest.searchParams.has(key)) dest.searchParams.set(key, val);
      });
      window.location.href = dest.toString();
    } catch(e) {
      window.location.href = urlDestino;
    }
  }

  // Dois estados no histórico — 2 toques no voltar para sair de verdade
  history.pushState({ page: 'advertorial' }, document.title, location.href);
  history.pushState({ page: 'advertorial' }, document.title, location.href);

  // GATILHO A: Botão voltar
  window.addEventListener('popstate', function() {
    if (!jaRedirecionou) realizarRedirect();
  });

  // GATILHO B: Exit-intent (mouse leave pelo topo — desktop)
  document.addEventListener('mouseleave', function(e) {
    if (!jaRedirecionou && e.clientY < 10) realizarRedirect();
  });

})();
</script>

<!-- UTM PROPAGATION -->
<script>
(function() {
  function propagarUTMs() {
    var search = window.location.search;
    if (!search || search.length < 2) return;
    var utms = new URLSearchParams(search);
    document.querySelectorAll('a[href]').forEach(function(a) {
      try {
        var dest = new URL(a.getAttribute('href'), window.location.origin);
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

**Diferença em relação à VSL:** O Advertorial **não tem janela de tempo** — o sistema de back-redirect está ativo desde o carregamento da página. Não há motivo para deixar o lead sair sem tentar levá-lo à OTO.

---

### ETAPA 4 — ESTRUTURA HTML COMPLETA DO ADVERTORIAL

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>[NOME_PORTAL] — [MANCHETE_CURTA]</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    /* CSS completo inline — ver seção 3.3 */
  </style>
</head>
<body>

  <!-- 1. PORTAL HEADER -->
  <header class="portal-header">
    <span class="portal-name">[NOME_PORTAL]</span>
    <span class="portal-date">Updated [X] minutes ago · [DATA]</span>
  </header>

  <!-- 2. NEWS TICKER -->
  <div class="news-ticker">
    <span>BREAKING: [MANCHETE_TICKER_1] — [MANCHETE_TICKER_2] — [MANCHETE_TICKER_3]</span>
  </div>

  <!-- 3. CORPO DO ARTIGO -->
  <article class="article-body">

    <!-- Manchete e byline -->
    <h1 class="article-headline">[MANCHETE_PRINCIPAL]</h1>
    <p class="article-sub">[SUBTÍTULO]</p>
    <div class="byline">By [NOME_JORNALISTA] | [PORTAL] · <time>[DATA]</time></div>

    <!-- Imagem de capa -->
    <img src="[URL_IMAGEM_CAPA]" alt="[ALT_IMAGEM]" style="width:100%;height:auto;border-radius:6px;margin-bottom:20px;">

    <!-- Lead + corpo do artigo -->
    <p>[LEAD — fato chocante, número, cena concreta]</p>
    <p>[CONTEXTUALIZAÇÃO — o problema, por que é urgente]</p>
    <p>[REVELAÇÃO PARCIAL — o mecanismo, sem entregar tudo]</p>

    <!-- CTA primário -->
    <a href="[URL_OTO_PAGE]" class="cta-button">[TEXTO_CTA_PRIMARIO]</a>
    <p class="cta-urgency">Warning: This video may be removed at any time</p>

    <!-- Aprofundamento do mecanismo -->
    <h2>[SUBTÍTULO_MECANISMO]</h2>
    <p>[COMO_FUNCIONA — pseudociência credível, sem claims médicos diretos]</p>
    <p>[PROVA_DE_AUTORIDADE — estudo, universidade, médico]</p>

    <!-- Depoimentos -->
    <div class="testimonial-grid">
      <!-- 3 testimonials aqui — formato seção 3.3 -->
    </div>

    <!-- CTA secundário -->
    <a href="[URL_OTO_PAGE]" class="cta-button">[TEXTO_CTA_SECUNDARIO]</a>

    <!-- Urgency box -->
    <div class="urgency-box">
      [TEXTO_URGENCIA — escassez, prazo, limite de estoque]
    </div>

    <!-- CTA final -->
    <a href="[URL_OTO_PAGE]" class="cta-button">[TEXTO_CTA_FINAL]</a>

  </article>

  <!-- FOOTER -->
  <footer class="advertorial-footer">
    <p>© [ANO] [NOME_PORTAL]. All Rights Reserved.</p>
    <p><a href="#">Privacy Policy</a> | <a href="#">Terms of Use</a> | <a href="#">Disclaimer</a></p>
    <p style="max-width:680px;margin:12px auto 0;">
      ADVERTORIAL DISCLOSURE: This is a paid advertisement. The information on this page is not intended to replace professional medical advice. These statements have not been evaluated by the FDA. This product is not intended to diagnose, treat, cure or prevent any disease. Individual results may vary.
    </p>
  </footer>

  <!-- Scripts de retenção -->
  <script>/* back-redirect + exit-intent — ver seção 3.5 */</script>
  <script>/* UTM propagation — ver seção 3.5 */</script>

</body>
</html>
```

---

## CHECKLIST PRE-ENTREGA

**Insumos:**
- [ ] Transcrição da VSL lida e usada para extrair mecanismo e promessa
- [ ] URL da OTO page definida
- [ ] Nome do portal definido
- [ ] Celebridade ou autoridade definida

**Técnico:**
- [ ] Back-redirect ativo desde o carregamento (sem janela de tempo)
- [ ] Exit-intent ativo (mouse leave pelo topo)
- [ ] UTM Propagation em todos os links
- [ ] `meta robots: noindex, nofollow` (página não deve ser indexada)

**Copy:**
- [ ] Manchete no formato notícia — não parece anúncio
- [ ] Ângulo do Advertorial é diferente do ângulo da VSL (novo ponto de entrada)
- [ ] Mesmo mecanismo, mesma promessa, tom emocional compatível
- [ ] Depoimentos sem emojis, sem claims clínicos
- [ ] Disclosure de advertorial no footer

**Visual:**
- [ ] Zero emojis em qualquer parte
- [ ] Zero menus de navegação
- [ ] Paleta espelha a VSL page
- [ ] Imagem de capa real (não placeholder)
- [ ] Mobile responsivo (max-width 720px no corpo do artigo)

---

## COMPLIANCE

- Proibido: nomes de medicamentos, afirmações de cura, uso de celebridades sem contexto ficcional
- Obrigatório: disclosure de advertorial no footer
- Obrigatório: disclaimer de FDA
- Opcional mas recomendado: "Results may vary. Individual results not guaranteed."

---

## CONTEXTO NO FUNIL

```
VSL Page → (back-redirect) → ADVERTORIAL ← esta skill
                                   ↓
                               OTO Page (/oto-page-creator)
```

Skills relacionadas:
- `/vsl-page-creator` — página anterior no funil
- `/oto-page-creator` — página seguinte (destino de todos os CTAs do Advertorial)
