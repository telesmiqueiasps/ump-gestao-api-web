# Estudo Técnico de Arquitetura, Armazenamento (Cloudflare R2 vs. Google Drive), Performance e Modernização da Stack

> **Projeto:** Plataforma de Gestão UMP (`ump-gestao-api-web`)  
> **Escopo:** Levantamento completo das rotinas de arquivos/imagens, viabilidade do Google Drive (5 TB), diagnóstico de gargalos de banco de dados/backend/frontend e roteiro de refatoração para stack moderna.  
> **Status:** Estudo técnico (nenhum arquivo de código do projeto foi alterado).

---

## 1. Resumo Executivo

A análise detalhada do código-fonte revela que a lentidão percebida na plataforma **não é causada pela velocidade do Cloudflare R2 em si** (que na verdade possui excelente desempenho de CDN), mas sim por **quatro gargalos estruturais combinados**:

1. **Processamento pesado de arquivos no servidor (maior impacto):** rotinas como o fechamento financeiro (`generate_receipts_report`) e a publicação do relatório de atividades (`generate_activity_report`) baixam dezenas ou centenas de imagens/comprovantes do bucket para a memória RAM do Cloud Run, redimensionam via Pillow e montam PDFs gigantes com ReportLab.
2. **Transferência ineficiente de imagens em endpoints comuns:** endpoints como `/api/federations/me/logo-url` e `/api/local-umps/me/logo-url` baixam a logo do R2 no servidor e devolvem em **Base64** (ex.: ~57 KB e ~900 ms por chamada), além de loops que geram *presigned URLs* repetidamente.
3. **Ausência de índices no banco de dados e latência geográfica:** quase todas as tabelas centrais (`financial_transactions`, `members`, `board_members`, `activities`, `meetings`, etc.) não possuem índices explícitos nas chaves de filtro mais usadas (`organization_id`, `local_ump_id`, `period_id`, `fiscal_year`). Somado a isso, o Cloud Run está hospedado em `us-west1` (Oregon, EUA), adicionando ~180–250 ms de latência pura de rede em cada requisição vinda do Brasil.
4. **Frontend MPA monolítico sem cache HTTP:** páginas HTML gigantes (até **259 KB** em um único arquivo, como `congressos.html`) servidas com `Cache-Control: no-cache, no-store` no `netlify.toml`, forçando o navegador a baixar tudo novamente e disparar 5 a 7 chamadas de API a cada troca de aba.

### Veredito sobre o Google Drive (5 TB)
- **A ideia de parar de embutir comprovantes/fotos em PDFs pesados e abrir direto no navegador é excelente** e trará o maior ganho imediato de desempenho do sistema (fechamentos que hoje levam até 2 minutos podem cair para **< 2 segundos**).
- **Porém, usar Google Drive para *todos* os arquivos (incluindo avatares e logos) traz riscos técnicos sérios** (bloqueio de hotlink `<img>` pelo Google desde 2024, rate limits e latência de 300–600 ms na API).
- **Recomendação ideal — Arquitetura Híbrida:**
  - **Google Drive (5 TB):** arquivamento de **comprovantes financeiros, fotos de atividades, documentos de congressos, convocações e relatórios PDF**, com abertura direta no visualizador nativo do Google Drive pelo navegador (sem trafegar pelo servidor).
  - **Cloudflare R2 (Free Tier — 10 GB gratuitos + egress ilimitado gratuito):** manter apenas **assets leves de interface** (`logos`, `avatares de sócios/diretoria`, `QR Code PIX`), que consomem poucos MBs no total e carregam em ~30 ms direto da CDN global.

---

## 2. Inventário Completo das Rotinas com Arquivos e Imagens

Atualmente, o serviço de storage está centralizado em `backend/app/services/storage.py` (usando `boto3` apontando para o Cloudflare R2, com referências legadas a `b2_client`) e é consumido por **15 routers** e pelo `pdf_generator.py`:

