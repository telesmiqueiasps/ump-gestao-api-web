# SIGES POPB: novo design

Guia para aplicar o novo visual no frontend (HTML, CSS e JS). Acompanha os modelos de login e dashboard, em computador e celular.

## 1. Direção

- **Institucional e sóbrio:** azul-marinho como base e dourado da chama como destaque.
- **Informação antes de enfeite:** o número mais importante da tela aparece maior.
- **Sem degradês:** cores chapadas, bordas finas e quase nenhuma sombra.

**Nome:** use "SIGES POPB" em todo o sistema. A sociedade em uso (ex.: UMP Sousa) aparece no topo.

**Modelos:** `modelo-login.png` e `modelo-dashboard.png`.

## 2. Arquivos da logo (`siges-popb-logo-final.zip`)

Copie `favicon.ico`, `manifest.webmanifest` e as pastas `icons/` e `logo/` para a raiz publicada no Netlify.

### Onde usar cada um

| Onde | Arquivo | Tamanho na tela |
|---|---|---|
| Login, painel azul (computador) | `/logo/simbolo.svg` + texto "SIGES POPB" | 72px |
| Login no celular | `/logo/simbolo.svg` | 80px |
| Sidebar | `/logo/simbolo.svg` + texto "SIGES POPB" | 48px |
| Topo no celular | `/logo/simbolo.svg` | 48px |
| Cabeçalho com nome, fundo claro | `/logo/horizontal-clara.svg` | altura 40 a 64px |
| Cabeçalho com nome, fundo escuro | `/logo/horizontal-escura.svg` | altura 40 a 64px |
| Aba do navegador | `/favicon.ico` e `/icons/favicon.svg` | automático |
| Tela inicial do iPhone | `/icons/apple-touch-icon.png` | automático |
| Ícone do PWA | `/icons/icon-192.png` e `/icons/icon-512.png` | pelo manifest |
| Ícone adaptável (Android) | `/icons/maskable-192.png` e `/icons/maskable-512.png` | pelo manifest |
| Ícone monocromático | `/icons/monochrome-512.png` | pelo manifest |
| PDFs, relatórios e redes sociais | `/logo/horizontal-clara.png` ou `/logo/simbolo.png` | conforme a peça |

### Também no pacote

- `/icons/favicon-16x16.png`, `favicon-32x32.png` e `favicon-48x48.png`: reservas; o `head.html` não precisa deles.
- `/logo/simbolo-fundo-navy.svg` e `.png`: símbolo com fundo azul, para avatar ou foto de perfil.

### No `<head>` de todas as páginas

```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#101C4E">
<meta name="apple-mobile-web-app-title" content="SIGES">
```

Se já existir um manifest, junte os campos em um só e confira o `start_url`. Se houver service worker, mude a versão do cache.

## 3. Tokens

Fontes (Google Fonts):

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Source+Serif+4:wght@600;700&family=Source+Sans+3:wght@400;600;700&display=swap">
```

```css
:root {
  --navy-900: #101C4E;   /* sidebar, painel do login */
  --navy-700: #1B2A68;   /* card de saldo */
  --blue-600: #1E3A9F;   /* botões e links */
  --gold-500: #E8A33D;   /* destaque, progresso, foco */
  --gold-300: #F5C679;   /* alerta sobre fundo escuro */
  --gold-800: #8A5200;   /* texto dourado sobre fundo claro */
  --ink: #111936;
  --muted: #525D7A;
  --on-navy-muted: #C9D2F2;
  --bg: #F5F6FA;
  --surface: #FFFFFF;
  --line: #E1E4EF;
  --field-line: #7D88A8;
  --positive: #0B6E4C;
  --negative: #A81C43;

  --font-title: 'Source Serif 4', Georgia, serif;
  --font-body: 'Source Sans 3', system-ui, sans-serif;

  --radius-control: 10px;
  --radius-card: 16px;
  --space-1: 8px;
  --space-2: 12px;
  --space-3: 16px;
  --space-4: 24px;
  --space-5: 32px;
}
```

| Uso | Fonte | Tamanho |
|---|---|---|
| Título do login | título 600 | 48px |
| Título de página | título 700 | 32 a 34px |
| Valor principal | corpo 700 | 52px |
| Valor de card | corpo 700 | 28 a 30px |
| Texto | corpo 400 | 16 a 17px |
| Apoio | corpo 400 | 14 a 15px |

Não use o dourado `--gold-500` em texto sobre branco: o contraste é baixo.

## 4. Componentes

```css
body { margin: 0; font-family: var(--font-body); background: var(--bg); color: var(--ink); }
:focus-visible { outline: 3px solid var(--gold-500); outline-offset: 2px; }

