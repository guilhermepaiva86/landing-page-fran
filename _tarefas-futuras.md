# Tarefas futuras — site Fran Pereira Corretora

Levantadas em 06/12/2026, depois da publicação das melhorias de SEO, GA4 e URLs descritivas.
Arquivos com `_` no início não são publicados pelo GitHub Pages.

## No código

- [x] **Nome único da marca.** Padronizado como "Fran Pereira Corretora" em todo o site; CNPJ removido do site (08/12/2026).
- [ ] **Trocar o e-mail de contato (iniciada em 16/12/2026).** O atual lembra a razão social; quando o novo e-mail estiver definido, substituir no rodapé das 4 páginas, no JSON-LD da home e no `llms.txt` (e nos perfis externos).
- [x] **Imagem de compartilhamento da home em 1200×630.** `compartilhamento-home.jpg`: logo off-white sobre fundo vinho (09/12/2026).
- [ ] **Largura e altura nas imagens (proposta em 16/12/2026).** As fotos do carrossel e das galerias não causam "pulo" (o cartão já reserva o espaço com `aspect-ratio`). Faltam `width`/`height` no logo do cabeçalho e no logo do rodapé das 3 páginas de imóveis. Testar no navegador: foi uma mudança desse tipo que deixou a foto da Fran elíptica.
- [x] **A Fran como pessoa no JSON-LD.** `Person` (Fran Pereira, corretora de imóveis, credencial CRECI 307546) ligado ao `RealEstateAgent` como fundadora (16/12/2026).
- [x] **Vídeos.** Recomprimidos em H.264 com início rápido: `imovel1/tour-condominio.mp4` 3,7 → 1,4 MB e `imovel3/tour.mp4` 6,4 → 3,3 MB (16/12/2026).
- [x] **Fotos sem uso.** Apagadas de `imovel2/` (`10`, `11`, `3`, `5`, `6`, `Escritorio`) e `imovel3/` (`11`, `12`, `3`, `Closet`) (16/12/2026).
- [ ] **Depoimentos reais.** Publicar depoimentos em texto (nome ou iniciais e contexto) na seção hoje comentada no `index.html`.

## Novas funcionalidades

- [ ] **Área logada (restrita à equipe).**
  - **CRM:** cadastro e acompanhamento de clientes e contatos (leads do WhatsApp, interesses, histórico de atendimento).
  - **Cadastro de imóveis:** criar e editar imóveis por formulário, gerando as páginas públicas (fotos, valores, dados estruturados, sitemap e `llms.txt`) sem editar HTML à mão.
  - **Dados do proprietário na página do imóvel:** visíveis somente para quem estiver logado.
  - Pontos de atenção para o planejamento:
    - O site hoje é estático no GitHub Pages e o repositório é público: login e dados exigem um backend com autenticação e banco de dados (ex.: Supabase ou Firebase), e nenhum dado de cliente ou proprietário pode ficar no HTML, no JavaScript público ou no repositório.
    - LGPD: dados pessoais de proprietários e clientes precisam de controle de acesso, finalidade definida e forma de exclusão.
    - A área logada não deve ser indexada (`noindex` e bloqueio no `robots.txt`).

## Fora do código

- [x] **Google Search Console.** Propriedade verificada, `sitemap.xml` enviado e indexação solicitada para a home e as 3 páginas novas dos imóveis (08/12/2026).
- [x] **GA4.** Search Console vinculado ao GA4 e `generate_lead` marcado como **evento-chave** (08/12/2026).
- [ ] **Acompanhar a indexação (até ~29/12/2026).** No relatório **Páginas**, as 4 páginas devem estar "Indexadas" e os endereços antigos (`imovel1/2/3.html`) como "Excluída pela tag 'noindex'". Em **Desempenho**, observar as primeiras buscas e, em **Melhorias**, conferir se Breadcrumbs está sem erros.
- [ ] **Acesso da Fran.** No Search Console (Configurações → Usuários e permissões) e no GA4, adicionar a conta Google da Fran como proprietária/administradora.
- [ ] **Redirecionamento 301.** `franpereiraimoveis.com.br` hoje redireciona com 302 (temporário). Trocar para 301 no painel do registro do domínio.
- [ ] **Google Perfil da Empresa.** Criar ou otimizar com categoria "Corretor de imóveis", área de atendimento Mogi das Cruzes, telefone, link do site e fotos reais.
- [ ] **Avaliações no Google.** Pedir avaliações a clientes atendidos; elas pesam no Google Maps e nas respostas das IAs.
- [ ] **Dados iguais em todo lugar.** Mesmo nome, região e telefone no site, Instagram, Google Perfil, LinkedIn, portais (ZAP, VivaReal, Imovelweb) e cadastro no CRECI-SP.
