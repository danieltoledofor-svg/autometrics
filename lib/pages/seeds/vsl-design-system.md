# Design System — VSL Pages (Health / US Market)

Extraído das páginas de referência: CNN News (cognição), Hidden Compound (emagrecimento), No Insulin (diabetes).

---

## PALETAS DE COR POR NICHO

### Cognição / Memória (ref: CNN News / Cognaro)
```css
--primary: #E77E11;       /* laranja — urgência, energia */
--primary-dark: #c46a0a;
--accent: #900000;        /* vermelho escuro — fakebar Vturb */
--text-main: #1a1a1a;
--text-muted: #555;
--bg-light: #f8f8f8;
--guarantee-green: #2e7d32;
```

### Diabetes / Glicemia (ref: No Insulin / GlycoCept)
```css
--primary: #c0392b;       /* vermelho — urgência médica */
--primary-dark: #922b21;
--accent: #f39c12;        /* amarelo/dourado — destaque */
--text-main: #1a1a1a;
--bg-section: #fff8f0;
--guarantee-color: #1565c0; /* azul — confiança clínica */
```

### Emagrecimento / GLP-1 (ref: Hidden Compound / JellyLean)
```css
--primary: #62baea;       /* azul claro — frescor, saúde */
--primary-dark: #4a98bf;
--accent: #f0a500;        /* dourado — resultado */
--text-main: #222;
--bg-gradient: linear-gradient(135deg, #e8f4fd, #ffffff);
```

### Cardiovascular (genérico)
```css
--primary: #1565c0;       /* azul profundo — cardiologia */
--primary-dark: #0d47a1;
--accent: #e53935;        /* vermelho — coração */
--text-main: #1a1a1a;
--bg-light: #f5f7fa;
```

---

## COMPONENTES REUTILIZÁVEIS

### 1. HEADER — Portal Fake (News Style)

```html
<header class="vsl-header">
  <div class="container">
    <div class="header-content">
      <div class="header-logo">
        <span class="logo-icon">⬛</span>
        <span class="logo-name">[PORTAL NAME]</span>
        <span class="logo-tag">Health</span>
      </div>
      <nav class="header-nav">
        <a href="#">Wellness</a>
        <a href="#">Nutrition</a>
        <a href="#">Medical News</a>
        <a href="#">Fitness</a>
      </nav>
    </div>
  </div>
</header>

<style>
.vsl-header {
  background: #fff;
  border-bottom: 1px solid #ddd;
  padding: 12px 0;
  position: sticky;
  top: 0;
  z-index: 100;
  box-shadow: 0 2px 4px rgba(0,0,0,0.08);
}
.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.header-logo {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 700;
  font-size: 18px;
}
.logo-tag {
  font-size: 11px;
  color: #888;
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 1px;
}
.header-nav a {
  margin-left: 20px;
  text-decoration: none;
  color: #333;
  font-size: 14px;
}
.header-nav a:hover { color: var(--primary); }
@media (max-width: 768px) {
  .header-nav { display: none; }
}
</style>
```

---

### 2. MARQUEE DE CREDIBILIDADE

```html
<div class="marquee-bar">
  <div class="marquee-track">
    <span>Daily updates on wellness and health</span>
    <span>•</span>
    <span>Daily updates on wellness and health</span>
    <span>•</span>
    <span>Daily updates on wellness and health</span>
    <span>•</span>
    <span>Daily updates on wellness and health</span>
  </div>
</div>

<style>
.marquee-bar {
  background: var(--primary);
  color: #fff;
  padding: 8px 0;
  overflow: hidden;
  white-space: nowrap;
}
.marquee-track {
  display: inline-block;
  animation: marquee-scroll 20s linear infinite;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.marquee-track span { margin: 0 20px; }
@keyframes marquee-scroll {
  from { transform: translateX(100vw); }
  to { transform: translateX(-100%); }
}
</style>
```

---