.btn { height: 44px; padding: 0 18px; border-radius: var(--radius-control); border: 1px solid var(--blue-600); font: 700 16px var(--font-body); cursor: pointer; }
.btn-primary { background: var(--blue-600); color: #fff; }
.btn-secondary { background: var(--surface); color: var(--blue-600); }

.field { display: flex; flex-direction: column; gap: var(--space-1); font-weight: 600; }
.field input { height: 52px; box-sizing: border-box; padding: 0 16px; border: 1px solid var(--field-line); border-radius: var(--radius-control); font: 400 17px var(--font-body); }

.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-card); padding: 24px 28px; }
.money-in { color: var(--positive); }
.money-out { color: var(--negative); }

.progress { height: 12px; border-radius: 6px; background: #E6E9F3; }
.progress > span { display: block; height: 100%; border-radius: 6px; background: var(--gold-500); }
```

## 5. Login

```html
<main class="login">
  <section class="login-brand">
    <div class="login-logo"><img src="/logo/simbolo.svg" alt="" width="72" height="72"><strong>SIGES POPB</strong></div>
    <h1>Sistema de Gestão do Presbitério Oeste da Paraíba</h1>
    <p>Finanças, sócios, secretaria e eleições em um só lugar.</p>
  </section>
  <section class="login-area">
    <form class="login-form" id="login-form">
      <h2>Acesse sua conta</h2>
      <label class="field">E-mail
        <input type="email" name="email" autocomplete="username" required>
      </label>
      <label class="field">Senha
        <input type="password" name="senha" id="senha" autocomplete="current-password" required>
      </label>
      <button type="button" id="ver-senha" class="btn btn-secondary">Mostrar senha</button>
      <button type="submit" class="btn btn-primary">Entrar</button>
    </form>
  </section>
</main>
```

```css
.login { display: flex; flex-wrap: wrap; min-height: 100vh; }
.login-brand { flex: 1 1 520px; background: var(--navy-900); color: #fff; padding: 56px 64px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; gap: var(--space-4); }
.login-brand h1 { margin: 0; max-width: 520px; font: 600 48px/1.12 var(--font-title); }
.login-logo { display: flex; align-items: center; gap: 16px; }
.login-brand p { margin: 0; color: var(--on-navy-muted); }
.login-area { flex: 1 1 480px; display: grid; place-items: center; padding: 48px 24px; background: var(--surface); box-sizing: border-box; }
.login-form { width: 100%; max-width: 400px; display: flex; flex-direction: column; gap: 20px; }

@media (max-width: 700px) {
  .login { flex-direction: column; flex-wrap: nowrap; }
  .login-brand, .login-area { flex: none; }
  .login-brand { padding: 32px 28px; }
  .login-logo img { width: 80px; height: 80px; }
  .login-brand h1 { font-size: 28px; }
}
```

```js
const senha = document.querySelector('#senha');
const botao = document.querySelector('#ver-senha');
botao.addEventListener('click', () => {
  const ver = senha.type === 'password';
  senha.type = ver ? 'text' : 'password';
  botao.textContent = ver ? 'Ocultar senha' : 'Mostrar senha';
});
```

O link "Esqueci minha senha" aparece no modelo, mas só deve entrar quando houver o fluxo de recuperação no backend.

## 6. Estrutura das telas internas

- **Sidebar** azul-marinho (248px), com o símbolo e "SIGES POPB" no alto, e o menu em três grupos:
  - Gestão: Início, Financeiro, Sócios, Diretoria
  - Atividades: Secretaria, Presidência, Estatísticas, Calendário, Avisos, Eleições
  - Minha conta: Credencial, Assinatura, Perfil
- **Topo** branco com a sociedade, o exercício e o usuário.
- **Cabeçalho da página** com título à esquerda e ações principais à direita.
- **Celular:** barra inferior com Início, Financeiro, Sócios e Menu.

## 7. Dashboard

1. Card de saldo: saldo inicial + entradas − saídas = saldo atual.
2. Aviso quando as saídas do exercício superarem as entradas (mostrar a diferença).
3. ACI com barra de progresso e valor que falta.
4. Sócios e diretoria.

Calcule o aviso e o valor que falta a partir dos dados da API e esconda o aviso quando não se aplicar.

## 8. Demais telas

| Tela | Padrão sugerido |
|---|---|
| Financeiro | Resumo no topo, filtros e tabela; valores alinhados à direita |
| Sócios | Busca, filtro por situação e tabela; lista em cards no celular |
| Secretaria | Lista de documentos com situação e data |
| Eleições | Etapas visíveis e uma ação principal por vez |
| Calendário e Avisos | Lista cronológica, próximos itens primeiro |
| Formulários | Uma coluna, rótulo acima do campo, erro abaixo do campo |

## 9. Ordem de implementação

1. Criar `tokens.css` e `components.css` e importar em todas as páginas.
2. Trocar o login.
3. Trocar sidebar e topo (afeta todas as telas).
4. Refazer o dashboard.
5. Migrar as outras telas, começando por Financeiro e Sócios.

## 10. Conferência

- Testar em 390px, 768px e 1440px.
- Navegar só com o teclado e conferir o foco visível.
- Testar valores grandes, saldo negativo e telas sem dados.
- Conferir o favicon na aba e o ícone do PWA instalado no celular.
