/**
 * Cadastro de Imóveis (área restrita)
 * Fran Pereira Corretora
 *
 * Salva no Supabase (tabelas corretora_imoveis e corretora_proprietarios) e
 * envia fotos e vídeo ao Storage (bucket corretora-imoveis, pasta <id do imóvel>).
 * Sem ?id= na URL: novo imóvel. Com ?id=<uuid>: edição.
 * Imóveis com página fixa (FP-001 a FP-003): só o proprietário é editado.
 * Depende de js/sessao.js (window.FranSessao), carregado antes.
 */

(() => {
    'use strict';

    const FOTOS_MAX = 10;
    const VIDEO_MAX_MB = 50;      // limite do bucket (plano gratuito)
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

    // Telefone do proprietário: "(11) 99999-9999" ou "(11) 4444-4444"
    function formatarTelefone(valor) {
        const d = valor.replace(/\D/g, '').slice(0, 11);
        if (!d) return '';
        if (d.length <= 2) return `(${d}`;
        if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
        if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
        return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    }
    aplicarMascara($('proprietarioTelefone'), formatarTelefone, /\d/);

    // Slug (endereço da página): gerado a partir do título até ser editado à mão;
    // travado depois da primeira publicação (o banco também impede a mudança)
    let slugManual = false;
    let slugTravado = false;

    function gerarSlug(texto) {
        return texto
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+/, '')
            .slice(0, 100)
            .replace(/-+$/, '');
    }

    $('titulo').addEventListener('input', () => {
        if (slugManual || slugTravado) return;
        $('slug').value = gerarSlug($('titulo').value);
        revalidarSeNecessario($('slug'));
    });
    $('slug').addEventListener('input', () => { slugManual = true; });
    $('slug').addEventListener('blur', (e) => {
        if (!slugTravado) e.target.value = gerarSlug(e.target.value);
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
    // { id, dataUrl (foto nova) ou caminho (já no Storage), legenda, alt, capa }
    let fotos = [];
    let contadorFotos = 0;
    // Arquivos do Storage a apagar depois de salvar (fotos removidas, vídeo trocado)
    let arquivosRemovidos = [];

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

    function atualizarContadorFotos(mensagem) {
        const novas = fotos.filter((f) => f.dataUrl).length;
        const resumo = fotos.length
            ? `${fotos.length} de ${FOTOS_MAX} fotos${novas ? ` (${novas} nova(s), enviada(s) ao salvar)` : ''}.`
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
            img.src = foto.dataUrl || window.FranSessao.urlArquivo(foto.caminho);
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
        if (fotos[indice].caminho) arquivosRemovidos.push(fotos[indice].caminho);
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

    /* ---------- Vídeo (MP4, enviado ao salvar) ---------- */

    const inputVideo = $('video');
    const videoStatus = $('video-status');
    const btnRemoverVideo = $('btnRemoverVideo');
    let videoAtual = null; // caminho no Storage (imóvel em edição)
    let videoNovo = null;  // File escolhido agora

    function atualizarVideo(mensagem) {
        let situacao = '';
        if (videoNovo) {
            const mb = (videoNovo.size / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
            situacao = `Vídeo escolhido: ${videoNovo.name} (${mb} MB). Ele será enviado ao salvar.`;
        } else if (videoAtual) {
            situacao = 'Este imóvel já tem um vídeo. Escolha outro arquivo para substituí-lo.';
        }
        videoStatus.textContent = [mensagem, situacao].filter(Boolean).join(' ');
        btnRemoverVideo.hidden = !(videoNovo || videoAtual);
    }

    inputVideo.addEventListener('change', () => {
        const arquivo = inputVideo.files[0];
        if (!arquivo) return;
        if (arquivo.type !== 'video/mp4') {
            inputVideo.value = '';
            atualizarVideo('Escolha um arquivo de vídeo no formato MP4.');
        } else if (arquivo.size > VIDEO_MAX_MB * 1024 * 1024) {
            inputVideo.value = '';
            atualizarVideo(`O vídeo passa de ${VIDEO_MAX_MB} MB. Comprima o arquivo e tente de novo.`);
        } else {
            videoNovo = arquivo;
            atualizarVideo('');
        }
    });

    btnRemoverVideo.addEventListener('click', () => {
        if (videoNovo) {
            videoNovo = null;
            inputVideo.value = '';
        } else if (videoAtual) {
            arquivosRemovidos.push(videoAtual);
            videoAtual = null;
        }
        atualizarVideo('Vídeo removido.');
        (btnRemoverVideo.hidden ? inputVideo : btnRemoverVideo).focus();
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
        mapaUrl: (v) => (v.startsWith('https://www.google.com/maps/embed') ? '' : 'Cole o link de incorporação, que começa com https://www.google.com/maps/embed.'),
        slug: (v) => (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) ? '' : 'Use só letras minúsculas, números e hífens, por exemplo: casa-vila-oliveira.'),
        proprietarioTelefone: (v) => ([10, 11].includes(v.replace(/\D/g, '').length) ? '' : 'Informe o DDD e o número, por exemplo: (11) 99999-9999.'),
        proprietarioEmail: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '' : 'Informe um e-mail válido, por exemplo: nome@exemplo.com.')
    };

    // Proprietário: o nome só é obrigatório quando há algum dado dele
    const camposDono = ['proprietarioNome', 'proprietarioTelefone', 'proprietarioEmail', 'proprietarioObs'].map($);
    function donoPreenchido() {
        return $('proprietarioId').value !== '' || camposDono.some((campo) => campo.value.trim());
    }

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
        // :disabled também cobre campos dentro de um fieldset desativado
        if (campo.matches(':disabled')) return '';

        if (campo.type === 'radio') {
            const marcado = form.querySelector(`input[name="${campo.name}"]:checked`);
            return marcado ? '' : 'Selecione a finalidade: venda ou aluguel.';
        }
        if (campo === inputFotos) {
            return fotos.length ? '' : 'Adicione pelo menos uma foto.';
        }

        const valor = campo.value.trim();
        if (campo.id === 'proprietarioNome' && !valor) {
            return donoPreenchido() ? 'Informe o nome do proprietário.' : '';
        }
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
        if (campo.id.startsWith('proprietario') && campo.id !== 'proprietarioNome') {
            revalidarSeNecessario($('proprietarioNome'));
        }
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
       8. COLETA DOS DADOS DO FORMULÁRIO
    ====================================================== */

    const sessao = window.FranSessao;
    const BUCKET = sessao.config.bucket;
    const statusSalvar = $('statusSalvar');
    const idEdicao = new URLSearchParams(window.location.search).get('id');

    let imovelAtual = null;   // registro em edição
    let paginaFixa = false;   // FP-001 a FP-003: só o proprietário
    let proprietarios = [];   // [{ id, nome, telefone, email, observacoes }]
    let imoveisPorDono = {};  // proprietario_id -> nº de imóveis

    function texto(id) {
        const campo = $(id);
        return campo.matches(':disabled') ? '' : campo.value.trim();
    }

    function numero(id, ler) {
        const valor = texto(id);
        return valor ? ler(valor) : null;
    }

    function coletarImovel() {
        const titulo = texto('titulo');
        const bairro = texto('bairro');
        const cidade = texto('cidade');
        const uf = $('uf').value.trim();

        return {
            codigo: texto('codigo').toUpperCase(),
            slug: texto('slug'),
            situacao: $('situacao').value,
            titulo,
            tipo: texto('tipo'),
            finalidade: form.querySelector('input[name="finalidade"]:checked').value,
            localizacao: texto('localizacao') || `${bairro}, ${cidade}${uf ? ' - ' + uf : ''}`,
            preco: numero('preco', lerMoeda),
            condominio: numero('condominio', lerMoeda),
            iptu: numero('iptu', lerMoeda),
            cep: texto('cep'),
            rua: texto('rua'),
            numero: texto('numero'),
            bairro,
            cidade,
            uf,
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
            mapa_url: texto('mapaUrl') || null
        };
    }

    function coletarDono() {
        return {
            nome: $('proprietarioNome').value.trim(),
            telefone: $('proprietarioTelefone').value.trim() || null,
            email: $('proprietarioEmail').value.trim().toLowerCase() || null,
            observacoes: $('proprietarioObs').value.trim() || null
        };
    }

    /* ======================================================
       9. PREENCHER O FORMULÁRIO (edição)
    ====================================================== */

    // 1045.5 -> "R$ 1.045,50"
    function moedaParaCampo(valor) {
        if (valor === null || valor === undefined) return '';
        return formatarMoeda(String(valor).replace('.', ','))
            .replace(/,(\d)$/, (_, d) => `,${d}0`)
            .replace(/,00$/, '');
    }

    function numeroParaCampo(valor) {
        return valor === null || valor === undefined ? '' : String(valor).replace('.', ',');
    }

    function preencherLista(lista, botao, montar, itens, preencherLinha) {
        lista.innerHTML = '';
        (itens.length ? itens : [null]).forEach((item) => {
            adicionarLinha(lista, botao, montar, false);
            if (item !== null) preencherLinha(lista.lastElementChild, item);
        });
    }

    function preencherDono(id) {
        const dono = proprietarios.find((p) => p.id === id);
        $('proprietarioNome').value = dono ? dono.nome : '';
        $('proprietarioTelefone').value = dono && dono.telefone ? dono.telefone : '';
        $('proprietarioEmail').value = dono && dono.email ? dono.email : '';
        $('proprietarioObs').value = dono && dono.observacoes ? dono.observacoes : '';

        const proprio = imovelAtual && imovelAtual.proprietario_id === id ? 1 : 0;
        const outros = dono ? (imoveisPorDono[id] || 0) - proprio : 0;
        $('proprietarioCompartilhado').hidden = outros < 1;
        camposDono.forEach((campo) => revalidarSeNecessario(campo));
    }

    $('proprietarioId').addEventListener('change', () => preencherDono($('proprietarioId').value));

    function preencherProprietarios() {
        const select = $('proprietarioId');
        proprietarios.forEach((dono) => {
            const opcao = document.createElement('option');
            opcao.value = dono.id;
            opcao.textContent = dono.telefone ? `${dono.nome} · ${dono.telefone}` : dono.nome;
            select.appendChild(opcao);
        });
    }

    function preencherFormulario(d) {
        document.title = `Editar ${d.codigo} | Área restrita - Fran Pereira Corretora`;
        $('tituloPagina').textContent = `Editar imóvel ${d.codigo}`;

        if (d.proprietario_id) {
            $('proprietarioId').value = d.proprietario_id;
            preencherDono(d.proprietario_id);
        }

        if (d.pagina_fixa) {
            paginaFixa = true;
            form.querySelectorAll('[data-anuncio]').forEach((bloco) => {
                bloco.hidden = true;
                bloco.disabled = true;
            });
            $('avisoPaginaFixaTitulo').textContent = `${d.codigo} · ${d.titulo}`;
            $('avisoPaginaFixa').hidden = false;
            botaoSalvar.textContent = 'Salvar proprietário';
            return;
        }

        const c = d.caracteristicas || {};
        const valores = {
            codigo: d.codigo, tipo: d.tipo || '', titulo: d.titulo, localizacao: d.localizacao || '',
            situacao: d.situacao, slug: d.slug,
            preco: moedaParaCampo(d.preco), condominio: moedaParaCampo(d.condominio), iptu: moedaParaCampo(d.iptu),
            cep: d.cep ? formatarCep(d.cep) : '', rua: d.rua || '', numero: d.numero || '',
            bairro: d.bairro || '', cidade: d.cidade || '', uf: d.uf || 'SP',
            areaConstruida: numeroParaCampo(c.areaConstruida), areaTotal: numeroParaCampo(c.areaTotal),
            dimensoes: c.dimensoes || '', quartos: numeroParaCampo(c.quartos), suites: numeroParaCampo(c.suites),
            banheiros: numeroParaCampo(c.banheiros), vagas: numeroParaCampo(c.vagas),
            vagasCobertas: numeroParaCampo(c.vagasCobertas), pavimentos: numeroParaCampo(c.pavimentos),
            pavimentosObs: c.pavimentosObs || '', descricao: d.descricao || '', mapaUrl: d.mapa_url || ''
        };
        Object.entries(valores).forEach(([id, valor]) => { $(id).value = valor; });

        const radio = form.querySelector(`input[name="finalidade"][value="${d.finalidade}"]`);
        if (radio) radio.checked = true;

        slugManual = true;
        if (d.publicado_em) {
            slugTravado = true;
            $('slug').readOnly = true;
            $('slug-dica').textContent = 'O imóvel já foi publicado: o endereço da página não muda mais, para não quebrar links compartilhados.';
        }

        preencherLista(listaDiferenciais, $('btnAddDiferencial'), linhaDiferencial, d.diferenciais || [],
            (li, texto) => { li.querySelector('.campo-diferencial').value = texto; });
        preencherLista(listaEntorno, $('btnAddEntorno'), linhaEntorno, d.entorno || [],
            (li, item) => {
                li.querySelector('.campo-tempo').value = item.tempo || '';
                li.querySelector('.campo-local').value = item.local || '';
            });

        fotos = (d.fotos || []).map((f, i) => ({
            id: ++contadorFotos, caminho: f.caminho, legenda: f.legenda || '', alt: f.alt || '', capa: i === 0
        }));
        renderizarFotos();
        atualizarContadorFotos('');

        videoAtual = d.video_caminho || null;
        atualizarVideo('');

        atualizarTipo();
        atualizarFinalidade();
        atualizarValorM2();
    }

    // Próximo código livre: FP-004, FP-005...
    function proximoCodigo(imoveis) {
        const maior = imoveis.reduce((max, i) => {
            const m = /^FP-(\d+)$/.exec(i.codigo || '');
            return m ? Math.max(max, Number(m[1])) : max;
        }, 0);
        return `FP-${String(maior + 1).padStart(3, '0')}`;
    }

    /* ======================================================
       10. SALVAR NO BANCO
    ====================================================== */

    function mostrarStatus(texto) {
        statusSalvar.textContent = texto;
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

    async function enviarArquivo(cliente, caminho, arquivo, tipo) {
        const { error } = await cliente.storage.from(BUCKET).upload(caminho, arquivo, {
            contentType: tipo,
            cacheControl: '31536000', // nomes únicos: o arquivo nunca muda
            upsert: false
        });
        if (error) throw error;
    }

    async function salvar() {
        const cliente = await sessao.obterCliente();
        const id = imovelAtual ? imovelAtual.id : crypto.randomUUID();
        const enviados = [];   // para desfazer se algo falhar
        let donoCriado = null;

        try {
            // 1. Proprietário
            let proprietarioId = null;
            if (donoPreenchido()) {
                const dono = coletarDono();
                const existente = $('proprietarioId').value;
                if (existente) {
                    const { error } = await cliente.from('corretora_proprietarios').update(dono).eq('id', existente);
                    if (error) throw error;
                    proprietarioId = existente;
                } else {
                    const { data, error } = await cliente.from('corretora_proprietarios').insert(dono).select('id').single();
                    if (error) throw error;
                    donoCriado = data.id;
                    proprietarioId = data.id;
                }
            }

            if (paginaFixa) {
                const { error } = await cliente.from('corretora_imoveis')
                    .update({ proprietario_id: proprietarioId }).eq('id', id);
                if (error) throw error;
                return imovelAtual.codigo;
            }

            // 2. Fotos novas (a capa vai primeiro)
            const titulo = texto('titulo');
            const ordenadas = [...fotos].sort((a, b) => Number(b.capa) - Number(a.capa));
            const totalNovas = ordenadas.filter((f) => f.dataUrl).length;
            let enviadas = 0;
            const fotosFinais = [];
            for (const foto of ordenadas) {
                let caminho = foto.caminho;
                if (foto.dataUrl) {
                    mostrarStatus(`Enviando foto ${++enviadas} de ${totalNovas}…`);
                    const blob = await (await fetch(foto.dataUrl)).blob();
                    const extensao = blob.type === 'image/webp' ? 'webp' : 'jpg';
                    caminho = `${id}/${crypto.randomUUID()}.${extensao}`;
                    await enviarArquivo(cliente, caminho, blob, blob.type);
                    enviados.push(caminho);
                }
                const legenda = foto.legenda.trim();
                fotosFinais.push({
                    caminho,
                    legenda,
                    alt: foto.alt.trim() || [legenda, titulo].filter(Boolean).join(' - ')
                });
            }

            // 3. Vídeo
            let videoCaminho = videoAtual;
            if (videoNovo) {
                mostrarStatus('Enviando o vídeo… (pode levar alguns minutos)');
                videoCaminho = `${id}/video-${crypto.randomUUID()}.mp4`;
                await enviarArquivo(cliente, videoCaminho, videoNovo, 'video/mp4');
                enviados.push(videoCaminho);
            }

            // 4. Registro do imóvel
            mostrarStatus('Salvando…');
            const registro = {
                ...coletarImovel(),
                fotos: fotosFinais,
                video_caminho: videoCaminho,
                proprietario_id: proprietarioId
            };
            const { error } = imovelAtual
                ? await cliente.from('corretora_imoveis').update(registro).eq('id', id)
                : await cliente.from('corretora_imoveis').insert({ id, ...registro });
            if (error) throw error;
        } catch (erro) {
            // Desfaz o que foi enviado nesta tentativa
            if (enviados.length) await cliente.storage.from(BUCKET).remove(enviados);
            if (donoCriado) await cliente.from('corretora_proprietarios').delete().eq('id', donoCriado);
            throw erro;
        }

        // 5. Apaga do Storage as fotos removidas e o vídeo substituído
        const removidos = [...arquivosRemovidos];
        if (videoNovo && videoAtual) removidos.push(videoAtual);
        if (removidos.length) {
            const { error } = await cliente.storage.from(BUCKET).remove(removidos);
            if (error) console.warn('[Cadastro] Arquivos antigos não foram apagados:', error);
        }
        return texto('codigo').toUpperCase();
    }

    // Traduz o erro do banco para uma mensagem (e o campo, quando dá para saber)
    function traduzirErro(erro) {
        const detalhe = `${erro.message || ''} ${erro.details || ''}`;
        if (erro.code === '23505' && detalhe.includes('codigo')) {
            return { campo: $('codigo'), mensagem: 'Já existe um imóvel com este código.' };
        }
        if (erro.code === '23505' && detalhe.includes('slug')) {
            return { campo: $('slug'), mensagem: 'Já existe um imóvel com este endereço de página. Mude o slug.' };
        }
        if (detalhe.includes('slug não pode mudar')) {
            return { campo: $('slug'), mensagem: 'O endereço da página não pode mudar depois da publicação.' };
        }
        if (String(erro.statusCode) === '413' || /too large|maximum allowed size/i.test(detalhe)) {
            return { campo: null, mensagem: `Um dos arquivos é grande demais (limite de ${VIDEO_MAX_MB} MB).` };
        }
        return { campo: null, mensagem: 'Não foi possível salvar. Confira sua conexão e tente novamente.' };
    }

    form.addEventListener('submit', async (e) => {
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

        botaoSalvar.disabled = true;
        try {
            const codigo = await salvar();
            window.location.href = `imoveis.html?salvo=${encodeURIComponent(codigo)}`;
        } catch (erro) {
            console.error('[Cadastro] Falha ao salvar:', erro);
            const { campo, mensagem } = traduzirErro(erro);
            if (campo) mostrarErro(campo, mensagem);
            mostrarAviso(resumoErros, 'Não foi possível salvar', mensagem);
            botaoSalvar.disabled = false;
            mostrarStatus('');
        }
    });

    /* ======================================================
       INÍCIO: espera o login ser confirmado e carrega os dados
    ====================================================== */

    async function iniciar() {
        iniciarListas();
        atualizarTipo();
        atualizarFinalidade();

        const resultado = await sessao.pronto;
        if (!resultado || resultado.estado !== 'equipe') return;

        const statusCarregamento = $('statusCarregamento');
        statusCarregamento.hidden = false;

        try {
            const cliente = await sessao.obterCliente();
            const [donos, imoveis] = await Promise.all([
                cliente.from('corretora_proprietarios').select('id, nome, telefone, email, observacoes').order('nome'),
                cliente.from('corretora_imoveis').select('codigo, proprietario_id')
            ]);
            if (donos.error) throw donos.error;
            if (imoveis.error) throw imoveis.error;

            proprietarios = donos.data;
            imoveisPorDono = {};
            imoveis.data.forEach((i) => {
                if (i.proprietario_id) imoveisPorDono[i.proprietario_id] = (imoveisPorDono[i.proprietario_id] || 0) + 1;
            });
            preencherProprietarios();

            if (idEdicao) {
                const { data, error } = await cliente.from('corretora_imoveis').select('*').eq('id', idEdicao).maybeSingle();
                if (error) throw error;
                if (!data) {
                    statusCarregamento.textContent = 'Imóvel não encontrado. Ele pode ter sido excluído.';
                    return;
                }
                imovelAtual = data;
                preencherFormulario(data);
            } else {
                $('codigo').value = proximoCodigo(imoveis.data);
            }

            statusCarregamento.hidden = true;
            form.hidden = false;
            if (window.location.hash) {
                const alvo = document.querySelector(window.location.hash);
                if (alvo) alvo.scrollIntoView();
            }
        } catch (erro) {
            console.error('[Cadastro] Falha ao carregar:', erro);
            statusCarregamento.textContent = 'Não foi possível carregar os dados. Confira sua conexão e recarregue a página.';
        }
    }

    iniciar();
})();
