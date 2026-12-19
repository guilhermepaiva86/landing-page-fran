# Tarefas futuras — site Fran Pereira Corretora

Levantadas em 06/12/2026, depois da publicação das melhorias de SEO, GA4 e URLs descritivas.
Arquivos com `_` no início não são publicados pelo GitHub Pages.

## No código

- [x] **Nome único da marca.** Padronizado como "Fran Pereira Corretora" em todo o site; CNPJ removido do site (08/12/2026).
- [ ] **Trocar o e-mail de contato (iniciada em 16/12/2026).** O atual lembra a razão social; quando o novo e-mail estiver definido, substituir no rodapé das 4 páginas, no JSON-LD da home e no `llms.txt` (e nos perfis externos).
- [x] **Imagem de compartilhamento da home em 1200×630.** `compartilhamento-home.jpg`: logo off-white sobre fundo vinho (09/12/2026).
- [x] **Largura e altura nas imagens.** As fotos do carrossel e das galerias não causam "pulo" (o cartão já reserva o espaço com `aspect-ratio`); `width`/`height` incluídos nos logos do cabeçalho e do rodapé das 3 páginas de imóveis, conferidos no navegador (16/12/2026).
- [x] **A Fran como pessoa no JSON-LD.** `Person` (Fran Pereira, corretora de imóveis, credencial CRECI 307546) ligado ao `RealEstateAgent` como fundadora (16/12/2026).
- [x] **Vídeos.** Recomprimidos em H.264 com início rápido: `imovel1/tour-condominio.mp4` 3,7 → 1,4 MB e `imovel3/tour.mp4` 6,4 → 3,3 MB (16/12/2026).
- [x] **Fotos sem uso.** Apagadas de `imovel2/` (`10`, `11`, `3`, `5`, `6`, `Escritorio`) e `imovel3/` (`11`, `12`, `3`, `Closet`) (16/12/2026).
- [ ] **Depoimentos reais.** Publicar depoimentos em texto (nome ou iniciais e contexto) na seção hoje comentada no `index.html`.

## Novas funcionalidades

- [ ] **Área logada (restrita à equipe).** Backend no Supabase, no mesmo projeto do leitor-faturas: tudo da corretora usa o prefixo `corretora_` (SQL em `supabase/`). Login com e-mail e senha; usuários criados no painel (Authentication → Users) e liberados na tabela `corretora_equipe`.
  - [x] **Fase 0 — Equipe e Supabase** (17/12/2026): `supabase/01-equipe.sql` rodado, usuário da Fran criado, cadastro público desligado.
  - [x] **Fase 1 — Login e menus** (17/12/2026): link discreto "Entrar"/"Sair" no rodapé, `area-restrita/entrar.html`, menus CRM e Cadastro de imóveis na home para a equipe logada (`js/sessao.js`); páginas da área restrita protegidas.
  - [x] **Fase 2 — Proprietários** (18/12/2026): `supabase/02-imoveis-proprietarios.sql` rodado, com FP-001 a FP-003 como páginas fixas; cartão do proprietário (nome, WhatsApp, e-mail, observações) nas páginas dos imóveis, só para a equipe (`js/proprietario.js`).
  - [x] **Fase 3 — Cadastro de imóveis no banco** (18/12/2026): `supabase/03-storage.sql` rodado; lista em `area-restrita/imoveis.html` (editar, ver, excluir); formulário com bloco do proprietário (sem CPF/RG), situação (rascunho/publicado/vendido), slug, fotos e vídeo no Storage; imóveis publicados na página-modelo `imoveis/detalhe.html?i=<slug>` e em "Imóveis em destaque" (`js/destaques.js`). O `localStorage` do protótipo foi descartado.
  - [ ] **Páginas fixas geradas a partir do banco.** A página-modelo é montada no navegador: a prévia no WhatsApp/Instagram mostra a imagem e o título genéricos do site, e o Google lê com menos força. Gerar um HTML fixo por imóvel publicado (ex.: GitHub Action acionada ao salvar), com Open Graph, dados estruturados, `sitemap.xml` e `llms.txt`.
  - [ ] **Tela de proprietários.** Listar, editar e excluir proprietários (LGPD: forma de exclusão dos dados pessoais); hoje só dá para editar pelo cadastro do imóvel.
  - **CRM (página "em construção"; fica para depois da fase 3):** cadastro e acompanhamento de clientes e contatos (leads do WhatsApp, interesses, histórico de atendimento).
  - Pontos de atenção para o planejamento:
    - O repositório é público: nenhum dado de cliente ou proprietário pode ficar no HTML, no JavaScript público ou no repositório.
    - LGPD: dados pessoais de proprietários e clientes precisam de controle de acesso, finalidade definida e forma de exclusão.
    - A área logada não deve ser indexada: `noindex` nas páginas, fora do `sitemap.xml` e sem GA4. Não bloquear no `robots.txt`, senão o Google não lê o `noindex`.

## Fora do código

- [x] **Google Search Console.** Propriedade verificada, `sitemap.xml` enviado e indexação solicitada para a home e as 3 páginas novas dos imóveis (08/12/2026).
- [x] **GA4.** Search Console vinculado ao GA4 e `generate_lead` marcado como **evento-chave** (08/12/2026).
- [ ] **Acompanhar a indexação (até ~29/12/2026).** No relatório **Páginas**, as 4 páginas devem estar "Indexadas" e os endereços antigos (`imovel1/2/3.html`) como "Excluída pela tag 'noindex'". Em **Desempenho**, observar as primeiras buscas e, em **Melhorias**, conferir se Breadcrumbs está sem erros.
- [ ] **Acesso da Fran.** No Search Console (Configurações → Usuários e permissões) e no GA4, adicionar a conta Google da Fran como proprietária/administradora.
- [ ] **Redirecionamento 301.** `franpereiraimoveis.com.br` hoje redireciona com 302 (temporário). Trocar para 301 no painel do registro do domínio.
- [ ] **Google Perfil da Empresa.** Cadastro feito (09/12/2026) com os dados de `_google-perfil-empresa.md`; aguardando a verificação do Google.
- [ ] **Link do Perfil da Empresa no site.** Quando o perfil estiver verificado e aparecer no Google Maps, pegar o link em "Compartilhar" e incluí-lo no `sameAs` do JSON-LD (`index.html`), depois do Instagram, de preferência no formato `https://www.google.com/maps?cid=NUMERO`. Propor a alteração antes de aplicar.
- [ ] **Avaliações no Google.** Depois da verificação, pegar o link "Pedir avaliações" no perfil e enviar aos clientes atendidos; as avaliações pesam no Google Maps e nas respostas das IAs.
- [ ] **Postagens no Perfil da Empresa.** Depois da verificação, fazer uma postagem por imóvel em destaque na aba "Atualizações", com fotos e link para a página do imóvel. Remover a postagem quando o imóvel for vendido.
- [ ] **Dados iguais em todo lugar.** Mesmo nome, região e telefone no site, Instagram, Google Perfil, LinkedIn, portais (ZAP, VivaReal, Imovelweb) e cadastro no CRECI-SP.