| Módulo / Arquivo | Prefixo no Bucket | Tipo de Arquivo | Operações Realizadas | Impacto Atual no Desempenho |
| :--- | :--- | :--- | :--- | :--- |
| **Financeiro** (`routers/finances.py`) | `receipts/`, `reports/` | Comprovantes (JPG, PNG, PDF) e Relatórios PDF | Upload de comprovante, exclusão individual/anual, **download em massa de todos os comprovantes para gerar PDF consolidado** no encerramento | **CRÍTICO** — Pode levar 1–2 min e consumir picos altos de RAM/CPU no Cloud Run |
| **Relatório de Atividades** (`routers/activity_reports.py`) | `activities/`, `activity-reports/` | Fotos das atividades e PDF anual | Upload de fotos, loop de `get_presigned_url` ao listar atividades, **download de todas as fotos para montar PDF em background**, exclusão das fotos originais após publicar | **CRÍTICO** — Pesado na geração do PDF; obriga a apagar fotos para economizar espaço |
| **Congressos** (`routers/congresses.py`) | `congresses/` | Selfies de pastores, documentos de comissões, convocações, relatórios finais | Upload/redimensionamento, download para PDF de credencial, exclusão de arquivos | **ALTO** — Fluxo sensível (selfie do pastor + geração de PDF da credencial) |
| **Federações e UMPs Locais** (`routers/federations.py`, `routers/local_umps.py`) | `logos/`, `pix-qr/` | Logos das organizações e QR Code PIX | Upload, exclusão de pasta antiga, **`get_file_base64()` em `/logo-url`** | **ALTO** — `/logo-url` baixa do R2 e converte para base64 no servidor (~57 KB, ~900 ms) |
| **Sócios** (`routers/members.py`) | `members/avatars/` | Fotos de perfil dos sócios | Upload, exclusão ao trocar/deletar sócio | **BAIXO** — Usa URL pública direta no R2 |
| **Diretoria** (`routers/board.py`) | `board/avatars/` | Fotos dos membros da diretoria (Federação) | Upload com `resize_image_max_size(800)`, exclusão ao remover membro/foto | **BAIXO** — Usa URL pública direta no R2 |
| **Mensalidades / Portal do Sócio** (`routers/member_fees.py`, `routers/member_portal.py`) | `receipts/`, `pix-qr/` | Comprovantes de mensalidade/ACI e QR PIX | Upload, presigned URLs, exclusão em cascata com transações | **MÉDIO** |
| **Estatísticas UMP / UPH** (`routers/ump_statistics.py`, `routers/uph_statistics.py`) | `ump-statistics/`, `reports/` | Relatórios estatísticos em PDF | Download de logo + geração de PDF + upload + presigned URL | **MÉDIO** |
| **Atas / Reuniões** (`routers/meetings.py`) | *(leitura de `logos/`)* | PDF da Ata | Baixa logo do R2 a cada geração de PDF | **BAIXO** |
| **Assinaturas** (`routers/signatures.py`) | `signatures/` | Documentos/assinaturas | Upload/leitura/presigned URL | **BAIXO** |
| **Gerador de PDF** (`services/pdf_generator.py`) | Todos acima | Imagens/comprovantes embutidos em PDF | `LazyImage` baixa via `get_object`, redimensiona com Pillow e embute em ReportLab | **CRÍTICO** — Principal consumidor de CPU, RAM e tempo de resposta |

---

## 3. Estudo de Viabilidade: Google Drive (5 TB) vs. Cloudflare R2

### 3.1. Como funcionaria o Google Drive como storage
Com a **Google Drive API v3** (`google-api-python-client`), a plataforma criaria automaticamente uma estrutura organizada de pastas no seu Drive de 5 TB, por exemplo:
```text
UMP Gestão/
 ├── {Nome da Organização}/
 │    ├── 2026/
 │    │    ├── Comprovantes/
 │    │    │    ├── 01-Janeiro/
 │    │    │    └── 02-Fevereiro/
 │    │    ├── Atividades/
 │    │    ├── Congressos/
 │    │    └── Relatorios/
```
Ao salvar um arquivo no Drive, o banco de dados guarda o `drive_file_id` e a URL de visualização direta:
- **Visualização no navegador (sem baixar pelo servidor):** `https://drive.google.com/file/d/{FILE_ID}/view` ou `/preview` (abre PDFs, JPGs e PNGs nativamente no visualizador do Google Drive, com zoom, impressão e download opcionais pelo próprio usuário).

