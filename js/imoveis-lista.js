/**
 * Lista de imóveis da área restrita (editar, ver no site e excluir)
 * Fran Pereira Corretora
 *
 * Depende de js/sessao.js (window.FranSessao), carregado antes.
 */

(() => {
    'use strict';

    const sessao = window.FranSessao;
    const lista = document.getElementById('listaImoveis');
    const status = document.getElementById('statusLista');
    const aviso = document.getElementById('avisoLista');
    if (!sessao || !lista) return;

    const SITUACOES = {
        rascunho: 'Rascunho',
        publicado: 'Publicado',
        vendido: 'Vendido/alugado'
    };

    const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        if (classe) el.className = classe;
        if (texto !== undefined) el.textContent = texto;
        return el;
    }

    function mostrarAviso(texto, tipo) {
        aviso.textContent = texto;
        aviso.className = `form-alerta form-alerta--${tipo}`;
        aviso.hidden = false;
    }

    function urlNoSite(imovel) {
        return imovel.pagina_fixa
            ? `../${imovel.pagina_fixa}`
            : `../imoveis/detalhe.html?i=${encodeURIComponent(imovel.slug)}`;
    }

    function montarItem(imovel) {
        const li = criar('li', 'imovel-item');

        const capa = criar('div', 'imovel-item-capa');
        const primeira = (imovel.fotos || [])[0];
        if (primeira) {
            const img = criar('img');
            img.src = sessao.urlArquivo(primeira.caminho);
            img.alt = '';
            img.loading = 'lazy';
            capa.append(img);
        } else {
            capa.append(criar('span', 'imovel-item-sem-foto', imovel.pagina_fixa ? 'Página fixa' : 'Sem foto'));
        }

        const info = criar('div', 'imovel-item-info');
        const topo = criar('p', 'imovel-item-topo');
        topo.append(
            criar('span', 'imovel-item-codigo', imovel.codigo),
            criar('span', `selo-situacao selo-situacao--${imovel.situacao}`, SITUACOES[imovel.situacao] || imovel.situacao)
        );
        if (imovel.pagina_fixa) topo.append(criar('span', 'selo-situacao selo-situacao--fixa', 'Página fixa'));

        const titulo = criar('h2', 'imovel-item-titulo', imovel.titulo);
        const detalhes = [
            imovel.preco ? moeda.format(imovel.preco) : null,
            imovel.proprietario ? `Proprietário: ${imovel.proprietario.nome}` : 'Sem proprietário'
        ].filter(Boolean).join(' · ');

        const acoes = criar('div', 'imovel-item-acoes');
        const editar = criar('a', 'btn-secundario', imovel.pagina_fixa ? 'Editar proprietário' : 'Editar');
        editar.href = `cadastro-imovel.html?id=${encodeURIComponent(imovel.id)}`;
        acoes.append(editar);

        if (imovel.situacao === 'publicado' || !imovel.pagina_fixa) {
            const ver = criar('a', 'btn-secundario', imovel.situacao === 'publicado' ? 'Ver no site' : 'Pré-visualizar');
            ver.href = urlNoSite(imovel);
            ver.target = '_blank';
            ver.rel = 'noopener';
            acoes.append(ver);
        }

        if (!imovel.pagina_fixa) {
            const excluir = criar('button', 'btn-remover', 'Excluir');
            excluir.type = 'button';
            excluir.addEventListener('click', () => excluirImovel(imovel, excluir));
            acoes.append(excluir);
        }

        info.append(topo, titulo, criar('p', 'imovel-item-detalhes', detalhes), acoes);
        li.append(capa, info);
        return li;
    }

    async function excluirImovel(imovel, botao) {
        const confirmar = window.confirm(
            `Excluir o imóvel ${imovel.codigo} (${imovel.titulo})?\n\n` +
            'O cadastro, as fotos e o vídeo serão apagados e não será possível desfazer. ' +
            'O proprietário continua cadastrado.'
        );
        if (!confirmar) return;

        botao.disabled = true;
        botao.textContent = 'Excluindo…';
        try {
            const cliente = await sessao.obterCliente();
            // Primeiro o registro (o site deixa de mostrar o imóvel), depois os arquivos
            const { error } = await cliente.from('corretora_imoveis').delete().eq('id', imovel.id);
            if (error) throw error;

            const bucket = cliente.storage.from(sessao.config.bucket);
            const { data: arquivos } = await bucket.list(imovel.id, { limit: 100 });
            const caminhos = (arquivos || []).map((a) => `${imovel.id}/${a.name}`);
            if (caminhos.length) {
                const { error: erroArquivos } = await bucket.remove(caminhos);
                if (erroArquivos) console.warn('[Lista] Arquivos não apagados:', erroArquivos);
            }

            mostrarAviso(`Imóvel ${imovel.codigo} excluído.`, 'sucesso');
            carregar();
        } catch (erro) {
            console.error('[Lista] Falha ao excluir:', erro);
            mostrarAviso('Não foi possível excluir o imóvel. Confira sua conexão e tente novamente.', 'erro');
            botao.disabled = false;
            botao.textContent = 'Excluir';
        }
    }

    async function carregar() {
        status.hidden = false;
        status.textContent = 'Carregando imóveis…';
        try {
            const cliente = await sessao.obterCliente();
            const { data, error } = await cliente
                .from('corretora_imoveis')
                .select('id, codigo, slug, titulo, situacao, pagina_fixa, preco, fotos, proprietario:corretora_proprietarios(nome)')
                .order('codigo');
            if (error) throw error;

            lista.innerHTML = '';
            data.forEach((imovel) => lista.append(montarItem(imovel)));
            status.textContent = data.length ? '' : 'Nenhum imóvel cadastrado ainda.';
            status.hidden = data.length > 0;
        } catch (erro) {
            console.error('[Lista] Falha ao carregar:', erro);
            status.textContent = 'Não foi possível carregar os imóveis. Confira sua conexão e recarregue a página.';
        }
    }

    sessao.pronto.then((resultado) => {
        if (!resultado || resultado.estado !== 'equipe') return;

        const salvo = new URLSearchParams(window.location.search).get('salvo');
        if (salvo) {
            mostrarAviso(`Imóvel ${salvo} salvo.`, 'sucesso');
            window.history.replaceState(null, '', window.location.pathname);
        }
        carregar();
    });
})();