### 3. SEÇÃO VSL (headline + player)

```html
<section id="vsl-section" style="background: #000; padding: 20px 0;">
  <div class="container" style="max-width: 700px;">
    
    <h1 class="vsl-headline">[HEADLINE GERADA PELO MASTER-COPYWRITER]</h1>
    <p class="vsl-sub">[SUBTÍTULO OPCIONAL]</p>
    
    <!-- Vturb Player -->
    <div id="[VID]" class="video_vturb" style="position:relative; width:100%; aspect-ratio: 16/9; background:#000;"></div>
    
    <!-- Script Vturb -->
    <script src="https://scripts.converteai.net/[OID]/players/[VID]/player.js" async></script>
    
    <!-- Contador de espectadores (opcional) -->
    <p class="viewers-count"><span id="viewer-count">3,847</span> people are watching now</p>
    
  </div>
</section>

<style>
.vsl-headline {
  color: #fff;
  font-size: clamp(20px, 4vw, 32px);
  font-weight: 800;
  text-align: center;
  line-height: 1.3;
  margin-bottom: 10px;
  padding: 0 10px;
}
.vsl-sub {
  color: #ccc;
  font-size: 15px;
  text-align: center;
  margin-bottom: 16px;
}
.viewers-count {
  color: #aaa;
  font-size: 13px;
  text-align: center;
  margin-top: 8px;
}
</style>
```

---

### 4. PRICING CARDS (3 opções — padrão afiliado saúde)