### 3.2. Limitações Técnicas Reais do Google Drive (Pontos de Atenção)

Antes de migrar, é fundamental conhecer 4 restrições técnicas reais da plataforma do Google:

1. **Bloqueio de hotlink para tags `<img src="...">` (desde jan/2024):**
   - Links antigos como `drive.google.com/uc?export=view&id=...` passaram a falhar com erros de cookie/CORB em vários navegadores.
   - Alternativas como `lh3.googleusercontent.com/d/{ID}` ou `drive.google.com/thumbnail?id={ID}&sz=w800` funcionam parcialmente, mas **não têm garantia de SLA de CDN** e podem retornar HTTP `403`/`429` quando uma página renderiza muitos avatares ou fotos simultaneamente (ex.: lista de sócios, mapa, votação de eleição).
2. **Armadilha de Autenticação com os 5 TB:**
   - **Service Accounts** (contas de serviço) **não possuem espaço de armazenamento próprio** e não conseguem gravar arquivos na raiz ("Meu Drive") de uma conta Google pessoal usando os 5 TB dela.
   - **Soluções válidas:**
     - Se a conta de 5 TB for **Google Workspace (empresarial/educacional):** criar um **Drive Compartilhado (Shared Drive)** e adicionar a Service Account como Gerente de Conteúdo. É o cenário mais estável e seguro.
     - Se a conta de 5 TB for **Google One pessoal:** usar **OAuth 2.0 com Refresh Token** (com o app publicado em produção no Google Cloud Console — se ficar em modo *Testing*, o refresh token expira a cada 7 dias e quebra todos os uploads!).
3. **Latência e Rate Limits da API:**
   - Upload no Google Drive exige criar/resolver pasta + enviar arquivo + definir permissão (`anyone` com link para leitura) = 2 a 3 chamadas HTTP (~400–900 ms). No R2, 1 `PUT` leva ~60 ms.
   - Limite de cota padrão: ~12.000 requisições/minuto por projeto (suficiente para o volume atual, mas exige cuidado com loops).
4. **Exclusão e Lixeira:**
   - Ao excluir um arquivo via API (`files().delete()`), ele é removido permanentemente (ou enviado para a lixeira se usar `update(trashed=True)`). A exclusão precisa estar sempre vinculada ao `drive_file_id` salvo no banco.

### 3.3. Comparativo Direto das 3 Arquiteturas Possíveis

| Critério | Opção A: Híbrida (R2 + Google Drive) ⭐ | Opção B: 100% Google Drive | Opção C: 100% Cloudflare R2 Otimizado |
| :--- | :--- | :--- | :--- |
| **Espaço disponível** | 5 TB (Drive) + 10 GB grátis (R2) | 5 TB (Drive) | 10 GB grátis (depois US$ 0,015/GB/mês) |
| **Velocidade de avatares e logos (`<img>`)** | **Excelente** (~30 ms via CDN R2) | **Ruim/Instável** (risco de 403/429) | **Excelente** (~30 ms via CDN R2) |
| **Visualização de comprovantes/PDFs** | **Excelente** (viewer nativo do Drive) | **Excelente** (viewer nativo do Drive) | **Boa** (abre direto no browser via URL pública/assinada) |
| **Eliminação de PDFs pesados** | **Sim** (links diretos para o Drive) | **Sim** (links diretos para o Drive) | **Sim** (links diretos para o R2) |
| **Acesso humano/backup fácil** | **Sim** (pastas organizadas no seu Drive!) | **Sim** | Não (requer painel Cloudflare) |
| **Complexidade de manutenção** | Média (2 provedores bem separados) | Média (OAuth2/Shared Drive + contorno `<img>`) | **Baixa** (1 único provedor, S3 padrão) |

