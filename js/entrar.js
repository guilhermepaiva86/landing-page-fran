/**
 * Tela de login da área restrita (e-mail e senha)
 * Fran Pereira Corretora
 *
 * Depende de js/sessao.js (window.FranSessao), carregado antes.
 */

(() => {
    'use strict';

    const form = document.getElementById('formEntrar');
    if (!form || !window.FranSessao) return;

    const campoEmail = document.getElementById('email');
    const campoSenha = document.getElementById('senha');
    const botao = document.getElementById('btnEntrar');
    const alerta = document.getElementById('alertaLogin');
    const sessao = window.FranSessao;

    // Para onde ir depois do login. Só aceita caminhos deste site
    // ("/area-restrita/..."), nunca outro domínio ("//site.com", "https://...").
    function destino() {
        const volta = new URLSearchParams(window.location.search).get('volta');
        if (volta && /^\/(?![/\\])/.test(volta)) return volta;
        return '../index.html';
    }

    function mostrarErro(texto) {
        alerta.textContent = texto;
        alerta.hidden = false;
        alerta.focus();
    }

    function mensagemDoErro(erro) {
        if (erro.status === 429 || erro.code === 'over_request_rate_limit') {
            return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
        }
        if (erro.code === 'invalid_credentials' || erro.status === 400) {
            // Não revela se o e-mail existe
            return 'E-mail ou senha incorretos.';
        }
        return 'Não foi possível entrar. Confira sua conexão e tente novamente.';
    }

    // Já está logado? Vai direto para o destino.
    sessao.verificar().then(async (resultado) => {
        if (resultado.estado === 'equipe') {
            window.location.replace(destino());
        } else if (resultado.estado === 'sem-permissao') {
            await sessao.sair();
        }
    });

    form.addEventListener('submit', async (evento) => {
        evento.preventDefault();
        alerta.hidden = true;

        const email = campoEmail.value.trim().toLowerCase();
        const senha = campoSenha.value;
        if (!email || !senha) {
            mostrarErro('Informe o e-mail e a senha.');
            (email ? campoSenha : campoEmail).focus();
            return;
        }

        botao.disabled = true;
        botao.textContent = 'Entrando…';

        try {
            const cliente = await sessao.obterCliente();
            const { error } = await cliente.auth.signInWithPassword({ email, password: senha });
            if (error) {
                console.error('[Login] Falha:', error);
                campoSenha.value = '';
                mostrarErro(mensagemDoErro(error));
                return;
            }

            const resultado = await sessao.verificar();
            if (resultado.estado === 'equipe') {
                window.location.replace(destino());
                return;
            }

            await sessao.sair();
            campoSenha.value = '';
            mostrarErro(resultado.estado === 'sem-permissao'
                ? 'Esta conta não tem permissão para acessar a área da equipe.'
                : 'Não foi possível verificar o acesso. Tente novamente.');
        } catch (erro) {
            console.error('[Login] Erro inesperado:', erro);
            mostrarErro('Não foi possível conectar. Confira sua conexão e tente novamente.');
        } finally {
            botao.disabled = false;
            botao.textContent = 'Entrar';
        }
    });
})();
