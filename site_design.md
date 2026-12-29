# Redesign do site público: Federação de Mocidades POPB

## Tarefa

Redesenhe a página pública da Federação com um visual **moderno, minimalista e profissional**, sem exageros. Aplique no código existente.

## Antes de alterar

1. Localize os arquivos da página pública (HTML, CSS e JS) e veja de onde vem cada dado (API, banco ou texto fixo).
2. Mostre um plano curto com os arquivos que vai mudar.

## Regras

- Mantenha a stack atual (HTML, CSS e JS). Não adicione frameworks nem bibliotecas.
- Preserve as chamadas à API, as rotas e os dados. Mude a apresentação.
- Não invente conteúdo nem crie dados fixos. Seção ou campo sem dado fica **escondido**.
- Não altere o backend. Se faltar um campo ou endpoint, liste no final.
- O CSS novo vale só para a página pública, sem afetar o sistema interno.
- Textos em português do Brasil.

## Identidade

- Azul-marinho `#101C4E`, azul de links `#1E3A9F`, dourado `#E8A33D` (só em detalhes).
- Texto `#111936`, texto de apoio `#525D7A`, fundo alternado `#F6F7FA`, bordas `#E8EAF2`.
- Títulos em Source Serif 4 (700); texto em Source Sans 3 (400, 600, 700).
- Sem degradês, sem sombras fortes, sem caixa em volta de tudo. Muito espaço em branco.

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:wght@700&family=Source+Sans+3:wght@400;600;700&display=swap">
```

## Estrutura, nesta ordem

| # | Seção | id | Conteúdo |
|---|---|---|---|
| 1 | Cabeçalho | | Fundo branco: logo UMP, "Federação Oeste da Paraíba", links e botão **Entrar** (leva ao login do SIGES) |
| 2 | Destaque | | Duas colunas: título, frase e dois botões à esquerda; foto 4:3 à direita |
| 3 | Números | | UMPs locais, membros da diretoria e sócios (totais vindos dos dados) |
| 4 | História | `historia` | Título à esquerda; resumo e "Ler a história completa" à direita |
| 5 | Fotos | `fotos` | Mosaico: 1 foto grande e 4 menores, com "Ver todas" |
| 6 | Próximos encontros | `agenda` | Até 3 eventos futuros: nome, data e cidade |
| 7 | Diretoria | `diretoria` | Lista em 3 colunas, sem cartões: foto ou iniciais, nome e cargo |
| 8 | UMPs locais | `ump` | Lista em 2 colunas com linhas divisórias: nome, igreja e "Ver"; link para o mapa |
| 9 | Rodapé | | Azul-marinho: convite, Instagram, contato e "Presbitério Oeste da Paraíba · IPB" |

Textos do destaque:

- Título: **Federação de Mocidades POPB**
- Frase: "Unindo a mocidade presbiteriana do Sertão da Paraíba para servir, firme na fé."
- Botões: "Encontre uma UMP" (vai para `#ump`) e "Ver agenda" (vai para `#agenda`)

## Comportamento

- **Celular (até 760px):** uma coluna. Os links do cabeçalho vão para um botão "Menu" acessível (`aria-expanded`), e "Entrar" continua visível.
- **Ver (UMP):** abre os detalhes que já existem (cidade, pastor ou dirigente, diretoria e mapa).
- **Galeria:** com menos de 5 fotos, use grade simples de colunas iguais. "Ver todas" só aparece se houver mais de 5.
- **Agenda:** sem eventos futuros, esconda a seção, o botão "Ver agenda" e o link correspondente.
- **Imagens:** `loading="lazy"` (menos na foto do topo), `alt` descritivo, arquivos comprimidos em WebP (topo com cerca de 1600px de largura).
- **Âncoras:** `section[id] { scroll-margin-top: 24px; }`. Se o cabeçalho ficar fixo, use 88px.

## Correções obrigatórias

- "Presbitério Presbitério Oeste da Paraíba": remover a palavra repetida.
- Asteriscos aparecendo na história: converter o Markdown (`**negrito**`, `*itálico*`) escapando o HTML antes, para não permitir injeção.
- O texto atual da história se declara **fictício**. Não publicar essa frase; avisar o responsável para cadastrar a história real.
- Nomes longos quebram linha, sem reticências.
- "Pastor: Dirigente. Presb. ..." deve aparecer como "Dirigente: Presb. ...".
- O ano da diretoria e do exercício vem dos dados, não do código.

## CSS de referência

É o CSS do modelo aprovado. Envolva a página em `<div class="s">` e adapte os nomes às classes do projeto.