### 3.4. A Maior Otimização de Todas (Independente do Provedor): Fim dos PDFs Pesados

Hoje, os maiores gargalos de desempenho do sistema são:
1. **`generate_receipts_report` (`finances.py` + `pdf_generator.py`):** no fechamento anual ou de congresso, o servidor baixa **todos** os comprovantes do ano, converte imagens/PDFs e gera um arquivo gigante.
2. **`generate_activity_report` (`activity_reports.py` + `pdf_generator.py`):** baixa todas as fotos das atividades para embutir no PDF e depois **apaga as fotos originais** para não lotar o bucket.

**Nova abordagem proposta:**
- **No Financeiro:**
  - O encerramento gera **apenas o Relatório Financeiro consolidado** (tabelas de receitas, despesas, saldos e QR Code de validação) — texto puro, gerado em **< 1 segundo**, tamanho < 200 KB.
  - Em cada linha da tabela do PDF (e na tela web do Financeiro), cada lançamento com comprovante terá um **link clicável ("Ver Comprovante")** apontando direto para o arquivo no Google Drive (ou R2).
  - Na tela web, um botão **"Abrir Pasta de Comprovantes do Ano"** pode levar direto à pasta compartilhada (somente leitura) no Drive, facilitando auditorias da Comissão de Exame de Contas sem precisar gerar um PDF de 100 MB.
- **Nas Atividades (Presidência):**
  - Com os 5 TB no Drive, **não será mais necessário apagar as fotos originais** após publicar o relatório!
  - O relatório PDF pode trazer o texto das atividades com um botão/link **"Ver Galeria de Fotos"** por atividade (ou embutir no máximo 1–2 miniaturas leves já redimensionadas no upload pelo navegador).
- **No Upload (Client-Side Compression + Direct Upload):**
  - Redimensionar e converter imagens para **WebP/JPEG otimizado direto no navegador do usuário** (usando `<canvas>`) antes de enviar: uma foto de celular de 6 MB vira ~180 KB antes mesmo de sair do celular do usuário! O upload fica **20x mais rápido** e economiza tráfego e CPU do Cloud Run.

---

## 4. Otimização de Banco de Dados e Backend

### 4.1. Falta Crítica de Índices no PostgreSQL

A inspeção de todos os arquivos em `backend/app/models/` mostrou que **apenas `congress.py` e `ump_statistic.py` (somente `access_token`) possuem índices**. Todas as tabelas mais consultadas do sistema estão fazendo *Sequential Scans* (varredura completa da tabela):

| Tabela | Colunas Filtradas Constantemente (Sem Índice Hoje) | Impacto |
| :--- | :--- | :--- |
| `financial_transactions` | `(period_id, transaction_date)`, `(organization_id, transaction_type)` | Consultas de extrato mensal, saldos, ACI e relatórios |
| `financial_periods` | `(organization_id, fiscal_year)` *(tem UniqueConstraint, ok)*, `ready_to_close` | Verificação de períodos prontos em toda tela |
| `members` | `(local_ump_id, is_active)`, `(local_ump_id, member_type)` | Listagem de sócios, estatísticas, eleições, aniversariantes |
| `board_members` | `(organization_id, fiscal_year, is_active)` | Carregado em dashboard, atas, diretoria, relatórios |
| `member_monthly_fees` | `(member_id, reference_month)`, `(local_ump_id, transaction_id)` | Portal do sócio e vínculo financeiro |
| `member_aci_contributions` | `(member_id, fiscal_year)`, `(local_ump_id, transaction_id)` | Controle de ACI |
| `activities` / `activity_photos` | `(organization_id, fiscal_year)` / `activity_id` | Aba presidente e estatísticas por cunho |
| `meetings` / `meeting_attendees` | `(organization_id, started_at)` / `meeting_id` | Secretaria e geração de atas |
| `calendar_events` | `(federation_id, start_date)`, `(local_ump_id, start_date)` | Calendário mensal |
| `election_voters` / `election_votes` | `election_session_id`, `access_code` | Urna eletrônica em tempo real (polling a cada poucos segundos!) |
| `users` / `user_roles` | `organization_id`, `user_id` | Autenticação e permissões em **todas** as requisições |