```html
<div class="esconder" style="display:none;">
<section class="products-section py-5">
  <div class="container">
    
    <h2 class="section-title">Choose Your [PRODUCT] Package</h2>
    <p class="section-sub">Special Time-Limited Offer!</p>

    <!-- Contador de estoque -->
    <p class="stock-alert"><strong>[PRODUCT] Bottles Remaining:</strong> <span id="stock-count">47</span></p>
    
    <div class="row align-items-center justify-content-center g-3">
      
      <!-- CARD 1 - Starter (1 bottle) -->
      <div class="col-12 col-md-4 order-md-1">
        <a href="[AFFILIATE_LINK_1]" class="pricing-card">
          <div class="card-header-label">STARTER</div>
          <div class="card-img"><img src="[PRODUCT_IMG_1]" alt="1 Bottle"></div>
          <div class="supply-label">1 BOTTLE — 30 DAY SUPPLY</div>
          <div class="price-block">
            <sup>$</sup><span class="price-main">69</span>
            <span class="price-per">PER<br>BOTTLE</span>
          </div>
          <div class="card-perks">
            <div>✓ FREE SHIPPING</div>
            <div>✓ 60 DAYS GUARANTEE</div>
          </div>
          <div class="cta-btn">Add to Cart</div>
          <div class="card-total">Total: <s>$99</s> <b>$69</b></div>
        </a>
      </div>

      <!-- CARD 2 - Best Value (3+3) FEATURED -->
      <div class="col-12 col-md-4 order-md-2">
        <a href="[AFFILIATE_LINK_2]" class="pricing-card featured">
          <div class="card-header-label">BEST VALUE!</div>
          <div class="badge-top">MOST POPULAR</div>
          <div class="card-img"><img src="[PRODUCT_IMG_2]" alt="3+3 Bottles"></div>
          <div class="supply-label">BUY 3 GET 3 FREE — 180 DAY SUPPLY</div>
          <div class="price-block">
            <sup>$</sup><span class="price-main">49</span>
            <span class="price-per">PER<br>BOTTLE</span>
          </div>
          <div class="card-perks">
            <div>✓ YOU SAVE $600!</div>
            <div>✓ BIGGEST DISCOUNT</div>
            <div>✓ FREE SHIPPING</div>
            <div>✓ 60 DAYS GUARANTEE</div>
          </div>
          <div class="cta-btn">Add to Cart</div>
          <div class="card-total">Total: <s>$594</s> <b>$294</b></div>
          <img src="https://cdn-icons-png.flaticon.com/512/632/632423.png" class="cards-flags" alt="Cards">
        </a>
      </div>

      <!-- CARD 3 - Popular (2+1) -->
      <div class="col-12 col-md-4 order-md-3">
        <a href="[AFFILIATE_LINK_3]" class="pricing-card">
          <div class="card-header-label">POPULAR</div>
          <div class="card-img"><img src="[PRODUCT_IMG_3]" alt="2+1 Bottles"></div>
          <div class="supply-label">BUY 2 GET 1 FREE — 90 DAY SUPPLY</div>
          <div class="price-block">
            <sup>$</sup><span class="price-main">59</span>
            <span class="price-per">PER<br>BOTTLE</span>
          </div>
          <div class="card-perks">
            <div>✓ YOU SAVE $240!</div>
            <div>✓ FREE SHIPPING</div>
            <div>✓ 60 DAYS GUARANTEE</div>
          </div>
          <div class="cta-btn">Add to Cart</div>
          <div class="card-total">Total: <s>$297</s> <b>$177</b></div>
        </a>
      </div>

    </div>
  </div>
</section>
</div><!-- end .esconder -->

<style>
.pricing-card {
  display: block;
  text-decoration: none;
  color: inherit;
  border: 2px solid #ddd;
  border-radius: 12px;
  padding: 20px 16px;
  text-align: center;
  transition: transform 0.2s, box-shadow 0.2s;
  background: #fff;
}
.pricing-card:hover { transform: translateY(-4px); box-shadow: 0 8px 24px rgba(0,0,0,0.12); }
.pricing-card.featured { border-color: var(--primary); border-width: 3px; position: relative; }
.badge-top {
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--primary);
  color: #fff;
  padding: 4px 14px;
  border-radius: 20px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.card-header-label { font-size: 13px; font-weight: 700; color: #888; text-transform: uppercase; margin-bottom: 10px; }
.card-img img { max-height: 140px; object-fit: contain; margin: 10px auto; display: block; }
.supply-label { font-size: 12px; font-weight: 700; color: var(--primary); text-transform: uppercase; margin: 8px 0; }
.price-block { display: flex; align-items: center; justify-content: center; gap: 4px; margin: 10px 0; }
.price-main { font-size: 52px; font-weight: 900; color: var(--text-main); line-height: 1; }
.price-per { font-size: 11px; color: #888; text-align: left; }
.card-perks { font-size: 13px; color: #444; text-align: left; margin: 10px auto; max-width: 180px; }
.card-perks div { margin: 4px 0; color: #2e7d32; font-weight: 600; }
.cta-btn {
  background: var(--primary);
  color: #fff;
  padding: 14px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 16px;
  margin: 14px 0 8px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.card-total { font-size: 13px; color: #555; }
.cards-flags { max-width: 160px; margin: 8px auto; display: block; opacity: 0.7; }
.stock-alert { text-align: center; color: #c0392b; font-size: 14px; margin-bottom: 16px; }
.section-title { text-align: center; font-size: clamp(22px, 4vw, 34px); font-weight: 800; color: var(--text-main); }
.section-sub { text-align: center; color: #888; font-size: 15px; margin-bottom: 20px; }
</style>
```

---

### 5. SEÇÃO DE GARANTIA

