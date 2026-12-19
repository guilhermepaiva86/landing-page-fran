/**
 * Cartão do proprietário nas páginas dos imóveis (só para a equipe logada)
 * Fran Pereira Corretora
 *
 * A página indica o imóvel com data-imovel="<slug>" no <body>. Os dados vêm
 * do Supabase (tabela corretora_imoveis + corretora_proprietarios, protegidas
 * por RLS): nada do proprietário fica no HTML.
 * Depende de js/sessao.js, carregado antes.
 */

(() => {
    'use strict';

    const slug = document.body.dataset.imovel;
    if (!slug || !window.FranSessao) return;

    const sessao = window.FranSessao;
    const CADASTRO = new URL('../area-restrita/cadastro-imovel.html', document.currentScript.src).href;

    function criar(tag, classe, texto) {
        const el = document.createElement(tag);
        if (classe) el.className = classe;
        if (texto !== undefined) el.textContent = texto;
        return el;
    }

    // "(11) 99999-9999" -> "5511999999999" (sem DDI, assume Brasil)
    function linkWhatsApp(telefone) {
        let digitos = String(telefone).replace(/\D/g, '');
        if (digitos.length === 10 || digitos.length === 11) digitos = '55' + digitos;
        return digitos.length >= 12 ? `https://wa.me/${digitos}` : null;
    }

    function linha(rotulo, conteudo) {
        const item = criar('div', 'proprietario-linha');
        item.append(criar('dt', '', rotulo));
        const valor = criar('dd');
        valor.append(conteudo);
        item.append(valor);
        return item;
    }

    function montarCartao(imovel) {
        const secao = criar('section', 'proprietario-section');
        secao.setAttribute('aria-labelledby', 'proprietarioTitulo');
        const container = criar('div', 'container');
        const cartao = criar('div', 'cartao-proprietario');

        const cabecalho = criar('div', 'proprietario-cabecalho');
        const titulo = criar('h2', '', 'Proprietário');
        titulo.id = 'proprietarioTitulo';
        cabecalho.append(titulo, criar('span', 'proprietario-aviso', 'Visível só para a equipe'));
        cartao.append(cabecalho);

        if (!imovel) {
            cartao.append(criar('p', 'proprietario-vazio', 'Este imóvel ainda não está cadastrado no banco de dados.'));
        } else {
            const dono = imovel.proprietario;
            if (!dono) {
                cartao.append(criar('p', 'proprietario-vazio', 'Nenhum proprietário cadastrado para este imóvel.'));
            } else {
                const lista = criar('dl', 'proprietario-dados');
                lista.append(linha('Nome', dono.nome));

                if (dono.telefone) {
                    const wa = linkWhatsApp(dono.telefone);
                    let conteudo = document.createTextNode(dono.telefone);
                    if (wa) {
                        conteudo = criar('a', '', dono.telefone);
                        conteudo.href = wa;
                        conteudo.target = '_blank';
                        conteudo.rel = 'noopener noreferrer';
                    }
                    lista.append(linha('WhatsApp', conteudo));
                }
                if (dono.email) {
                    const email = criar('a', '', dono.email);
                    email.href = `mailto:${dono.email}`;
                    lista.append(linha('E-mail', email));
                }
                if (dono.observacoes) {
                    lista.append(linha('Observações', criar('span', 'proprietario-obs', dono.observacoes)));
                }
                cartao.append(lista);
            }

            const editar = criar('a', 'proprietario-editar', dono ? 'Editar' : 'Cadastrar proprietário');
            editar.href = `${CADASTRO}?id=${encodeURIComponent(imovel.id)}#blocoProprietario`;
            const rodape = criar('p', 'proprietario-rodape', `Código ${imovel.codigo} · `);
            rodape.append(editar);
            cartao.append(rodape);
        }

        container.append(cartao);
        secao.append(container);
        return secao;
    }

    async function mostrar() {
        const resultado = await sessao.pronto;
        if (!resultado || resultado.estado !== 'equipe') return;

        try {
            const cliente = await sessao.obterCliente();
            const { data, error } = await cliente
                .from('corretora_imoveis')
                .select('id, codigo, proprietario:corretora_proprietarios(nome, telefone, email, observacoes)')
                .eq('slug', slug)
                .maybeSingle();
            if (error) throw error;

            const cartao = montarCartao(data);
            const hero = document.querySelector('.imovel-hero');
            if (hero) hero.after(cartao);
            else document.querySelector('main').prepend(cartao);
        } catch (erro) {
            console.error('[Proprietário] Falha ao carregar:', erro);
        }
    }

    // Na página-modelo, o título é montado depois: espera o conteúdo ficar pronto
    if (document.body.hasAttribute('data-imovel-dinamico')) {
        document.addEventListener('fran:imovel-pronto', mostrar, { once: true });
    } else {
        mostrar();
    }
})();