> **Ganho estimado:** Criar esses índices compostos no PostgreSQL é uma operação não-destrutiva (`CREATE INDEX CONCURRENTLY`) que reduz o tempo de resposta das queries de listagem e dashboard em **50% a 90%** conforme o banco cresce.

### 4.2. Outros Gargalos Reais Encontrados no Backend

1. **Região do Cloud Run (`us-west1` — Oregon, EUA):**
   - Pelos logs de produção (`umpgestaopopb-825585682536.us-west1.run.app`), cada requisição simples (até um `GET /members/birthdays` de 455 B) leva **326 ms a 1.032 ms**.
   - Migrar o serviço do Cloud Run para **`southamerica-east1` (São Paulo)** (e manter o banco na mesma região, se possível) reduz o tempo de ida e volta de rede (RTT) de ~200 ms para ~20 ms.
2. **60+ comandos `ALTER TABLE` no startup (`backend/app/main.py`):**
   - Toda vez que o Cloud Run sobe uma nova instância (*cold start*), `main.py` executa `Base.metadata.create_all` seguido de mais de 60 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
   - **Solução:** usar **Alembic** (que já está instalado no `requirements.txt`!) rodando apenas no momento do deploy, removendo os DDL do startup da API.
3. **Endpoint `/logo-url` retornando Base64 (`federations.py` e `local_umps.py`):**
   - `get_file_base64(federation.logo_url)` faz o servidor baixar a imagem do R2 e enviá-la encodada em JSON (56 KB+ por resposta, ~900 ms).
   - **Solução:** retornar apenas a URL pública da CDN (`{"url": federation.logo_url}`), eliminando o download no servidor.
4. **Queries N+1 e Loops Custosos:**
   - `member_fees.py` (`list_aci_contributions`): executa uma query `FinancialTransaction` **dentro de um `for`** para cada contribuição. Substituir por `LEFT JOIN` ou `WHERE id IN (...)`.
   - `activity_reports.py` (`_activity_out`): gera `get_presigned_url` em loop para cada foto. Se usar URL pública ou Drive viewer link, custo zero.
   - `ump_statistics.py`: múltiplos `.count()` separados e queries repetidas que podem ser consolidados em queries agregadas com `GROUP BY` e `CASE WHEN`.
5. **Pool de Conexões e Workers (`session.py` e `Dockerfile`):**
   - `session.py` usa `pool_size=3, max_overflow=5` e `Dockerfile` roda `uvicorn` com 1 processo padrão e endpoints síncronos (`def`) em threadpool.
   - Além disso, `BackgroundTasks` no Cloud Run com *CPU allocated only during request processing* pode sofrer throttling ou ser encerrado após o retorno HTTP se o container entrar em idle. Para tarefas longas (se ainda existirem), usar **Cloud Tasks** ou habilitar `cpu-always-allocated` / eliminar tarefas pesadas conforme seção 3.4.
6. **Cache em Memória / TTL para Dados Quase Estáticos:**
   - Permissões (`role_permissions`), dados da organização (`/me`) e listas de UMPs Locais mudam raramente, mas são consultados dezenas de vezes por minuto. Um cache leve em memória (ex.: `cachetools.TTLCache` de 60s–300s com invalidação no `PUT`) corta drasticamente a carga no PostgreSQL.

---

## 5. Diagnóstico do Frontend Atual e Modernização da Stack

### 5.1. Principais Problemas do Frontend Atual

O frontend atual é uma aplicação **MPA (Multi-Page Application) em HTML + JS Vanilla** hospedada no Netlify:

