let todosMinisterios = [];
let todosVoluntarios = [];

document.addEventListener('DOMContentLoaded', () => {
    carregarMinisterios();
    carregarVoluntarios();

    document.getElementById('form-voluntario').addEventListener('submit', salvarVoluntario);
    document.getElementById('container-ministerios').addEventListener('change', () => atualizarFuncoesNaTela());
    document.getElementById('pesquisa').addEventListener('input', filtrarVoluntarios);
});

async function carregarMinisterios() {
    try {
        const response = await fetch('/api/ministerios');
        todosMinisterios = await response.json();
        
        const container = document.getElementById('container-ministerios');
        container.innerHTML = '';

        if (todosMinisterios.length === 0) {
            container.innerHTML = '<span class="form-hint">Nenhum ministério cadastrado ainda.</span>';
            return;
        }

        todosMinisterios.forEach(min => {
            const label = document.createElement('label');
            label.className = 'checkbox-pill';
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.name = 'ministerio';
            input.value = min.nome;
            label.append(input, ` ${min.nome}`);
            container.appendChild(label);
        });
    } catch (error) {
        console.error('Erro ao carregar ministérios:', error);
    }
}

function valoresMarcados(nomeDoCampo) {
    return Array.from(document.querySelectorAll(`input[name="${nomeDoCampo}"]:checked`)).map(cb => cb.value);
}

// Mostra as funções de todos os ministérios marcados. Ao marcar ou desmarcar
// um ministério, as funções que já estavam marcadas são mantidas.
function atualizarFuncoesNaTela(funcoesPreSelecionadas = valoresMarcados('funcao_apta')) {
    const nomesMarcados = valoresMarcados('ministerio');
    const container = document.getElementById('container-funcoes-voluntario');

    container.innerHTML = '';

    if (nomesMarcados.length === 0) {
        container.innerHTML = '<em style="color: #888;">Marque um ministério acima para carregar as funções...</em>';
        return;
    }

    // função -> ministérios marcados que a utilizam
    const ministeriosPorFuncao = new Map();
    todosMinisterios.filter(m => nomesMarcados.includes(m.nome)).forEach(m => {
        (m.funcoes_obrigatorias || []).forEach(funcao => {
            ministeriosPorFuncao.set(funcao, [...(ministeriosPorFuncao.get(funcao) || []), m.nome]);
        });
    });

    if (ministeriosPorFuncao.size === 0) {
        container.innerHTML = '<em style="color: red;">Este ministério não possui funções cadastradas. Vá em Cadastrar Ministérios primeiro.</em>';
        return;
    }

    ministeriosPorFuncao.forEach((nomes, funcao) => {
        const label = document.createElement('label');
        label.className = 'checkbox-item';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.name = 'funcao_apta';
        input.value = funcao;
        input.checked = funcoesPreSelecionadas.includes(funcao);
        const texto = nomesMarcados.length > 1 ? `${funcao} (${nomes.join(', ')})` : funcao;
        label.append(input, ` ${texto}`);
        container.appendChild(label);
    });
}

async function salvarVoluntario(event) {
    event.preventDefault();
    
    const id = document.getElementById('edit-id').value;
    const nome = document.getElementById('nome').value;
    const ministeriosSelecionados = valoresMarcados('ministerio');
    
    // Captura as funções marcadas
    const funcoesSelecionadas = valoresMarcados('funcao_apta');

    // Captura os dias da semana marcados
    const checkboxesDias = document.querySelectorAll('input[name="disponibilidade"]:checked');
    const diasSelecionados = Array.from(checkboxesDias).map(cb => cb.value);

    if (ministeriosSelecionados.length === 0) {
        avisar('Selecione ao menos um ministério.', 'aviso'); return;
    }
    if (funcoesSelecionadas.length === 0) {
        avisar('Selecione pelo menos uma função apta para o voluntário.', 'aviso'); return;
    }

    // Sem função em um dos ministérios, a pessoa nunca seria escalada nele.
    const semFuncao = todosMinisterios.find(m => ministeriosSelecionados.includes(m.nome)
        && !(m.funcoes_obrigatorias || []).some(funcao => funcoesSelecionadas.includes(funcao)));
    if (semFuncao) {
        avisar(`Marque ao menos uma função do ministério "${semFuncao.nome}" ou desmarque esse ministério.`, 'aviso'); return;
    }

    // A tela não edita as restrições de data; na edição, mantém as que já existem.
    const voluntarioAtual = todosVoluntarios.find(v => v._id === id);

    const voluntarioData = {
        nome: nome,
        ministerios: ministeriosSelecionados,
        funcoes: funcoesSelecionadas,
        disponibilidades: diasSelecionados, 
        restricoes: voluntarioAtual?.restricoes || []
    };

    try {
        const url = id ? `/api/voluntarios/${id}` : '/api/voluntarios';
        const method = id ? 'PUT' : 'POST';

        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(voluntarioData)
        });

        if (response.ok) {
            avisar(id ? 'Voluntário atualizado!' : 'Voluntário cadastrado!', 'sucesso');
            cancelarEdicao();
            carregarVoluntarios(); 
        } else {
            const data = await response.json();
            avisar(`Erro: ${data.error || 'Falha ao salvar.'}`, 'erro');
        }
    } catch (error) {
        console.error('Erro ao salvar voluntário:', error);
        avisar('Erro de conexão ao salvar voluntário.', 'erro');
    }
}