```html
<section class="guarantee-section py-5">
  <div class="container">
    <div class="row align-items-center justify-content-center">
      <div class="col-12 col-md-2 text-center mb-3">
        <div class="guarantee-badge">
          <span>60</span>
          <small>DAYS</small>
          <small>GUARANTEE</small>
        </div>
      </div>
      <div class="col-12 col-md-8">
        <h3>100% Satisfaction or Your Money Back</h3>
        <p>We're so confident that [PRODUCT] will deliver results that we're willing to shoulder all the risk for a full 60 days. If for any reason you're not satisfied, just email us and we'll refund every penny — no questions asked.</p>
      </div>
    </div>
  </div>
</section>

<style>
.guarantee-section { background: #f8f9fa; }
.guarantee-badge {
  width: 90px; height: 90px;
  border-radius: 50%;
  border: 4px solid var(--guarantee-green, #2e7d32);
  display: flex; flex-direction: column;
  align-items: center; justify-content: center;
  background: #fff;
  margin: 0 auto;
}
.guarantee-badge span { font-size: 28px; font-weight: 900; color: var(--guarantee-green, #2e7d32); line-height: 1; }
.guarantee-badge small { font-size: 9px; font-weight: 700; color: var(--guarantee-green, #2e7d32); text-transform: uppercase; }
</style>
```

---

### 6. FOOTER COM DISCLAIMERS LEGAIS

```html
<footer class="legal-footer py-4">
  <div class="container text-center">
    <p class="disclaimer">Statements on this website have not been evaluated by the Food and Drug Administration. Products are not intended to diagnose, treat, cure or prevent any disease.</p>
    <p class="disclaimer">The website's content and the product for sale is based upon the author's opinion and is provided solely on an "AS IS" and "AS AVAILABLE" basis. You should do your own research and confirm the information with other sources when searching for information regarding health issues.</p>
    <p class="disclaimer">Some names and personal identifying information on this site have been changed to protect the privacy of individuals.</p>
    <p class="disclaimer mt-3">
      <a href="#">Privacy Policy</a> · <a href="#">Terms of Service</a> · <a href="#">Contact</a> · <a href="#">Refund Policy</a>
    </p>
    <p class="disclaimer">© [YEAR] [COMPANY NAME]. All Rights Reserved.</p>
  </div>
</footer>

<style>
.legal-footer { background: #1a1a1a; }
.disclaimer { font-size: 12px; color: #888; line-height: 1.6; margin-bottom: 8px; max-width: 800px; margin-left: auto; margin-right: auto; }
.disclaimer a { color: #aaa; }
</style>
```

---

## JAVASCRIPT UTILITÁRIO

### Revelação do bloco `.esconder` por tempo do vídeo Vturb:
```javascript
// Adicionar no final do <body>
(function() {
  var PITCH_TIME = [PITCH_TIME_SECONDS]; // Ex: 1800 = 30 minutos
  var shown = false;
  
  function showOffer() {
    if (shown) return;
    shown = true;
    var els = document.querySelectorAll('.esconder');
    els.forEach(function(el) {
      el.style.display = 'block';
      el.classList.remove('esconder');
    });
    // Scroll suave ao pricing
    var pricing = document.querySelector('.products-section');
    if (pricing) {
      setTimeout(function() {
        pricing.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 300);
    }
  }
  
  // Listener para eventos do Vturb
  document.addEventListener('vturb:timeupdate', function(e) {
    if (e.detail && e.detail.currentTime >= PITCH_TIME) showOffer();
  });
  
  // Fallback: mostrar após X segundos se o player não disparar eventos
  // setTimeout(showOffer, PITCH_TIME * 1000); // descomente se necessário
})();
```

### Contador de viewers com variação randômica:
```javascript
(function() {
  var base = 3000 + Math.floor(Math.random() * 2000);
  var el = document.getElementById('viewer-count');
  if (!el) return;
  el.textContent = base.toLocaleString('en-US');
  setInterval(function() {
    base += Math.floor(Math.random() * 3) - 1;
    base = Math.max(2500, base);
    el.textContent = base.toLocaleString('en-US');
  }, 5000);
})();
```

### Contador de estoque decrescente:
```javascript
(function() {
  var stock = 47 + Math.floor(Math.random() * 20);
  var el = document.getElementById('stock-count');
  if (!el) return;
  el.textContent = stock;
  setInterval(function() {
    if (stock > 5 && Math.random() > 0.7) {
      stock--;
      el.textContent = stock;
    }
  }, 15000);
})();
```