- **Arquivos HTML monolíticos enormes:**
  - `congressos.html`: **259 KB** (~5.500+ linhas)
  - `finances.html`: **149 KB** (~3.100 linhas)
  - `eleicoes.html`: **129 KB** (~2.300 linhas)
  - `ump-statistics.html`: **103 KB** (~2.150 linhas)
  - `admin.html`: **90 KB** | `members.html`: **83 KB** | `secretary.html`: **82 KB**
- **Cache totalmente desligado no `netlify.toml`:**
  - Todas as páginas `/*.html`, `/pages/*.html`, `/assets/js/*` e `/assets/css/*` são servidas com `Cache-Control: no-cache, no-store, must-revalidate`. O navegador baixa tudo do zero em cada navegação.
- **Overhead em toda troca de aba (`router.v3.js`):**
  - Como cada clique na sidebar executa `window.location.href = item.path`, o navegador destrói toda a página, recarrega CSS/JS/fontes e o `renderShell()` dispara novamente chamadas de rede (`/me`, `/permissions`, `/my-organizations`, `/anniversaries`, `/periods-ready`).
- **Manutenção difícil:** HTML, CSS inline e JS misturados no mesmo arquivo dificultam reaproveitamento de componentes (modais, tabelas, upload de foto, filtros) e aumentam o risco de regressões.

### 5.2. Comparativo de Stacks Modernas para Refatoração

| Stack | Prós para este Projeto | Contras | Recomendação |
| :--- | :--- | :--- | :--- |
| **React + TypeScript + Vite + Tailwind CSS + TanStack Query + shadcn/ui** | **Melhor equilíbrio.** SPA ultrarrápida (troca de aba instantânea em 0 ms), cache automático de APIs (TanStack Query), code-splitting por página (cada tela carrega só ~30 KB com cache imutável), tipagem segura com TypeScript, componentes acessíveis e leves, deploy gratuito no Netlify/Cloudflare Pages. Mantém o backend FastAPI 100% reaproveitado. | Curva inicial de setup do projeto e migração tela a tela | ⭐ **Recomendação Principal** |
| **Vue 3 + TypeScript + Vite + Pinia + Vue Query + Tailwind** | Sintaxe de templates muito próxima do HTML atual, excelente performance, leve e organizado. | Ecossistema de bibliotecas prontas um pouco menor que React | Boa alternativa se preferir templates estilo HTML |
| **Next.js (App Router)** | Excelente para SEO, páginas públicas e SSR. | Adiciona camada de servidor Node.js desnecessária para um sistema administrativo 95% autenticado (já existe FastAPI). | Não necessário neste momento |

### 5.3. Por que **React + Vite + TanStack Query** transforma a velocidade percebida?

1. **Navegação Instantânea (SPA):** A sidebar, o header, o perfil do usuário, a logo e as permissões carregam **1 única vez no login**. Trocar de *Financeiro* para *Congressos* ou *Estatísticas* não recarrega a página nem repete 6 chamadas de API.
2. **Cache Inteligente (TanStack Query):** Ao voltar para uma aba visitada há 30 segundos, os dados aparecem **instantaneamente** na tela enquanto uma revalidação silenciosa roda em segundo plano.
3. **Assets com Hash Imutável:** O Vite gera arquivos como `finances-a8f3d2.js` que podem usar `Cache-Control: public, max-age=31536000, immutable` no Netlify — eliminando o problema de cache antigo sem precisar desligar o cache do navegador.
4. **Convivência Pacífica (Migração Incremental):** Como o backend FastAPI já é totalmente desacoplado via REST API (`/api/...`), o novo frontend pode nascer em paralelo (ex.: pasta `frontend-v2/` ou subdomínio de testes) e ir substituindo o atual sem interromper o uso das UMPs e Federações.

---

## 6. Roteiro Recomendado de Execução (Por Fases)

Para obter o máximo de resultado com o menor risco de quebrar a operação atual:

