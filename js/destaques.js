/**
 * "Imóveis em destaque" (home): inclui os imóveis publicados no banco
 * Fran Pereira Corretora
 *
 * Lê a view pública corretora_imoveis_publicos com um fetch simples (sem a
 * biblioteca do Supabase). Os imóveis com página fixa já estão no HTML.
 * Os mais recentes entram no começo do carrossel.
 * Depende de js/sessao.js (window.FranSessao), carregado antes.
 */

(() => {
    'use strict';

    const trilho = document.getElementById('carouselTrack');
    const sessao = window.FranSessao;
    if (!trilho || !sessao) return;

    async function carregar() {
        const { url, chave } = sessao.config;
        const endereco = `${url}/rest/v1/corretora_imoveis_publicos?select=slug,titulo,fotos&order=publicado_em.desc`;
        const resposta = await fetch(endereco, { headers: { apikey: chave } });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const imoveis = await resposta.json();

        const fragmento = document.createDocumentFragment();
        imoveis.forEach((imovel) => {
            const capa = (imovel.fotos || [])[0];
            if (!capa) return;

            const link = document.createElement('a');
            link.href = `imoveis/detalhe.html?i=${encodeURIComponent(imovel.slug)}`;
            link.className = 'galeria-item';

            const img = document.createElement('img');
            img.src = sessao.urlArquivo(capa.caminho);
            img.alt = capa.alt || imovel.titulo;
            img.loading = 'lazy';

            const selo = document.createElement('div');
            selo.className = 'galeria-badge';
            selo.textContent = imovel.titulo;

            link.append(img, selo);
            fragmento.append(link);
        });
        trilho.prepend(fragmento);
    }

    carregar().catch((erro) => console.warn('[Destaques] Imóveis do banco não carregados:', erro));
})();
