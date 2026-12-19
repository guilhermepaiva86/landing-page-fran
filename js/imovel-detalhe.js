/**
 * Página-modelo dos imóveis cadastrados no banco (imoveis/detalhe.html?i=<slug>)
 * Fran Pereira Corretora
 *
 * Visitantes: lê a view pública corretora_imoveis_publicos com um fetch simples
 * (sem baixar a biblioteca do Supabase). Equipe logada: se o imóvel não estiver
 * publicado, mostra uma pré-visualização lida da tabela (RLS só libera a equipe).
 * Depende de js/sessao.js (window.FranSessao), carregado antes.
 */

(() => {
    'use strict';

    const sessao = window.FranSessao;
    const $ = (id) => document.getElementById(id);
    const SITE = 'https://franpereiracorretora.com.br';
    const WHATSAPP = '5511993966779';

    const slug = new URLSearchParams(window.location.search).get('i') || '';
    // Usado por js/proprietario.js (cartão do proprietário para a equipe)
    document.body.dataset.imovel = slug;

    const CAMPOS_PUBLICOS = 'slug,codigo,titulo,tipo,finalidade,localizacao,bairro,cidade,uf,preco,condominio,iptu,caracteristicas,descricao,diferenciais,entorno,mapa_url,fotos,video_caminho';

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
    const numeroBR = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        if (classe) el.className = classe;
        if (texto !== undefined && texto !== null) el.textContent = texto;
        return el;
    }

    function definirMeta(seletor, atributo, valor) {
        let meta = document.head.querySelector(seletor);
        if (!meta) {
            meta = document.createElement(seletor.startsWith('link') ? 'link' : 'meta');
            const [, nome, conteudo] = /\[(\w+)="([^"]+)"\]/.exec(seletor);
            meta.setAttribute(nome, conteudo);
            document.head.appendChild(meta);
        }
        meta.setAttribute(atributo, valor);
    }

    /* ======================================================
       LEITURA
    ====================================================== */

    async function buscarPublico() {
        const { url, chave } = sessao.config;
        const endereco = `${url}/rest/v1/corretora_imoveis_publicos?select=${CAMPOS_PUBLICOS}&slug=eq.${encodeURIComponent(slug)}`;
        const resposta = await fetch(endereco, { headers: { apikey: chave } });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const dados = await resposta.json();
        return dados[0] || null;
    }

    // Rascunho ou vendido: só a equipe vê, como pré-visualização
    async function buscarComoEquipe() {
        const resultado = await sessao.pronto;
        if (!resultado || resultado.estado !== 'equipe') return null;
        const cliente = await sessao.obterCliente();
        const { data, error } = await cliente
            .from('corretora_imoveis')
            .select(`${CAMPOS_PUBLICOS},situacao,pagina_fixa`)
            .eq('slug', slug)
            .maybeSingle();
        if (error) throw error;
        return data;
    }

    /* ======================================================
       MONTAGEM DA PÁGINA
    ====================================================== */

    function montarGaleria(imovel) {
        const trilho = $('carouselTrack');
        const fotos = imovel.fotos || [];

        fotos.forEach((foto, i) => {
            const url = sessao.urlArquivo(foto.caminho);
            const item = criar('div', 'galeria-item');
            item.dataset.src = url;
            item.dataset.label = foto.legenda || '';
            const img = criar('img');
            img.src = url;
            img.alt = foto.alt || imovel.titulo;
            img.decoding = 'async';
            if (i === 0) img.fetchPriority = 'high';
            else img.loading = 'lazy';
            item.append(img);
            // Sem legenda, sem selo (senão a galeria mostraria o nome do arquivo)
            if (foto.legenda) item.append(criar('div', 'galeria-badge', foto.legenda));
            trilho.append(item);
        });

        if (imovel.video_caminho) {
            const url = sessao.urlArquivo(imovel.video_caminho);
            const poster = fotos[0] ? sessao.urlArquivo(fotos[0].caminho) : '';
            const item = criar('div', 'galeria-item galeria-item-video');
            item.dataset.video = url;
            item.dataset.label = 'Tour em Vídeo';
            const video = criar('video');
            video.src = url;
            if (poster) video.poster = poster;
            video.muted = true;
            video.playsInline = true;
            video.preload = 'none';
            const play = criar('span', 'video-play-icon', '▶');
            play.setAttribute('aria-hidden', 'true');
            item.append(video, play, criar('div', 'galeria-badge', 'Tour em Vídeo'));
            trilho.append(item);
        }

        // Sem setas quando há só um item
        if (trilho.children.length < 2) {
            $('prevBtn').hidden = true;
            $('nextBtn').hidden = true;
        }
    }

    function cartaoNumero(rotulo, valor, complemento) {
        const card = criar('div', 'numero-card');
        card.append(criar('span', 'numero-rotulo', rotulo));
        const forte = criar('strong', 'numero-valor', `${valor} `);
        if (complemento) forte.append(criar('small', '', complemento));
        card.append(forte);
        return card;
    }

    function montarNumeros(imovel) {
        const c = imovel.caracteristicas || {};
        const grid = $('numerosGrid');
        const n = (v) => v !== null && v !== undefined;

        if (n(c.areaConstruida)) grid.append(cartaoNumero('Área Construída', numeroBR.format(c.areaConstruida), 'm²'));
        if (n(c.areaTotal)) grid.append(cartaoNumero('Área Total', numeroBR.format(c.areaTotal), 'm²'));
        if (c.dimensoes) grid.append(cartaoNumero('Dimensões', c.dimensoes));
        if (n(c.pavimentos)) grid.append(cartaoNumero('Pavimentos', c.pavimentos, c.pavimentosObs ? `(${c.pavimentosObs})` : ''));
        if (n(c.quartos)) {
            let suites = '';
            if (c.suites) suites = c.suites === c.quartos ? '(suítes)' : `(${c.suites} ${c.suites === 1 ? 'suíte' : 'suítes'})`;
            grid.append(cartaoNumero('Quartos', c.quartos, suites));
        }
        if (n(c.banheiros)) grid.append(cartaoNumero('Banheiros', c.banheiros));
        if (n(c.vagas)) grid.append(cartaoNumero('Vagas', c.vagas, c.vagasCobertas ? `${c.vagasCobertas} ${c.vagasCobertas === 1 ? 'coberta' : 'cobertas'}` : ''));

        $('secaoNumeros').hidden = grid.children.length === 0;
    }

    function montarTextos(imovel) {
        const card = $('cardDescricao');
        (imovel.descricao || '')
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean)
            .forEach((paragrafo) => card.append(criar('p', '', paragrafo)));

        const diferenciais = imovel.diferenciais || [];
        diferenciais.forEach((texto) => $('listaDiferenciais').append(criar('li', '', texto)));
        $('secaoDiferenciais').hidden = diferenciais.length === 0;

        const entorno = imovel.entorno || [];
        entorno.forEach((item) => {
            const card = criar('div', 'distancia-card');
            card.append(criar('span', 'distancia-tempo', item.tempo), criar('span', 'distancia-local', item.local));
            $('distanciasGrid').append(card);
        });
        $('secaoEntorno').hidden = entorno.length === 0;

        // Só aceita mapas incorporados do Google Maps
        if (imovel.mapa_url && imovel.mapa_url.startsWith('https://www.google.com/maps/embed')) {
            const iframe = criar('iframe');
            iframe.src = imovel.mapa_url;
            iframe.width = '100%';
            iframe.height = '320';
            iframe.style.border = '0';
            iframe.loading = 'lazy';
            iframe.referrerPolicy = 'no-referrer-when-downgrade';
            iframe.allowFullscreen = true;
            iframe.title = `Mapa da Região - ${imovel.bairro || imovel.localizacao || ''}`;
            $('mapaWrapper').append(iframe);
            $('mapaSubtitulo').textContent = `${imovel.localizacao} (Área aproximada)`;
            $('secaoMapa').hidden = false;
        }
    }

    function montarValores(imovel) {
        const c = imovel.caracteristicas || {};
        const aluguel = imovel.finalidade === 'aluguel';
        const area = imovel.tipo === 'terreno' ? c.areaTotal : c.areaConstruida;
        const card = $('cardFinanceiro');

        if (imovel.preco) {
            $('exibeValor').textContent = moeda.format(imovel.preco) + (aluguel ? '/mês' : '');
            // Valor por m² só para venda (o cálculo é feito por imovel-apresentacao.js)
            if (!aluguel && area) {
                card.dataset.valor = imovel.preco;
                card.dataset.area = area;
                $('linhaM2').hidden = false;
            }
        }

        const detalhes = $('financeiroDetalhes');
        [['Condomínio', imovel.condominio], ['IPTU', imovel.iptu]].forEach(([rotulo, valor]) => {
            if (!valor) return;
            const linha = criar('div', 'financeiro-linha');
            linha.append(criar('span', '', `${rotulo}:`), criar('strong', '', moeda.format(valor)));
            detalhes.append(linha);
        });
        detalhes.hidden = detalhes.children.length === 0;

        // Mensagens do WhatsApp (os links já estão no HTML para o rastreamento do GA4)
        $('btnVisita').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Olá Fran, gostaria de agendar uma visita: ${imovel.titulo} (${imovel.codigo}).`)}`;
        $('waFlutuante').href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Olá Fran, estou vendo a página do imóvel ${imovel.titulo} (${imovel.codigo}) e gostaria de conversar.`)}`;
    }

    function montarSeo(imovel) {
        const c = imovel.caracteristicas || {};
        const urlPagina = `${SITE}/imoveis/detalhe.html?i=${encodeURIComponent(imovel.slug)}`;
        const resumo = (imovel.descricao || '').replace(/\s+/g, ' ').trim();
        const descricao = resumo.length > 155 ? `${resumo.slice(0, 152).trim()}…` : resumo;
        const cidade = imovel.cidade || 'Mogi das Cruzes';

        document.title = `${imovel.titulo} | ${cidade}`;
        definirMeta('meta[name="description"]', 'content', descricao);
        definirMeta('link[rel="canonical"]', 'href', urlPagina);

        const imagens = (imovel.fotos || []).slice(0, 3).map((f) => sessao.urlArquivo(f.caminho));
        const tipos = { casa: 'SingleFamilyResidence', apartamento: 'Apartment', terreno: 'Place', 'sala-comercial': 'Place' };
        const sobre = {
            '@type': tipos[imovel.tipo] || 'Place',
            name: imovel.titulo,
            address: { '@type': 'PostalAddress', addressLocality: cidade, addressRegion: imovel.uf || 'SP', addressCountry: 'BR' }
        };
        if (c.quartos) sobre.numberOfBedrooms = c.quartos;
        const area = imovel.tipo === 'terreno' ? c.areaTotal : c.areaConstruida;
        if (area) sobre.floorSize = { '@type': 'QuantitativeValue', value: area, unitCode: 'MTK' };

        const dados = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'BreadcrumbList',
                    itemListElement: [
                        { '@type': 'ListItem', position: 1, name: 'Início', item: `${SITE}/` },
                        { '@type': 'ListItem', position: 2, name: imovel.titulo, item: urlPagina }
                    ]
                },
                {
                    '@type': 'RealEstateListing',
                    name: `${imovel.titulo}, ${cidade}`,
                    description: resumo,
                    url: urlPagina,
                    image: imagens,
                    offers: {
                        '@type': 'Offer',
                        price: imovel.preco || undefined,
                        priceCurrency: 'BRL',
                        availability: 'https://schema.org/InStock',
                        seller: { '@type': 'RealEstateAgent', name: 'Fran Pereira Corretora', url: `${SITE}/` }
                    },
                    about: sobre
                }
            ]
        };
        const script = criar('script');
        script.type = 'application/ld+json';
        script.textContent = JSON.stringify(dados);
        document.head.appendChild(script);
    }

    function mostrarNaoEncontrado() {
        $('imovelTitulo').textContent = 'Imóvel não encontrado';
        $('imovelNaoEncontrado').hidden = false;
        document.title = 'Imóvel não encontrado | Fran Pereira Corretora';
        definirMeta('meta[name="robots"]', 'content', 'noindex, follow');
    }

    async function iniciar() {
        if (!slug) {
            mostrarNaoEncontrado();
            return;
        }

        let imovel = null;
        let publicado = false; // veio da view pública (anúncio no ar)
        try {
            imovel = await buscarPublico();
            publicado = Boolean(imovel);
            if (!imovel) imovel = await buscarComoEquipe();
        } catch (erro) {
            console.error('[Imóvel] Falha ao carregar:', erro);
            $('imovelTitulo').textContent = 'Não foi possível carregar o imóvel';
            $('imovelNaoEncontrado').hidden = false;
            return;
        }

        if (!imovel) {
            mostrarNaoEncontrado();
            return;
        }

        // Imóvel com página fixa: vai para ela
        if (imovel.pagina_fixa) {
            window.location.replace(`../${imovel.pagina_fixa}`);
            return;
        }

        if (!publicado) {
            const aviso = $('avisoPrevia');
            aviso.textContent = imovel.situacao === 'vendido'
                ? 'Pré-visualização da equipe: imóvel marcado como vendido/alugado, fora do site.'
                : 'Pré-visualização da equipe: este imóvel é um rascunho e não aparece no site.';
            aviso.hidden = false;
            definirMeta('meta[name="robots"]', 'content', 'noindex, nofollow');
        }

        $('imovelTitulo').textContent = imovel.titulo;
        $('imovelLocalizacao').textContent = imovel.localizacao || '';
        $('imovelEndereco').hidden = !imovel.localizacao;

        montarGaleria(imovel);
        montarNumeros(imovel);
        montarTextos(imovel);
        montarValores(imovel);
        if (publicado) montarSeo(imovel); // pré-visualização da equipe não precisa de SEO

        $('conteudoImovel').hidden = false;
        if (window.iniciarApresentacaoImovel) window.iniciarApresentacaoImovel();
        document.dispatchEvent(new CustomEvent('fran:imovel-pronto', { detail: imovel }));
    }

    iniciar();
})();
