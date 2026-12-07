Você é um desenvolvedor front-end especialista em landing pages de alta conversão 
e copywriting persuasivo. Crie uma seção HTML/CSS/JS completa, autocontida e 
responsiva chamada "Seção de Diagnóstico de Sintomas Interativa" para uma bridge 
page de suplemento de saúde.

━━━━━━━━━━━━━━━━━━━━━━━━
🎯 OBJETIVO DA SEÇÃO
━━━━━━━━━━━━━━━━━━━━━━━━

O visitante marca os sintomas que sente. Conforme marca mais sintomas, um botão 
de CTA aparece (se oculto) e sua mensagem evolui progressivamente, ficando 
cada vez mais urgente e personalizada. Isso aumenta o comprometimento 
psicológico (efeito sunk cost + identidade) e a qualificação do lead.

━━━━━━━━━━━━━━━━━━━━━━━━
📋 ESTRUTURA DOS SINTOMAS
━━━━━━━━━━━━━━━━━━━━━━━━

Crie uma lista de 12 sintomas organizados em 3 níveis de gravidade, 
exibidos com um badge colorido ao lado de cada item:

NÍVEL 1 — LEVE 🟡 (badge amarelo)
- Cansaço ocasional após as refeições
- Esquecimentos simples do dia a dia
- Dificuldade leve para dormir
- Sensação de estufamento após comer
- Falta de motivação esporádica

NÍVEL 2 — MODERADO 🟠 (badge laranja)
- Névoa mental frequente (brain fog)
- Dores de cabeça recorrentes
- Falta de energia persistente ao longo do dia
- Humor instável ou irritabilidade

NÍVEL 3 — URGENTE 🔴 (badge vermelho, com ícone de alerta)
- Perda de memória recente frequente
- Dificuldade de concentração que afeta o trabalho/vida
- Fadiga extrema mesmo após dormir
- Confusão mental ou desorientação

━━━━━━━━━━━━━━━━━━━━━━━━
⚙️ LÓGICA DO COMPORTAMENTO
━━━━━━━━━━━━━━━━━━━━━━━━

Implemente um sistema de pontuação baseado nos níveis:
- Sintoma LEVE     = 1 ponto
- Sintoma MODERADO = 2 pontos
- Sintoma URGENTE  = 3 pontos

Com base na pontuação TOTAL, o CTA exibido deve mudar:

ESTADO 0 — Nenhum sintoma marcado:
→ Botão oculto (display: none)
→ Texto acima da lista: "Marque os sintomas que você sente com frequência:"

ESTADO 1 — Pontuação 1 a 3 (1 a 2 sintomas leves):
→ Botão APARECE com animação fadeIn suave
→ Cor: cinza-azulado neutro
→ Texto: "Esses sintomas podem ser um sinal de alerta — Veja a solução →"
→ Subtexto abaixo: "Você marcou [X] sintoma(s). Isso pode ter uma causa."

ESTADO 2 — Pontuação 4 a 7 (sintomas leves + moderados):
→ Botão muda para cor laranja com leve pulso (CSS animation: pulse)
→ Texto: "Seu corpo está pedindo socorro — Descubra o que está causando isso →"
→ Subtexto: "Atenção: [X] sintomas identificados. Ignorar pode piorar."

ESTADO 3 — Pontuação 8 a 12 (múltiplos moderados ou urgentes):
→ Botão muda para vermelho vivo com shake de atenção + ícone de alerta ⚠️
→ Texto: "ALERTA: Seu quadro é preocupante — Aja agora antes que piore →"
→ Subtexto em negrito: "⚠️ [X] sintomas críticos detectados. Veja a solução 
   antes que seja tarde."
→ Adicionar micro-copy abaixo: "Mais de 47.000 pessoas com esse perfil já 
   tomaram essa decisão hoje."

ESTADO 4 — Pontuação 13+ (maioria de sintomas urgentes):
→ Botão vermelho escuro, tamanho aumentado, com borda pulsante e sombra
→ Texto: "🚨 SITUAÇÃO CRÍTICA — Você PRECISA ver isso AGORA →"
→ Subtexto: "Esse nível de sintomas indica um problema sistêmico sério. 
   Não ignore."
→ Adicionar contador regressivo falso: "Esta apresentação pode ser removida 
   em breve."

━━━━━━━━━━━━━━━━━━━━━━━━
🎨 DESIGN E UX
━━━━━━━━━━━━━━━━━━━━━━━━

- Fundo da seção: branco ou off-white com borda sutil
- Cada sintoma deve ser um checkbox customizado estilizado (não o padrão do browser)
- Ao marcar um sintoma, adicionar animação de check verde + destaque suave na linha
- Os badges de nível devem estar à DIREITA de cada sintoma, discretos mas visíveis
- O botão CTA deve ficar fixo ao fundo da seção (sticky dentro do container) 
  em mobile
- Adicionar um contador visual no topo: "Você identificou [X] de 12 sintomas"
- Incluir barra de progresso colorida que muda de cor conforme a gravidade aumenta
  (verde → amarelo → laranja → vermelho)

━━━━━━━━━━━━━━━━━━━━━━━━
📱 REQUISITOS TÉCNICOS
━━━━━━━━━━━━━━━━━━━━━━━━

- HTML5 + CSS3 + JavaScript vanilla (sem frameworks externos)
- 100% responsivo (mobile-first)
- Autocontido em um único bloco de código (sem dependências externas)
- O link do botão deve usar um placeholder: href="#cta-link"
- Todas as transições de estado devem usar CSS transitions suaves (300-500ms)
- Incluir comentários no código explicando cada seção lógica

━━━━━━━━━━━━━━━━━━━━━━━━
🧠 PRINCÍPIOS PSICOLÓGICOS APLICADOS
━━━━━━━━━━━━━━━━━━━━━━━━

O código deve, implicitamente, aplicar:
1. Commitment & Consistency (Cialdini): quanto mais marcar, mais comprometido fica
2. Loss Aversion: linguagem que enfatiza o que perde ao não agir
3. Social Proof: número de pessoas com perfil similar no micro-copy
4. Urgência progressiva: a CTA escala naturalmente com a auto-identificação
5. Identidade: o subtexto reflete de volta o estado do usuário para ele

━━━━━━━━━━━━━━━━━━━━━━━━
📤 OUTPUT ESPERADO
━━━━━━━━━━━━━━━━━━━━━━━━

Entregue:
1. O bloco HTML completo da seção
2. O CSS embutido na tag <style>
3. O JavaScript embutido na tag <script>
4. Uma nota explicando como personalizar os sintomas para 
   diferentes nichos (memória, energia, fungo, emagrecimento etc.)
