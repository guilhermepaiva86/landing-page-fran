/**
 * Sessão da área logada (Supabase)
 * Fran Pereira Corretora
 *
 * O comportamento depende do atributo data-sessao no <body>:
 *   - "publica"  (home): mostra os menus da equipe e troca "Entrar" por "Sair";
 *   - "restrita" (páginas da área restrita): só exibe o conteúdo para a equipe;
 *   - "login"    (entrar.html): nada automático; a página usa window.FranSessao.
 *
 * Desempenho: a biblioteca do Supabase (~220 KB) só é baixada quando existe uma
 * sessão salva neste navegador (ou na tela de login). Visitantes não a baixam.
 *
 * Segurança: este script só controla o que aparece na tela. Quem protege os
 * dados é o RLS no Supabase (ver supabase/*.sql). A chave abaixo é a
 * "publishable", feita para ficar no navegador; a service_role NUNCA entra no site.
 */

(() => {
    'use strict';

    // Projeto do Supabase compartilhado com o leitor-faturas: tudo o que é da
    // corretora usa o prefixo "corretora_" no banco.
    const SUPABASE_URL = 'https://nloaqtmynecdrnapvowp.supabase.co';
    const SUPABASE_CHAVE = 'sb_publishable_ddKApmgnkq9HG4Z3wZRPAw_vAnEmTum';

    // Onde a sessão fica guardada no localStorage deste navegador
    const CHAVE_SESSAO = 'corretora.sessao';

    // Versão fixa + hash de integridade (SRI): o navegador recusa o arquivo se
    // o CDN entregar qualquer coisa diferente. Ao atualizar a versão, recalcule:
    //   curl -sL <src> | openssl dgst -sha384 -binary | openssl base64 -A
    const BIBLIOTECA = {
        src: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js',
        integrity: 'sha384-FwcSWLQVADltHPNUvAcFYVAWQOxfo21+ooyn1d4/w2k41CctUzs4Fn9o3nO11RE7'
    };

    let clientePromessa = null;

    function carregarBiblioteca() {
        if (window.supabase && window.supabase.createClient) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = BIBLIOTECA.src;
            script.integrity = BIBLIOTECA.integrity;
            script.crossOrigin = 'anonymous';
            script.onload = () => resolve();
            script.onerror = () => {
                script.remove();
                reject(new Error('Não foi possível carregar a biblioteca do Supabase.'));
            };
            document.head.appendChild(script);
        });
    }

    function obterCliente() {
        if (!clientePromessa) {
            clientePromessa = carregarBiblioteca().then(() =>
                window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE, {
                    auth: {
                        storageKey: CHAVE_SESSAO,
                        persistSession: true,
                        autoRefreshToken: true,
                        detectSessionInUrl: false
                    }
                })
            );
            // Se falhar (ex.: sem internet), permite tentar de novo depois
            clientePromessa.catch(() => { clientePromessa = null; });
        }
        return clientePromessa;
    }

    function temSessaoSalva() {
        try {
            return Boolean(localStorage.getItem(CHAVE_SESSAO));
        } catch {
            return false;
        }
    }

    /**
     * Confere quem está logado.
     * Retorna { estado, usuario }, com estado:
     *   "anonimo" | "equipe" | "sem-permissao" | "erro"
     */
    async function verificar() {
        if (!temSessaoSalva()) return { estado: 'anonimo', usuario: null };

        try {
            const cliente = await obterCliente();
            const { data: { session } } = await cliente.auth.getSession();
            if (!session) return { estado: 'anonimo', usuario: null };

            const { data, error } = await cliente.rpc('corretora_eh_equipe');
            if (error) throw error;

            return {
                estado: data === true ? 'equipe' : 'sem-permissao',
                usuario: session.user
            };
        } catch (erro) {
            console.error('[Sessão] Falha ao verificar o acesso:', erro);
            return { estado: 'erro', usuario: null };
        }
    }

    // Encerra a sessão só neste aparelho (scope "local"): o celular da Fran,
    // por exemplo, continua conectado.
    async function sair() {
        try {
            const cliente = await obterCliente();
            await cliente.auth.signOut({ scope: 'local' });
        } catch (erro) {
            console.error('[Sessão] Falha ao sair:', erro);
        } finally {
            try { localStorage.removeItem(CHAVE_SESSAO); } catch { /* sem localStorage */ }
        }
    }

    /* ======================================================
       LINK "ENTRAR" / "SAIR" DO RODAPÉ
    ====================================================== */

    function ativarLinkSair(aoSair) {
        document.querySelectorAll('[data-acesso]').forEach((link) => {
            link.textContent = 'Sair';
            link.setAttribute('href', '#');
            link.setAttribute('role', 'button');
            link.addEventListener('click', async (evento) => {
                evento.preventDefault();
                link.textContent = 'Saindo…';
                await sair();
                aoSair();
            });
        });
    }

    /* ======================================================
       PÁGINA PÚBLICA (home): menus da equipe
    ====================================================== */

    async function mostrarMenusEquipe() {
        const resultado = await verificar();

        if (resultado.estado === 'equipe') {
            document.documentElement.classList.add('equipe-logada');
            document.querySelectorAll('[data-equipe]').forEach((el) => { el.hidden = false; });
            ativarLinkSair(() => window.location.reload());
        } else if (resultado.estado === 'sem-permissao') {
            // Conta que não é da equipe (ex.: usuário do leitor-faturas): encerra em silêncio
            await sair();
        }
        return resultado;
    }

    /* ======================================================
       PÁGINA RESTRITA: só a equipe vê o conteúdo
    ====================================================== */

    function mostrarAvisoAcesso(aviso, texto, comBotaoSair) {
        aviso.textContent = '';
        aviso.classList.add('aviso-acesso--erro');
        aviso.setAttribute('role', 'alert');

        const paragrafo = document.createElement('p');
        paragrafo.textContent = texto;
        aviso.appendChild(paragrafo);

        if (comBotaoSair) {
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.className = 'btn-secundario';
            botao.textContent = 'Sair e entrar com outra conta';
            botao.addEventListener('click', async () => {
                botao.disabled = true;
                await sair();
                window.location.reload();
            });
            aviso.appendChild(botao);
        }
    }

    async function protegerPagina() {
        const aviso = document.getElementById('avisoAcesso');
        const resultado = await verificar();

        if (resultado.estado === 'anonimo') {
            const volta = window.location.pathname + window.location.search + window.location.hash;
            window.location.replace('entrar.html?volta=' + encodeURIComponent(volta));
            return resultado;
        }

        if (resultado.estado === 'equipe') {
            document.body.classList.add('acesso-liberado');
            if (aviso) aviso.hidden = true;
            ativarLinkSair(() => window.location.replace('../index.html'));
            return resultado;
        }

        if (aviso) {
            if (resultado.estado === 'sem-permissao') {
                mostrarAvisoAcesso(aviso, 'Esta conta não tem permissão para acessar a área da equipe.', true);
            } else {
                mostrarAvisoAcesso(aviso, 'Não foi possível verificar o acesso. Confira sua conexão e recarregue a página.', false);
            }
        }
        return resultado;
    }

    /* ======================================================
       INICIALIZAÇÃO
    ====================================================== */

    const modo = document.body ? document.body.dataset.sessao : undefined;
    let pronto;
    if (modo === 'publica') pronto = mostrarMenusEquipe();
    else if (modo === 'restrita') pronto = protegerPagina();
    else pronto = Promise.resolve(null);

    // Endereço público de um arquivo do bucket (fotos e vídeos dos imóveis)
    const BUCKET = 'corretora-imoveis';
    function urlArquivo(caminho) {
        const partes = String(caminho).split('/').map(encodeURIComponent).join('/');
        return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${partes}`;
    }

    // API para os scripts das páginas (login, cadastro, lista, proprietário...)
    window.FranSessao = {
        obterCliente, verificar, sair, pronto, urlArquivo,
        config: { url: SUPABASE_URL, chave: SUPABASE_CHAVE, bucket: BUCKET }
    };
})();
