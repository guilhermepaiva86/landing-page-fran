/**
 * Cadastro de Imóveis (área restrita)
 * Fran Pereira Corretora
 *
 * Protótipo para testes: salva os imóveis no localStorage do navegador
 * (chave "fran.imoveis"). Será substituído pelo banco de dados.
 */

(() => {
    'use strict';

    const CHAVE_STORAGE = 'fran.imoveis';
    const FOTOS_MAX = 10;
    const FOTO_LADO_MAX = 1280;   // px no maior lado
    const FOTO_QUALIDADE = 0.75;  // WebP (ou JPEG, se o navegador não gerar WebP)
    const DESCRICAO_MIN = 30;

    const form = document.getElementById('formCadastro');
    if (!form) return;

    const $ = (id) => document.getElementById(id);
    const resumoErros = $('resumoErros');
    const avisoSucesso = $('avisoSucesso');

    const formatadorMoeda = new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        maximumFractionDigits: 0
    });

    /* ======================================================
       1. MÁSCARAS (moeda e CEP)
    ====================================================== */

    // "1700000" -> "R$ 1.700.000" | "555,4" -> "R$ 555,4"
    function formatarMoeda(valor) {
        const limpo = valor.replace(/[^\d,]/g, '');
        const virgula = limpo.indexOf(',');
        let inteiro = virgula >= 0 ? limpo.slice(0, virgula) : limpo;
        const decimais = virgula >= 0 ? limpo.slice(virgula + 1).replace(/,/g, '').slice(0, 2) : null;

        inteiro = inteiro.replace(/^0+(?=\d)/, '').slice(0, 12);
        if (!inteiro && decimais === null) return '';

        inteiro = (inteiro || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return 'R$ ' + inteiro + (decimais !== null ? ',' + decimais : '');
    }

    function formatarCep(valor) {
        const digitos = valor.replace(/\D/g, '').slice(0, 8);
        return digitos.length > 5 ? digitos.slice(0, 5) + '-' + digitos.slice(5) : digitos;
    }

    // Aplica a máscara mantendo o cursor na mesma posição relativa aos dígitos
    function aplicarMascara(input, formatar, significativo) {
        input.addEventListener('input', () => {
            const posicao = input.selectionStart ?? input.value.length;
            const antes = [...input.value.slice(0, posicao)].filter((c) => significativo.test(c)).length;

            input.value = formatar(input.value);

            let novaPosicao = 0;
            let contados = 0;
            while (novaPosicao < input.value.length && contados < antes) {
                if (significativo.test(input.value[novaPosicao])) contados++;
                novaPosicao++;
            }
            if (document.activeElement === input) {
                input.setSelectionRange(novaPosicao, novaPosicao);
            }
        });
    }

    const camposMoeda = ['preco', 'condominio', 'iptu'].map($);
    camposMoeda.forEach((campo) => {
        aplicarMascara(campo, formatarMoeda, /[\d,]/);
        // Completa os centavos ao sair do campo: "R$ 555,4" -> "R$ 555,40"
        campo.addEventListener('blur', () => {
            campo.value = campo.value
                .replace(/,(\d)$/, (_, d) => `,${d}0`)
                .replace(/,$/, '');
        });
    });

    aplicarMascara($('cep'), formatarCep, /\d/);

    // Campos de contagem: apenas dígitos
    const camposInteiros = ['quartos', 'suites', 'banheiros', 'vagas', 'vagasCobertas', 'pavimentos'];
    camposInteiros.forEach((id) => {
        $(id).addEventListener('input', (e) => {
            e.target.value = e.target.value.replace(/\D/g, '');
        });
    });

    $('codigo').addEventListener('blur', (e) => {
        e.target.value = e.target.value.trim().toUpperCase();
    });

    /* ======================================================
       2. LEITURA DE VALORES
    ====================================================== */

    function lerMoeda(valor) {
        const s = valor.replace(/[^\d,]/g, '').replace(',', '.');
        return s === '' || s === '.' ? null : Number(s);
    }

    function lerDecimal(valor) {
        const s = valor.trim();
        return /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : null;
    }

    function lerInteiro(valor) {
        return /^\d+$/.test(valor.trim()) ? Number(valor) : null;
    }

    /* ======================================================
       3. BUSCA DE ENDEREÇO PELO CEP (ViaCEP)
    ====================================================== */

    const cepStatus = $('cep-status');
    const cepStatusPadrao = cepStatus.textContent;
    let ultimoCepBuscado = '';

    async function buscarCep(cep) {
        ultimoCepBuscado = cep;
        cepStatus.textContent = 'Buscando endereço…';

        const controle = new AbortController();
        const limite = setTimeout(() => controle.abort(), 8000);

        try {
            const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: controle.signal });
            if (!resposta.ok) throw new Error('HTTP ' + resposta.status);
            const dados = await resposta.json();

            if (cep !== ultimoCepBuscado) return; // o CEP mudou enquanto buscava

            if (dados.erro) {
                cepStatus.textContent = 'CEP não encontrado. Confira o número ou preencha o endereço manualmente.';
                return;
            }

            $('rua').value = dados.logradouro || '';
            $('bairro').value = dados.bairro || '';
            $('cidade').value = dados.localidade || '';
            $('uf').value = dados.uf || '';
            ['rua', 'bairro', 'cidade'].forEach((id) => revalidarSeNecessario($(id)));

            cepStatus.textContent = dados.logradouro
                ? `Endereço encontrado: ${dados.logradouro}, ${dados.bairro} - ${dados.localidade}/${dados.uf}. Confira e informe o número.`
                : `CEP geral de ${dados.localidade}/${dados.uf}. Preencha a rua e o bairro.`;
        } catch (erro) {
            if (cep !== ultimoCepBuscado) return;
            cepStatus.textContent = 'Não foi possível buscar o CEP agora. Preencha o endereço manualmente.';
            console.warn('[Cadastro] Falha ao consultar o ViaCEP:', erro);
        } finally {
            clearTimeout(limite);
        }
    }

    $('cep').addEventListener('input', (e) => {
        const cep = e.target.value.replace(/\D/g, '');
        if (cep.length === 8 && cep !== ultimoCepBuscado) {
            buscarCep(cep);
        } else if (cep.length < 8) {
            ultimoCepBuscado = '';
            cepStatus.textContent = cepStatusPadrao;
        }
    });

    /* ======================================================
       4. CAMPOS QUE DEPENDEM DO TIPO E DA FINALIDADE
    ====================================================== */

    function atualizarTipo() {
        const tipo = $('tipo').value;

        form.querySelectorAll('[data-tipos]').forEach((grupo) => {
            const mostrar = !tipo || grupo.dataset.tipos.split(' ').includes(tipo);
            grupo.hidden = !mostrar;
            grupo.querySelectorAll('input, select, textarea').forEach((campo) => {
                campo.disabled = !mostrar;
                if (!mostrar) mostrarErro(campo, '');
            });
        });

        // Terreno: a área total passa a ser obrigatória
        const terreno = tipo === 'terreno';
        $('areaTotal').required = terreno;
        $('areaTotalObrigatorio').hidden = !terreno;
        if (!terreno) revalidarSeNecessario($('areaTotal'));

        $('valorM2Base').textContent = terreno ? '(sobre a área total)' : '(sobre a área construída)';
        atualizarValorM2();
    }

    function atualizarFinalidade() {
        const selecionada = form.querySelector('input[name="finalidade"]:checked');
        $('precoRotulo').textContent = !selecionada
            ? 'Preço'
            : selecionada.value === 'aluguel' ? 'Valor do aluguel (mensal)' : 'Preço de venda';
    }

    // Prévia do valor por m²: sempre sobre a área construída (terreno: área total)
    function atualizarValorM2() {
        const preco = lerMoeda($('preco').value);
        const area = $('tipo').value === 'terreno'
            ? lerDecimal($('areaTotal').value)
            : lerDecimal($('areaConstruida').value);

        $('valorM2').textContent = preco && area ? `${formatadorMoeda.format(preco / area)}/m²` : '—';
    }

    $('tipo').addEventListener('change', atualizarTipo);
    form.querySelectorAll('input[name="finalidade"]').forEach((radio) => {
        radio.addEventListener('change', atualizarFinalidade);
    });
    ['preco', 'areaConstruida', 'areaTotal'].forEach((id) => {
        $(id).addEventListener('input', atualizarValorM2);
    });

    /* ======================================================
       5. LISTAS DINÂMICAS (diferenciais e entorno)
    ====================================================== */

    let contadorLinhas = 0;

    function criarCampo(rotulo, classe, placeholder, maxlength) {
        const id = `linha-${++contadorLinhas}`;
        const label = document.createElement('label');
        label.className = 'visualmente-oculto';
        label.htmlFor = id;
        label.textContent = rotulo;

        const input = document.createElement('input');
        input.type = 'text';
        input.id = id;
        input.className = classe;
        input.placeholder = placeholder;
        input.maxLength = maxlength;
        input.autocomplete = 'off';
        return [label, input];
    }

    function renumerarLista(lista) {
        [...lista.children].forEach((li, i) => {
            li.querySelectorAll('[data-rotulo]').forEach((el) => {
                el.textContent = `${el.dataset.rotulo} ${i + 1}`;
            });
        });
    }

    function adicionarLinha(lista, botaoAdicionar, montarCampos, focar = true) {
        const li = document.createElement('li');
        li.className = 'linha-dinamica';

        const campos = montarCampos();
        campos.forEach((el) => li.appendChild(el));

        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'btn-remover';
        remover.innerHTML = 'Remover<span class="visualmente-oculto" data-rotulo="item"></span>';
        remover.addEventListener('click', () => {
            const proximo = li.nextElementSibling || li.previousElementSibling;
            li.remove();
            renumerarLista(lista);
            (proximo ? proximo.querySelector('input') : botaoAdicionar).focus();
        });
        li.appendChild(remover);

        lista.appendChild(li);
        renumerarLista(lista);
        if (focar) li.querySelector('input').focus();
    }

    const listaDiferenciais = $('listaDiferenciais');
    const listaEntorno = $('listaEntorno');

    function linhaDiferencial() {
        const [label, input] = criarCampo('', 'campo-diferencial', 'Ex.: Piscina com sauna', 120);
        label.dataset.rotulo = 'Diferencial';
        return [label, input];
    }

    function linhaEntorno() {
        const [labelTempo, tempo] = criarCampo('', 'campo-tempo', '10 min', 15);
        labelTempo.dataset.rotulo = 'Tempo até o local';
        const [labelLocal, local] = criarCampo('', 'campo-local', 'Ex.: Mogi Shopping', 80);
        labelLocal.dataset.rotulo = 'Local';
        return [labelTempo, tempo, labelLocal, local];
    }

    $('btnAddDiferencial').addEventListener('click', (e) => adicionarLinha(listaDiferenciais, e.currentTarget, linhaDiferencial));
    $('btnAddEntorno').addEventListener('click', (e) => adicionarLinha(listaEntorno, e.currentTarget, linhaEntorno));

    function iniciarListas() {
        listaDiferenciais.innerHTML = '';
        listaEntorno.innerHTML = '';
        adicionarLinha(listaDiferenciais, $('btnAddDiferencial'), linhaDiferencial, false);
        adicionarLinha(listaEntorno, $('btnAddEntorno'), linhaEntorno, false);
    }

    /* ======================================================
       6. FOTOS (redução, pré-visualização, capa)
    ====================================================== */

    const inputFotos = $('fotos');
    const botaoSalvar = form.querySelector('button[type="submit"]');
    const listaFotos = $('listaFotos');
    const fotosStatus = $('fotos-status');
    let fotos = []; // { id, dataUrl, legenda, alt, capa }
    let contadorFotos = 0;

    function carregarImagem(url) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Imagem inválida'));
            img.src = url;
        });
    }

    async function reduzirImagem(arquivo) {
        const url = URL.createObjectURL(arquivo);
        try {
            const img = await carregarImagem(url);
            const escala = Math.min(1, FOTO_LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.naturalWidth * escala);
            canvas.height = Math.round(img.naturalHeight * escala);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

            let dataUrl = canvas.toDataURL('image/webp', FOTO_QUALIDADE);
            if (!dataUrl.startsWith('data:image/webp')) {
                dataUrl = canvas.toDataURL('image/jpeg', FOTO_QUALIDADE);
            }
            return dataUrl;
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    function tamanhoMB(caracteres) {
        return (caracteres / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    }

    function atualizarContadorFotos(mensagem) {
        const total = fotos.reduce((soma, f) => soma + f.dataUrl.length, 0);
        const resumo = fotos.length
            ? `${fotos.length} de ${FOTOS_MAX} fotos, cerca de ${tamanhoMB(total)} MB.`
            : '';
        fotosStatus.textContent = [mensagem, resumo].filter(Boolean).join(' ');
    }

    async function processarArquivos(arquivos) {
        const imagens = [...arquivos].filter((a) => a.type.startsWith('image/'));
        const naoImagens = arquivos.length - imagens.length;
        const vagas = FOTOS_MAX - fotos.length;

        if (vagas <= 0) {
            atualizarContadorFotos(`Limite de ${FOTOS_MAX} fotos atingido. Remova alguma para adicionar outra.`);
            return;
        }

        const selecionadas = imagens.slice(0, vagas);
        atualizarContadorFotos(`Preparando ${selecionadas.length} foto(s)…`);
        inputFotos.disabled = true;
        botaoSalvar.disabled = true;

        let falhas = 0;
        for (const arquivo of selecionadas) {
            try {
                const dataUrl = await reduzirImagem(arquivo);
                fotos.push({ id: ++contadorFotos, dataUrl, legenda: '', alt: '', capa: false });
            } catch (erro) {
                falhas++;
                console.warn('[Cadastro] Não foi possível ler a foto:', arquivo.name, erro);
            }
        }

        inputFotos.disabled = false;
        botaoSalvar.disabled = false;
        inputFotos.value = '';
        if (fotos.length && !fotos.some((f) => f.capa)) fotos[0].capa = true;
        renderizarFotos();

        const avisos = [];
        const adicionadas = selecionadas.length - falhas;
        if (adicionadas) avisos.push(`${adicionadas} foto(s) adicionada(s).`);
        if (falhas) avisos.push(`${falhas} arquivo(s) não puderam ser lidos.`);
        if (naoImagens) avisos.push(`${naoImagens} arquivo(s) ignorado(s) por não serem imagens.`);
        if (imagens.length > selecionadas.length) avisos.push(`Limite de ${FOTOS_MAX} fotos: ${imagens.length - selecionadas.length} ficaram de fora.`);
        atualizarContadorFotos(avisos.join(' '));

        if (fotos.length) mostrarErro(inputFotos, '');
    }

    function atualizarBadgesCapa() {
        listaFotos.querySelectorAll('.foto-card').forEach((card) => {
            const foto = fotos.find((f) => f.id === Number(card.dataset.id));
            card.querySelector('.galeria-badge').hidden = !(foto && foto.capa);
        });
    }

    function criarCampoFoto(foto, chave, rotulo, placeholder, dica) {
        const grupo = document.createElement('div');
        grupo.className = 'form-grupo';

        const id = `foto-${chave}-${foto.id}`;
        const label = document.createElement('label');
        label.htmlFor = id;
        label.textContent = rotulo;

        const input = document.createElement('input');
        input.type = 'text';
        input.id = id;
        input.maxLength = 120;
        input.placeholder = placeholder;
        input.value = foto[chave];
        input.addEventListener('input', () => { foto[chave] = input.value; });

        grupo.append(label, input);

        if (dica) {
            const p = document.createElement('p');
            p.className = 'campo-dica';
            p.id = `${id}-dica`;
            p.textContent = dica;
            input.setAttribute('aria-describedby', p.id);
            grupo.appendChild(p);
        }
        return grupo;
    }

    function renderizarFotos() {
        listaFotos.innerHTML = '';

        fotos.forEach((foto, indice) => {
            const numero = indice + 1;
            const li = document.createElement('li');
            li.className = 'foto-card';
            li.dataset.id = foto.id;

            const moldura = document.createElement('div');
            moldura.className = 'foto-card-imagem';
            const img = document.createElement('img');
            img.src = foto.dataUrl;
            img.alt = `Pré-visualização da foto ${numero}`;
            const badge = document.createElement('span');
            badge.className = 'galeria-badge';
            badge.textContent = 'Capa';
            badge.hidden = !foto.capa;
            moldura.append(img, badge);

            const campos = document.createElement('div');
            campos.className = 'foto-card-campos';
            campos.appendChild(criarCampoFoto(foto, 'legenda', `Legenda da foto ${numero}`, 'Ex.: Sala de estar'));
            campos.appendChild(criarCampoFoto(foto, 'alt', `Texto alternativo da foto ${numero}`, 'Ex.: Sala ampla com lareira',
                'Descreva a foto para quem usa leitor de tela. Se ficar em branco, usamos a legenda e o título.'));

            const acoes = document.createElement('div');
            acoes.className = 'foto-card-acoes';

            const opcaoCapa = document.createElement('label');
            opcaoCapa.className = 'opcao-radio';
            const radio = document.createElement('input');
            radio.type = 'radio';
            radio.name = 'fotoCapa';
            radio.checked = foto.capa;
            radio.addEventListener('change', () => {
                fotos.forEach((f) => { f.capa = f.id === foto.id; });
                atualizarBadgesCapa();
            });
            opcaoCapa.append(radio, ` Foto de capa`);
            const capaOculto = document.createElement('span');
            capaOculto.className = 'visualmente-oculto';
            capaOculto.textContent = ` (foto ${numero})`;
            opcaoCapa.appendChild(capaOculto);

            const remover = document.createElement('button');
            remover.type = 'button';
            remover.className = 'btn-remover';
            remover.innerHTML = `Remover <span class="visualmente-oculto">foto ${numero}</span>`;
            remover.addEventListener('click', () => removerFoto(foto.id));

            acoes.append(opcaoCapa, remover);
            campos.appendChild(acoes);

            li.append(moldura, campos);
            listaFotos.appendChild(li);
        });
    }

    function removerFoto(id) {
        const indice = fotos.findIndex((f) => f.id === id);
        const eraCapa = fotos[indice].capa;
        fotos.splice(indice, 1);
        if (eraCapa && fotos.length) fotos[0].capa = true;

        renderizarFotos();
        atualizarContadorFotos('Foto removida.');

        // Foco vai para a próxima foto (ou anterior); sem fotos, volta ao campo de envio
        const cards = listaFotos.querySelectorAll('.foto-card .btn-remover');
        const alvo = cards[Math.min(indice, cards.length - 1)];
        (alvo || inputFotos).focus();
    }

    inputFotos.addEventListener('change', () => {
        if (inputFotos.files.length) processarArquivos(inputFotos.files);
    });

    /* ======================================================
       7. VALIDAÇÃO
    ====================================================== */

    const msgDecimal = 'Use apenas números, por exemplo: 250 ou 72,5.';
    const msgInteiro = 'Use apenas números inteiros.';

    // Regras extras por campo (rodam só quando o campo tem valor)
    const regras = {
        preco: (v) => (lerMoeda(v) > 0 ? '' : 'Informe um valor maior que zero.'),
        cep: (v) => (v.replace(/\D/g, '').length === 8 ? '' : 'Informe um CEP com 8 dígitos, por exemplo: 08780-000.'),
        areaConstruida: (v) => (lerDecimal(v) > 0 ? '' : msgDecimal),
        areaTotal: (v) => (lerDecimal(v) > 0 ? '' : msgDecimal),
        dimensoes: (v) => (/^\d+([.,]\d+)?\s*x\s*\d+([.,]\d+)?(\s*m)?$/i.test(v) ? '' : 'Use o formato largura x comprimento, por exemplo: 12x25 m.'),
        quartos: (v) => (lerInteiro(v) !== null ? '' : msgInteiro),
        suites: (v) => {
            const suites = lerInteiro(v);
            const quartos = lerInteiro($('quartos').value);
            if (suites === null) return msgInteiro;
            return quartos !== null && suites > quartos ? 'O número de suítes não pode ser maior que o de quartos.' : '';
        },
        banheiros: (v) => (lerInteiro(v) !== null ? '' : msgInteiro),
        vagas: (v) => (lerInteiro(v) !== null ? '' : msgInteiro),
        vagasCobertas: (v) => {
            const cobertas = lerInteiro(v);
            const vagas = lerInteiro($('vagas').value);
            if (cobertas === null) return msgInteiro;
            return vagas !== null && cobertas > vagas ? 'As vagas cobertas não podem passar do total de vagas.' : '';
        },
        pavimentos: (v) => (lerInteiro(v) !== null ? '' : msgInteiro),
        descricao: (v) => (v.length >= DESCRICAO_MIN ? '' : `Escreva pelo menos ${DESCRICAO_MIN} caracteres (faltam ${DESCRICAO_MIN - v.length}).`),
        mapaUrl: (v) => (v.startsWith('https://www.google.com/maps/embed') ? '' : 'Cole o link de incorporação, que começa com https://www.google.com/maps/embed.')
    };

    // Elemento de erro de cada campo (criado sob demanda e ligado via aria-describedby)
    function elementoErro(campo) {
        const chave = campo.type === 'radio' ? campo.name : campo.id;
        let erro = $(`${chave}-erro`);
        if (erro) return erro;

        erro = document.createElement('p');
        erro.className = 'campo-erro';
        erro.id = `${chave}-erro`;
        erro.hidden = true;
        campo.closest('.form-grupo').appendChild(erro);

        const alvos = campo.type === 'radio' ? form.querySelectorAll(`input[name="${campo.name}"]`) : [campo];
        alvos.forEach((alvo) => {
            const atual = alvo.getAttribute('aria-describedby');
            alvo.setAttribute('aria-describedby', atual ? `${atual} ${erro.id}` : erro.id);
        });
        return erro;
    }

    function mostrarErro(campo, mensagem) {
        if (!mensagem && !$(`${campo.type === 'radio' ? campo.name : campo.id}-erro`)) return;
        const erro = elementoErro(campo);
        erro.textContent = mensagem;
        erro.hidden = !mensagem;

        const alvos = campo.type === 'radio' ? form.querySelectorAll(`input[name="${campo.name}"]`) : [campo];
        alvos.forEach((alvo) => {
            if (mensagem) alvo.setAttribute('aria-invalid', 'true');
            else alvo.removeAttribute('aria-invalid');
        });
    }

    function mensagemDoCampo(campo) {
        if (campo.disabled) return '';

        if (campo.type === 'radio') {
            const marcado = form.querySelector(`input[name="${campo.name}"]:checked`);
            return marcado ? '' : 'Selecione a finalidade: venda ou aluguel.';
        }
        if (campo === inputFotos) {
            return fotos.length ? '' : 'Adicione pelo menos uma foto.';
        }

        const valor = campo.value.trim();
        if (!valor) {
            return campo.required ? (campo.dataset.msgObrigatorio || 'Preencha este campo.') : '';
        }
        return regras[campo.id] ? regras[campo.id](valor) : '';
    }

    function validarCampo(campo) {
        const mensagem = mensagemDoCampo(campo);
        mostrarErro(campo, mensagem);
        return mensagem;
    }

    // Campos validados, na ordem em que aparecem na página
    function camposValidaveis() {
        const lista = [];
        const vistos = new Set();
        form.querySelectorAll('input, select, textarea').forEach((campo) => {
            if (campo.type === 'hidden' || campo.closest('.lista-dinamica, .fotos-grid')) return;
            if (campo.type === 'radio') {
                if (vistos.has(campo.name)) return;
                vistos.add(campo.name);
            }
            lista.push(campo);
        });
        return lista;
    }

    function revalidarSeNecessario(campo) {
        if (form.dataset.enviado || campo.getAttribute('aria-invalid') === 'true') {
            validarCampo(campo);
        }
    }

    // Valida ao sair do campo; corrige em tempo real quando já há erro
    form.addEventListener('focusout', (e) => {
        const campo = e.target;
        if (!campo.matches('input:not([type="file"]), select, textarea') || campo.closest('.lista-dinamica, .fotos-grid')) return;
        if (campo.type === 'radio') return;
        if (campo.value.trim() || form.dataset.enviado) validarCampo(campo);
    });

    form.addEventListener('input', (e) => {
        const campo = e.target;
        if (campo.closest('.lista-dinamica, .fotos-grid') || campo === inputFotos) return;
        revalidarSeNecessario(campo);
        if (campo.id === 'quartos') revalidarSeNecessario($('suites'));
        if (campo.id === 'vagas') revalidarSeNecessario($('vagasCobertas'));
    });

    form.addEventListener('change', (e) => {
        if (e.target.name === 'finalidade' || e.target.id === 'tipo') validarCampo(e.target);
    });

    function rotuloDoCampo(campo) {
        if (campo.type === 'radio') return 'Finalidade';
        const label = form.querySelector(`label[for="${campo.id}"]`);
        return label ? label.textContent.replace('*', '').trim() : campo.name;
    }

    function mostrarResumoErros(invalidos) {
        resumoErros.innerHTML = '';
        const titulo = document.createElement('h2');
        titulo.textContent = invalidos.length === 1
            ? 'Revise 1 campo antes de salvar:'
            : `Revise ${invalidos.length} campos antes de salvar:`;

        const lista = document.createElement('ul');
        invalidos.forEach(({ campo, mensagem }) => {
            const li = document.createElement('li');
            const link = document.createElement('a');
            link.href = `#${campo.id}`;
            link.textContent = `${rotuloDoCampo(campo)}: ${mensagem}`;
            link.addEventListener('click', (e) => {
                e.preventDefault();
                campo.focus();
                campo.scrollIntoView({ block: 'center' });
            });
            li.appendChild(link);
            lista.appendChild(li);
        });

        resumoErros.append(titulo, lista);
        resumoErros.hidden = false;
    }

    /* ======================================================
       8. SALVAR NO LOCALSTORAGE
    ====================================================== */

    function lerImoveis() {
        try {
            const dados = JSON.parse(localStorage.getItem(CHAVE_STORAGE));
            return Array.isArray(dados) ? dados : [];
        } catch {
            return [];
        }
    }

    function texto(id) {
        const campo = $(id);
        return campo.disabled ? '' : campo.value.trim();
    }

    function numero(id, ler) {
        const valor = texto(id);
        return valor ? ler(valor) : null;
    }

    function coletarDados() {
        const titulo = texto('titulo');
        const bairro = texto('bairro');
        const cidade = texto('cidade');
        const uf = $('uf').value.trim();
        const agora = new Date().toISOString();

        return {
            codigo: texto('codigo').toUpperCase(),
            tipo: texto('tipo'),
            finalidade: form.querySelector('input[name="finalidade"]:checked').value,
            titulo,
            localizacao: texto('localizacao') || `${bairro}, ${cidade}${uf ? ' - ' + uf : ''}`,
            valores: {
                preco: numero('preco', lerMoeda),
                condominio: numero('condominio', lerMoeda),
                iptu: numero('iptu', lerMoeda)
            },
            endereco: {
                cep: texto('cep'),
                rua: texto('rua'),
                numero: texto('numero'),
                bairro,
                cidade,
                uf
            },
            caracteristicas: {
                areaConstruida: numero('areaConstruida', lerDecimal),
                areaTotal: numero('areaTotal', lerDecimal),
                dimensoes: texto('dimensoes') || null,
                quartos: numero('quartos', lerInteiro),
                suites: numero('suites', lerInteiro),
                banheiros: numero('banheiros', lerInteiro),
                vagas: numero('vagas', lerInteiro),
                vagasCobertas: numero('vagasCobertas', lerInteiro),
                pavimentos: numero('pavimentos', lerInteiro),
                pavimentosObs: texto('pavimentosObs') || null
            },
            descricao: texto('descricao'),
            diferenciais: [...listaDiferenciais.querySelectorAll('.campo-diferencial')]
                .map((input) => input.value.trim())
                .filter(Boolean),
            entorno: [...listaEntorno.children]
                .map((li) => ({
                    tempo: li.querySelector('.campo-tempo').value.trim(),
                    local: li.querySelector('.campo-local').value.trim()
                }))
                .filter((item) => item.tempo || item.local),
            mapaUrl: texto('mapaUrl') || null,
            videoUrl: texto('videoUrl') || null,
            // Capa sempre em primeiro, como na galeria das páginas
            fotos: [...fotos]
                .sort((a, b) => Number(b.capa) - Number(a.capa))
                .map((f) => ({
                    dataUrl: f.dataUrl,
                    legenda: f.legenda.trim(),
                    alt: f.alt.trim() || [f.legenda.trim(), titulo].filter(Boolean).join(' - '),
                    capa: f.capa
                })),
            criadoEm: agora,
            atualizadoEm: agora
        };
    }

    function mostrarAviso(elemento, titulo, textoAviso) {
        elemento.innerHTML = '';
        const h2 = document.createElement('h2');
        h2.textContent = titulo;
        const p = document.createElement('p');
        p.textContent = textoAviso;
        elemento.append(h2, p);
        elemento.hidden = false;
        elemento.focus();
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        form.dataset.enviado = 'true';
        avisoSucesso.hidden = true;

        const invalidos = camposValidaveis()
            .map((campo) => ({ campo, mensagem: validarCampo(campo) }))
            .filter((item) => item.mensagem);

        if (invalidos.length) {
            mostrarResumoErros(invalidos);
            invalidos[0].campo.focus();
            return;
        }
        resumoErros.hidden = true;

        const imovel = coletarDados();
        const imoveis = lerImoveis();
        const indice = imoveis.findIndex((i) => (i.codigo || '').toUpperCase() === imovel.codigo);

        if (indice >= 0) {
            const substituir = window.confirm(`Já existe um imóvel com o código ${imovel.codigo} salvo neste navegador. Deseja substituí-lo?`);
            if (!substituir) {
                $('codigo').focus();
                return;
            }
            imovel.criadoEm = imoveis[indice].criadoEm || imovel.criadoEm;
            imoveis[indice] = imovel;
        } else {
            imoveis.push(imovel);
        }

        const json = JSON.stringify(imoveis);
        try {
            localStorage.setItem(CHAVE_STORAGE, json);
        } catch (erro) {
            console.error('[Cadastro] Falha ao salvar no localStorage:', erro);
            resumoErros.innerHTML = '';
            mostrarAviso(
                resumoErros,
                'Não foi possível salvar',
                'O espaço do navegador para testes acabou. Remova algumas fotos ou apague os imóveis de teste (chave "fran.imoveis" no armazenamento do navegador) e tente de novo.'
            );
            return;
        }

        console.log('[Cadastro] Imóvel salvo:', imovel);
        console.log(`[Cadastro] Total no localStorage ("${CHAVE_STORAGE}"):`, imoveis.length);

        limparFormulario();
        mostrarAviso(
            avisoSucesso,
            `Imóvel ${imovel.codigo} salvo`,
            `O cadastro ficou salvo neste navegador. Imóveis salvos: ${imoveis.length}, usando cerca de ${tamanhoMB(json.length)} MB do espaço disponível (aprox. 5 MB).`
        );
    });

    /* ======================================================
       9. LIMPAR FORMULÁRIO
    ====================================================== */

    function limparFormulario() {
        form.reset();
        $('uf').value = 'SP'; // campo oculto não volta ao padrão com reset()
        delete form.dataset.enviado;
        fotos = [];
        renderizarFotos();
        atualizarContadorFotos('');
        iniciarListas();
        form.querySelectorAll('.campo-erro').forEach((erro) => { erro.hidden = true; erro.textContent = ''; });
        form.querySelectorAll('[aria-invalid]').forEach((campo) => campo.removeAttribute('aria-invalid'));
        resumoErros.hidden = true;
        ultimoCepBuscado = '';
        cepStatus.textContent = cepStatusPadrao;
        atualizarTipo();
        atualizarFinalidade();
    }

    $('btnLimpar').addEventListener('click', () => {
        if (window.confirm('Deseja apagar todos os dados preenchidos neste formulário?')) {
            limparFormulario();
            avisoSucesso.hidden = true;
            $('codigo').focus();
        }
    });

    /* ======================================================
       INÍCIO
    ====================================================== */
    iniciarListas();
    atualizarTipo();
    atualizarFinalidade();
})();
