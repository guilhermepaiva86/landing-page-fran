# Tarefas futuras — SEO e posicionamento em IA

Levantadas em 06/12/2026, depois da publicação das melhorias de SEO, GA4 e URLs descritivas.
Arquivos com `_` no início não são publicados pelo GitHub Pages.

## No código

- [x] **Nome único da marca.** Padronizado como "Fran Pereira Corretora" em todo o site; CNPJ removido do site (08/12/2026).
- [ ] **Trocar o e-mail de contato.** O atual lembra a razão social; quando o novo e-mail estiver definido, substituir no rodapé das 4 páginas, no JSON-LD da home e no `llms.txt` (e nos perfis externos).
- [ ] **Imagem de compartilhamento da home em 1200×630.** Hoje é `logo-secundaria-vinho.png` (1080×1350, vertical), que aparece cortada nos cards grandes do WhatsApp e das redes.
- [ ] **Largura e altura nas fotos.** O carrossel da home e as galerias dos imóveis não declaram `width`/`height`, o que faz a página "pular" ao carregar (CLS). Testar no navegador: foi uma mudança desse tipo que deixou a foto da Fran elíptica.
- [ ] **A Fran como pessoa no JSON-LD.** Adicionar um `Person` (Fran Pereira, corretora, CRECI 307546) ligado ao `RealEstateAgent`, para reforçar autoridade (E-E-A-T).
- [ ] **Fonte Mango Dream Medium.** Adicionar o arquivo `.woff2` em `assets/fonts/` com `@font-face`; hoje os títulos aparecem em Inter (fallback).
- [ ] **Vídeos.** Comprimir `imovel1/tour-condominio.mp4` (3,7 MB) e `imovel3/tour.mp4` (6,2 MB).
- [ ] **Fotos sem uso.** Avaliar `imovel2/` (`10`, `11`, `3`, `5`, `6`, `Escritorio`) e `imovel3/` (`11`, `12`, `3`, `Closet`): usar na galeria ou apagar.
- [ ] **Depoimentos reais.** Publicar depoimentos em texto (nome ou iniciais e contexto) na seção hoje comentada no `index.html`.
- [ ] **Conteúdo local (opcional).** 2 ou 3 textos informativos, por exemplo "Condomínios fechados em Mogi das Cruzes: o que avaliar antes de comprar".

## Fora do código

- [x] **Google Search Console.** Propriedade verificada, `sitemap.xml` enviado e indexação solicitada para a home e as 3 páginas novas dos imóveis (08/12/2026).
- [x] **GA4.** Search Console vinculado ao GA4 e `generate_lead` marcado como **evento-chave** (08/12/2026).
- [ ] **Acompanhar a indexação (até ~29/12/2026).** No relatório **Páginas**, as 4 páginas devem estar "Indexadas" e os endereços antigos (`imovel1/2/3.html`) como "Excluída pela tag 'noindex'". Em **Desempenho**, observar as primeiras buscas e, em **Melhorias**, conferir se Breadcrumbs está sem erros.
- [ ] **Acesso da Fran.** No Search Console (Configurações → Usuários e permissões) e no GA4, adicionar a conta Google da Fran como proprietária/administradora.
- [ ] **Redirecionamento 301.** `franpereiraimoveis.com.br` hoje redireciona com 302 (temporário). Trocar para 301 no painel do registro do domínio.
- [ ] **Google Perfil da Empresa.** Criar ou otimizar com categoria "Corretor de imóveis", área de atendimento Mogi das Cruzes, telefone, link do site e fotos reais.
- [ ] **Avaliações no Google.** Pedir avaliações a clientes atendidos; elas pesam no Google Maps e nas respostas das IAs.
- [ ] **Dados iguais em todo lugar.** Mesmo nome, região e telefone no site, Instagram, Google Perfil, LinkedIn, portais (ZAP, VivaReal, Imovelweb) e cadastro no CRECI-SP.
