# Tarefas futuras — SEO e posicionamento em IA

Levantadas em 06/12/2026, depois da publicação das melhorias de SEO, GA4 e URLs descritivas.
Arquivos com `_` no início não são publicados pelo GitHub Pages.

## No código

- [ ] **Nome único da marca.** As páginas de imóveis ainda usam "Fran Soluções Imobiliárias" (alt do logo no cabeçalho e comentários), enquanto a home, o rodapé e o JSON-LD usam "Fran Pereira Corretora". Escolher um nome e aplicar em todo o site e nos perfis externos.
- [ ] **Imagem de compartilhamento da home em 1200×630.** Hoje é `logo-secundaria-vinho.png` (1080×1350, vertical), que aparece cortada nos cards grandes do WhatsApp e das redes.
- [ ] **Largura e altura nas fotos.** O carrossel da home e as galerias dos imóveis não declaram `width`/`height`, o que faz a página "pular" ao carregar (CLS). Testar no navegador: foi uma mudança desse tipo que deixou a foto da Fran elíptica.
- [ ] **A Fran como pessoa no JSON-LD.** Adicionar um `Person` (Fran Pereira, corretora, CRECI 307546) ligado ao `RealEstateAgent`, para reforçar autoridade (E-E-A-T).
- [ ] **Fonte Mango Dream Medium.** Adicionar o arquivo `.woff2` em `assets/fonts/` com `@font-face`; hoje os títulos aparecem em Inter (fallback).
- [ ] **Vídeos.** Comprimir `imovel1/tour-condominio.mp4` (3,7 MB) e `imovel3/tour.mp4` (6,2 MB).
- [ ] **Fotos sem uso.** Avaliar `imovel2/` (`10`, `11`, `3`, `5`, `6`, `Escritorio`) e `imovel3/` (`11`, `12`, `3`, `Closet`): usar na galeria ou apagar.
- [ ] **Depoimentos reais.** Publicar depoimentos em texto (nome ou iniciais e contexto) na seção hoje comentada no `index.html`.
- [ ] **Conteúdo local (opcional).** 2 ou 3 textos informativos, por exemplo "Condomínios fechados em Mogi das Cruzes: o que avaliar antes de comprar".

## Fora do código

- [ ] **Google Search Console.** Adicionar `https://franpereiracorretora.com.br/`, verificar a propriedade (pelo DNS ou pela meta tag, que pode ser colocada no site) e enviar `sitemap.xml`. Depois, pedir a reindexação das 3 páginas novas dos imóveis.
- [ ] **GA4.** Marcar o evento `generate_lead` como **evento-chave** (Administrador → Eventos) para medir os contatos pelo WhatsApp.
- [ ] **Redirecionamento 301.** `franpereiraimoveis.com.br` hoje redireciona com 302 (temporário). Trocar para 301 no painel do registro do domínio.
- [ ] **Google Perfil da Empresa.** Criar ou otimizar com categoria "Corretor de imóveis", área de atendimento Mogi das Cruzes, telefone, link do site e fotos reais.
- [ ] **Avaliações no Google.** Pedir avaliações a clientes atendidos; elas pesam no Google Maps e nas respostas das IAs.
- [ ] **Dados iguais em todo lugar.** Mesmo nome, região e telefone no site, Instagram, Google Perfil, LinkedIn, portais (ZAP, VivaReal, Imovelweb) e cadastro no CRECI-SP.
