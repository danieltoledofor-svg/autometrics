---
name: gerador-bridge-page
description: Gera bridge pages HTML completas e responsivas para produtos de saúde/emagrecimento, com copy emocional, storytelling e CTA forte para VSL.
---

# Skill: Gerador de Bridge Page

## Objetivo
Criar uma bridge page HTML completa, responsiva e de alta conversão para produtos do nicho de saúde e emagrecimento, com foco em:
- Conectar o anúncio do Google/Facebook com o VSL (Video Sales Letter)
- Gerar curiosidade e urgência suficientes para o usuário clicar e assistir ao VSL
- Manter congruência de mensagem com o anúncio de origem
- Seguir boas práticas de compliance de anúncios (sem afirmações médicas diretas, sem nomes de medicamentos)

---

## Estrutura da Bridge Page

Uma bridge page gerada por esta skill deve conter as seguintes seções, **nesta ordem**:

### 1. Header Simples
- Logo ou nome da marca/blog (ex: "Health Insider", "WellnessReport", "DailyHealthFacts")
- Subtítulo discreto como "Independent Health Research"
- Sem menu de navegação (foco total na leitura)

### 2. Headline Principal (H1)
- Deve capturar a atenção imediatamente
- Formato sugerido: "[Número] [Coisa Específica] [Benefício Chocante ou Inesperado]"
- Exemplo: *"Pesquisadores da Harvard Identificam 1 Ingrediente Esquecido Que Pode Ser A Razão Pela Qual Você Não Consegue Perder Peso"*
- Alternativa de curiosidade: *"Por Que Médicos Finalmente Admitem: Dietas e Academia Não São A Resposta Para [Problema]"*

### 3. Subheadline (H2 ou Parágrafo em negrito)
- Complementa a headline com mais contexto
- Deve aumentar a curiosidade e a relevância para o leitor

### 4. Gancho de Storytelling (Abertura da História)
- Apresentar uma persona relatable (ex: "Maria, 54 anos, tentou de tudo...")
- OR apresentar uma descoberta de pesquisa/estudo de forma jornalística
- Tom: jornalístico, neutro, mas envolvente
- Deve criar identificação emocional imediata

### 5. Agitação do Problema
- Detalhar os sintomas e frustrações que o avatar sente
- Validar a experiência do leitor ("Não é culpa sua...")
- Apresentar o "vilão" (mecanismo causa do problema)
- Ex: resistência à leptina, inflamação crônica, intestino permeável, etc.

### 6. Giro da Narrativa / Descoberta
- Introduzir o mecanismo solução de forma intrigante
- Revelar parcialmente (não entregar tudo — manter curiosidade)
- Citar autoridade ou estudo de forma vaga mas crível
- Ex: "Foi então que a Dra. [Nome] descobriu algo que vai contra tudo que nos ensinaram sobre perda de peso..."

### 7. CTA Principal (acima da dobra máxima)
- Botão grande e colorido (verde, laranja ou vermelho — nunca cinza)
- Texto do botão em 1ª pessoa: "Quero Descobrir o Truque do [Mecanismo] Agora →"
- Abaixo do botão: anchor de urgência ("Atenção: Este Vídeo Pode Ser Removido A Qualquer Momento")

### 8. Prova Social / Autoridade (Opcional, mas recomendado)
- 2-3 depoimentos curtos (fictícios, com disclaimer ou reais se disponíveis)
- Citação de pesquisa ou universidade de forma genérica
- Foto de autoridade ou cientista (sem usar nomes de celebridades reais)

### 9. Escalada do Cliffhanger
- Reforçar por que o leitor PRECISA assistir ao vídeo agora
- Criar senso de exclusividade ou escassez de informação
- Ex: "No vídeo, você vai descobrir exatamente qual ingrediente é esse e como usá-lo em casa em menos de 30 segundos..."

### 10. CTA Final
- Repetir o botão de CTA com texto ligeiramente diferente
- Adicionar garantia ou tranquilização: "É 100% gratuito assistir. Sem cadastro necessário."

### 11. Footer Legal
- Links para: Política de Privacidade | Termos de Uso | Aviso Legal
- Disclaimer de saúde (obrigatório): "Este site não fornece aconselhamento médico. As informações aqui contidas são apenas para fins informativos..."
- Copyright © [Ano] [Nome do Blog/Marca]

---

## Especificações Técnicas

### HTML/CSS
- Arquivo único `.html` (tudo inline ou `<style>` interno — sem dependências externas, exceto Google Fonts e CDN de ícones)
- 100% responsivo (mobile-first)
- Fonte: Google Fonts — recomendado: `Lato`, `Open Sans`, ou `Merriweather` para corpo; `Oswald` ou `Montserrat` para headlines
- Cores: escolher paleta coerente com o produto (saúde = verde/azul escuro; emagrecimento = laranja/vermelho)
- Botão CTA com animação de pulso (CSS `@keyframes pulse`)
- Tempo de carregamento: mínimo de scripts externos

### Responsividade
- Mobile: max-width 480px — fonte base 16px, headlines até 28px
- Tablet: 481px–768px — fonte base 17px, headlines até 36px
- Desktop: 769px+ — fonte base 18px, headlines até 48px

### Compliance
- NÃO mencionar nomes de medicamentos (Ozempic, Wegovy, Metformina, etc.)
- NÃO fazer afirmações de cura ou tratamento ("cura diabetes", "elimina gordura permanentemente")
- NÃO usar nomes de celebridades reais sem permissão
- SIM usar autoridades genéricas: "pesquisadores da Universidade de Stanford", "médicos do Hospital Johns Hopkins"
- SIM usar disclaimers de resultados: "Resultados individuais podem variar"

---

## Instruções de Uso da Skill

Quando ativada, esta skill deve:

1. **Perguntar ao usuário** (se não fornecido):
   - Qual é o produto/VSL de destino?
   - Qual é o mecanismo/ingrediente principal?
   - Qual é o avatar (perfil do cliente ideal)?
   - Qual é o ângulo do anúncio de origem (busca por quê)?

2. **Gerar o HTML completo** da bridge page seguindo a estrutura acima

3. **Salvar o arquivo** na pasta do projeto com nome descritivo (ex: `bridge-page-gelatin-trick.html`)

4. **Oferecer variações** de headline (mínimo 3 opções) para teste A/B

5. **Listar os CTAs** com pelo menos 2 variações de texto de botão

---

## Exemplos de Headlines por Nicho

### Emagrecimento
- "Cientistas Descobrem Por Que Pessoas Acima de 40 Não Conseguem Perder Gordura (Não É O Que Você Pensa)"
- "O Truque da Gelatina Que Está Ajudando Americanos a Perder Até 27 Libras Sem Dieta"
- "1 Hábito Noturno Simples Que Está Derretendo Gordura Enquanto Você Dorme"

### Diabetes / Açúcar no Sangue
- "Médico Revela: O Vegetal Comum Que Está Sabotando Seu Açúcar No Sangue"
- "Por Que Sua Insulina Nunca Vai Se Equilibrar Se Você Continuar Fazendo Isso"

### Saúde Conjunta / Dor
- "Reumatologistas Ficam Espantados Com Este Composto Natural Que 'Lubrica' As Articulações"

---

## Arquivos de Referência
- Consulte os PDFs do projeto para entender o VSL, o produto e o perfil do avatar antes de gerar a bridge page.