### Fase 1 — Ganhos Rápidos e Alto Impacto (1 a 3 dias)
*Sem trocar stack e sem migrar storage ainda — alívio imediato de lentidão:*
1. **Criar índices no PostgreSQL** nas tabelas listadas na Seção 4.1.
2. **Remover `get_file_base64()`** dos endpoints `/logo-url` (`federations.py` e `local_umps.py`), retornando apenas a URL pública CDN.
3. **Mover migrações `ALTER TABLE`** do `main.py` para Alembic (acelera cold start).
4. **Avaliar migração da região do Cloud Run** para `southamerica-east1` (São Paulo) — ganho imediato de ~180–200 ms em **todas** as requisições.
5. **Corrigir queries N+1** mais evidentes (`member_fees.py`, `ump_statistics.py`, `activity_reports.py`).

### Fase 2 — Otimização de Arquivos e Integração Google Drive (1 a 2 semanas)
*Resolve definitivamente o gargalo de arquivos e aproveita os 5 TB:*
1. **Validar o tipo de conta Google (5 TB):**
   - Confirmar se é Google Workspace (usar *Shared Drive* + Service Account) ou Google One Pessoal (usar OAuth2 publicado com Refresh Token seguro no Secret Manager / `.env`).
2. **Criar camada abstrata de storage (`StorageProvider`):**
   - Manter **Cloudflare R2** para assets leves de UI (`logos`, `avatares`, `pix-qr`).
   - Integrar **Google Drive API v3** (`google_drive_storage.py`) para **comprovantes financeiros, fotos de atividades, documentos de congressos e PDFs**.
   - Garantir que `delete_file` remova corretamente o arquivo do Drive pelo `file_id` quando um lançamento/foto/documento for excluído.
3. **Refatorar a geração de relatórios pesados:**
   - **Financeiro:** eliminar o `generate_receipts_report` (que baixa todos os comprovantes) e incluir links clicáveis diretos para visualização no Drive no relatório financeiro leve + botão de visualizar comprovante/pasta na tela.
   - **Atividades:** manter as fotos no Drive sem apagá-las na publicação e colocar botões/links para galeria no relatório e na interface.
4. **Compressão client-side de imagens** antes do upload (Canvas → WebP/JPEG máx. 1200px).

### Fase 3 — Modernização Gradual do Frontend (3 a 6 semanas)
*Transforma a experiência do usuário e facilita futuras evoluções:*
1. Criar projeto **React + TypeScript + Vite + Tailwind CSS + TanStack Query + shadcn/ui** apontando para a API FastAPI existente.
2. Construir o **Shell único** (Login, seleção de organização, Sidebar, BottomNav mobile, Permissões, Cache de perfil).
3. Migrar módulos por ordem de uso/complexidade:
   - **Lote 1:** Dashboard, Perfil, Diretoria, Avisos, Calendário.
   - **Lote 2:** Sócios/Delegados, UMPs Locais, Secretaria (Atas), Presidência (Atividades).
   - **Lote 3:** Financeiro, Estatísticas UMP/UPH, Eleições.
   - **Lote 4:** Congressos, Admin e Páginas Públicas (`votar.html`, `codigos.html`, `credencial.html`, `validar.html`).

---

## 7. Próximos Passos (Decisões para Alinhar)

Para iniciarmos qualquer implementação quando você autorizar, vale confirmar:
1. A sua conta de **5 TB do Google Drive** é **Google Workspace** (domínio próprio/empresarial com suporte a *Drives Compartilhados*) ou **Google One Pessoal** (`@gmail.com`)?
2. Você concorda com a **Arquitetura Híbrida** (manter apenas logos e avatares no R2 gratuito para carregamento instantâneo em `<img>`, e levar todos os comprovantes, fotos de atividades e documentos para o Google Drive)?
3. No **Relatório de Encerramento Financeiro**, podemos substituir o PDF gigante de comprovantes por **links clicáveis individuais por lançamento + link da pasta do ano no Drive**?
4. Deseja começar pelos **Ganhos Rápidos da Fase 1** (índices no banco, fim do Base64 no `/logo-url`, otimização de queries) antes de mexer no storage e no frontend?