async function carregarVoluntarios() {
    const lista = document.getElementById('lista-voluntarios');
    try {
        lista.innerHTML = '<em>Carregando voluntários...</em>';
        const response = await fetch('/api/voluntarios');
        todosVoluntarios = await response.json();
        renderizarVoluntarios(todosVoluntarios);
    } catch (error) {
        console.error('Erro ao carregar voluntários:', error);
        lista.innerHTML = '<em style="color: red;">Erro ao carregar voluntários.</em>';
    }
}

function renderizarVoluntarios(voluntarios) {
    const lista = document.getElementById('lista-voluntarios');
    lista.innerHTML = '';

    if (voluntarios.length === 0) {
        lista.innerHTML = '<em>Nenhum voluntário encontrado.</em>';
        return;
    }

    voluntarios.forEach(vol => {
        const minText = (vol.ministerios || []).join(', ');
        const funcText = (vol.funcoes || []).join(', ');
        
        // Se a lista estiver vazia, escreve "Sempre Disponível", se não, junta os dias com vírgula
        let dispText = (vol.disponibilidades && vol.disponibilidades.length > 0) 
            ? vol.disponibilidades.join(', ') 
            : 'Sempre Disponível';

        const div = document.createElement('div');
        div.className = 'item-lista';
        div.innerHTML = `
            <div class="item-info">
                <div class="item-nome">${vol.nome}</div>
                <div class="item-detalhes">
                    <strong>Ministério(s):</strong> ${minText || 'Nenhum'}<br>
                    <strong>Funções Aptas:</strong> ${funcText || 'Nenhuma'}<br>
                    <strong>Disponibilidade:</strong> <span style="color:#27ae60;">${dispText}</span>
                </div>
            </div>
            <div class="acoes">
                <button class="btn-acao" onclick="editarVoluntario('${vol._id}')">Editar</button>
                <button class="btn-acao btn-excluir" onclick="excluirVoluntario('${vol._id}')">Excluir</button>
            </div>
        `;
        lista.appendChild(div);
    });
}

function filtrarVoluntarios(event) {
    const termo = event.target.value.toLowerCase();
    const filtrados = todosVoluntarios.filter(vol => {
        const nome = (vol.nome || '').toLowerCase();
        const ministerios = (vol.ministerios || []).join(' ').toLowerCase();
        const funcoes = (vol.funcoes || []).join(' ').toLowerCase();
        return nome.includes(termo) || ministerios.includes(termo) || funcoes.includes(termo);
    });
    renderizarVoluntarios(filtrados);
}

function editarVoluntario(id) {
    const vol = todosVoluntarios.find(v => v._id === id);
    if (!vol) return;

    document.getElementById('edit-id').value = vol._id;
    document.getElementById('nome').value = vol.nome;
    
    document.querySelectorAll('input[name="ministerio"]').forEach(cb => {
        cb.checked = (vol.ministerios || []).includes(cb.value);
    });

    // Carrega as funções na tela e já marca as que o voluntário possui
    atualizarFuncoesNaTela(vol.funcoes || []);

    // Marca os dias da semana corretos
    const checkboxesDias = document.querySelectorAll('input[name="disponibilidade"]');
    checkboxesDias.forEach(cb => {
        cb.checked = vol.disponibilidades && vol.disponibilidades.includes(cb.value);
    });

    document.getElementById('btn-submit').textContent = 'Atualizar Voluntário';
    document.getElementById('btn-cancelar').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cancelarEdicao() {
    document.getElementById('form-voluntario').reset();
    document.getElementById('edit-id').value = '';
    
    // Limpa a tela de funções
    document.getElementById('container-funcoes-voluntario').innerHTML = '<em style="color: #888;">Marque um ministério acima para carregar as funções...</em>';
    
    // Desmarca todos os dias
    const checkboxesDias = document.querySelectorAll('input[name="disponibilidade"]');
    checkboxesDias.forEach(cb => cb.checked = false);

    document.getElementById('btn-submit').textContent = 'Salvar Voluntário';
    document.getElementById('btn-cancelar').style.display = 'none';
}

async function excluirVoluntario(id) {
    if (!(await confirmar('Tem certeza que deseja excluir este voluntário?', { titulo: 'Confirmar exclusão', textoConfirmar: 'Excluir', perigo: true }))) return;

    try {
        const response = await fetch(`/api/voluntarios/${id}`, { method: 'DELETE' });
        if (response.ok) {
            avisar('Voluntário excluído!', 'sucesso');
            carregarVoluntarios();
        } else {
            const data = await response.json().catch(() => ({}));
            avisar(data.error || 'Erro ao excluir voluntário.', 'erro');
        }
    } catch (error) {
        avisar('Erro de conexão ao excluir.', 'erro');
    }
}