```css
body{margin:0}
*{box-sizing:border-box}
:where(.s){font-family:'Source Sans 3',sans-serif;color:#111936;background:#fff;font-size:17px;line-height:1.55}
.s h1,.s h2{font-family:'Source Serif 4',serif;margin:0;line-height:1.12}
.s h2{font-size:34px}
.s p{margin:0}
.w{max-width:1120px;margin:0 auto;padding:0 24px}
.s a{color:#1E3A9F;text-decoration:none;font-weight:700}
.top{border-bottom:1px solid #E8EAF2}
.top .w{display:flex;align-items:center;justify-content:space-between;height:76px}
.brand{display:flex;align-items:center;gap:12px;font-weight:700}
.brand img{width:40px;height:40px;border-radius:50%;border:1px solid #E8EAF2}
.menu{display:flex;align-items:center;gap:30px}
.s .menu a{color:#525D7A;font-weight:600}
.s a.btn{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:8px;background:#101C4E;color:#fff}
.s a.ghost{background:#fff;color:#101C4E;border:1px solid #C7CCDD}
.hero{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center;padding-top:72px;padding-bottom:72px}
.hero h1{font-size:54px}
.hero p{font-size:20px;color:#525D7A;margin:20px 0 30px}
.hero img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:16px;display:block}
.act{display:flex;gap:12px;flex-wrap:wrap}
.nums{display:flex;gap:64px;flex-wrap:wrap;border-top:1px solid #E8EAF2;padding-top:28px;padding-bottom:28px}
.nums b{font-size:32px;margin-right:10px;color:#101C4E}
.nums span{color:#525D7A}
.sec{padding:80px 0}
.alt{background:#F6F7FA}
.head{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:32px;gap:16px}
.two{display:grid;grid-template-columns:1fr 2fr;gap:56px}
.two p{color:#525D7A;margin-bottom:18px}
.gal{display:grid;grid-template-columns:2fr 1fr 1fr;grid-auto-rows:200px;gap:12px}
.gal img{width:100%;height:100%;object-fit:cover;border-radius:12px;display:block}
.gal img:first-child{grid-row:span 2}
.ev{display:grid;grid-template-columns:repeat(3,1fr);gap:32px}
.ev div{border-top:3px solid #E8A33D;padding-top:16px;display:flex;flex-direction:column}
.ev span{color:#525D7A}
.dir{display:grid;grid-template-columns:repeat(3,1fr);gap:28px 32px}
.pe{display:flex;gap:16px;align-items:center}
.av{width:64px;height:64px;border-radius:50%;background:#E9ECF6;color:#101C4E;display:flex;align-items:center;justify-content:center;font-weight:700;flex:none;object-fit:cover}
.pe strong{display:block;line-height:1.3}
.pe span{font-size:15px;color:#525D7A}
.ump{display:grid;grid-template-columns:1fr 1fr;column-gap:48px}
.ump div{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:18px 0;border-bottom:1px solid #DDE0EA}
.ump strong{display:block}
.ump span{font-size:15px;color:#525D7A}
.foot{background:#101C4E;color:#C9D2F2;padding:56px 0}
.foot .w{display:flex;justify-content:space-between;flex-wrap:wrap;gap:24px}
.s .foot a{color:#fff}
.foot h2{color:#fff;font-size:28px;margin-bottom:10px}
@media(max-width:760px){
.menu a:not(.btn){display:none}
.brand span{font-size:15px}
.hero,.two,.ev,.dir,.ump{grid-template-columns:1fr;gap:24px}
.ump{gap:0}
.hero{padding-top:32px;padding-bottom:40px}
.hero h1{font-size:38px}
.nums{gap:8px;flex-direction:column}
.sec{padding:48px 0}
.gal{grid-template-columns:1fr 1fr;grid-auto-rows:120px}
.gal img:first-child{grid-column:span 2;grid-row:span 2}
}

```

| Classe | Uso |
|---|---|
| `.w` | largura máxima comum a todas as seções |
| `.top`, `.brand`, `.menu` | cabeçalho |
| `.btn`, `.ghost` | botão cheio e botão com borda |
| `.hero`, `.act`, `.nums` | destaque, botões e números |
| `.sec`, `.alt`, `.head` | seção, fundo alternado e título com link |
| `.two` | história |
| `.gal`, `.ev` | galeria e eventos |
| `.dir`, `.pe`, `.av` | diretoria, pessoa e avatar |
| `.ump`, `.foot` | lista de UMPs e rodapé |

No CSS acima, o celular apenas esconde os links. Implemente o botão "Menu" descrito em Comportamento.

## Conferência final

- [ ] Testado em 390px, 768px e 1440px, sem rolagem horizontal
- [ ] Navegação por teclado com foco visível
- [ ] Nenhum dado de exemplo ou texto entre colchetes na página
- [ ] Seções sem dados escondidas, sem espaço vazio
- [ ] Login e telas internas sem alteração
- [ ] Lista do que faltou no backend