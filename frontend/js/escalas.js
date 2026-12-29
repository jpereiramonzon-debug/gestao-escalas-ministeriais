let todosVoluntarios = [];
let cultosAtuais = []; 

// A tela abre no mês atual (o usuário pode trocar depois).
function preencherMesAtual() {
    const hoje = new Date();
    const inputAno = document.getElementById('input-ano');
    const inputMes = document.getElementById('input-mes');
    if (inputAno) inputAno.value = hoje.getFullYear();
    if (inputMes) inputMes.value = hoje.getMonth() + 1;
}

document.addEventListener('DOMContentLoaded', () => {
    preencherMesAtual();
    carregarMinisteriosParaEscala();
    carregarVoluntarios(); 
    carregarEscalas();

    const selectMin = document.getElementById('select-ministerio-gerar');
    if (selectMin) selectMin.addEventListener('change', renderizarTabelaEscalas);
    
    const inputAno = document.getElementById('input-ano');
    if (inputAno) inputAno.addEventListener('change', carregarEscalas);
    
    const inputMes = document.getElementById('input-mes');
    if (inputMes) inputMes.addEventListener('change', carregarEscalas);
});

async function carregarVoluntarios() {
    try {
        const response = await fetch('/api/voluntarios');
        if (response.ok) {
            const data = await response.json();
            todosVoluntarios = Array.isArray(data) ? data : [];
        }
    } catch (error) {
        console.error('Erro ao carregar voluntários:', error);
    }
}

async function carregarMinisteriosParaEscala() {
    try {
        const response = await fetch('/api/ministerios');
        const data = await response.json();
        
        const select = document.getElementById('select-ministerio-gerar');
        if (!select) return;
        
        select.innerHTML = '<option value="">-- Todos os Ministérios --</option>';
        
        const ministerios = Array.isArray(data) ? data : [];
        
        ministerios.forEach(min => {
            const option = document.createElement('option');
            option.value = min._id; 
            option.textContent = min.nome;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Erro ao carregar ministérios:', error);
        const select = document.getElementById('select-ministerio-gerar');
        if(select) select.innerHTML = '<option value="">Erro ao carregar</option>';
    }
}

// Evita gerar duas vezes com um clique duplo.
let gerandoEscala = false;

function travarBotaoGerar(travado) {
    gerandoEscala = travado;
    const botao = document.querySelector('button[onclick="gerarEscala()"]');
    if (botao) botao.disabled = travado;
}

async function gerarEscala() {
    if (gerandoEscala) return;

    const select = document.getElementById('select-ministerio-gerar');
    const inputAno = document.getElementById('input-ano');
    const inputMes = document.getElementById('input-mes');
    
    if (!select || !inputAno || !inputMes) return;
    
    const ministerioId = select.value;
    const ano = inputAno.value;
    const mes = inputMes.value;
    
    if (!ministerioId || !ano || !mes) {
        alert('Por favor, preencha o ano, mês e selecione um ministério.');
        return;
    }

    travarBotaoGerar(true);
    try {
        const response = await fetch('/api/escalas/gerar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ano: Number(ano), mes: Number(mes), ministerio_id: ministerioId })
        });

        const data = await response.json();

        if (response.ok) {
            alert(data.message || 'Escala gerada com sucesso!');
            carregarEscalas(); 
        } else {
            alert(`Erro: ${data.error || 'Não foi possível gerar'}`);
        }
    } catch (error) {
        console.error('Erro ao gerar escala:', error);
        alert(`Erro de conexão ao tentar gerar a escala.`);
    } finally {
        travarBotaoGerar(false);
    }
}

function formatarDataParaExtenso(dataString) {
    if (!dataString) return '';
    const partes = dataString.split('-'); 
    if (partes.length !== 3) return dataString;

    const dataObj = new Date(partes[0], partes[1] - 1, partes[2]);
    const dia = String(dataObj.getDate()).padStart(2, '0');
    const meses = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
    const mes = meses[dataObj.getMonth()];
    const diasSemana = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];
    const diaSemana = diasSemana[dataObj.getDay()];

    return `${dia} ${mes} ${diaSemana}`;
}

async function carregarEscalas() {
    try {
        const ano = document.getElementById('input-ano')?.value || new Date().getFullYear();
        const mes = document.getElementById('input-mes')?.value || (new Date().getMonth() + 1);
        
        const response = await fetch(`/api/escalas?ano=${ano}&mes=${mes}`);
        const data = await response.json();
        
        cultosAtuais = Array.isArray(data) ? data : [];
        renderizarTabelaEscalas(); 
    } catch (error) {
        console.error('Erro ao carregar escalas:', error);
    }
}

// Prepara um texto para ser passado em um onclick="..." do HTML. Sem isso,
// nomes com apóstrofo ou aspas (ex.: D'Ávila) quebram o botão.
function textoParaOnclick(texto) {
    return JSON.stringify(String(texto ?? ''))
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

function renderizarTabelaEscalas() {
    const tbody = document.getElementById('tbody-escalas');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    const ministerioSelecionado = document.getElementById('select-ministerio-gerar')?.value || '';
    const ministeriosDoMes = new Map();

    cultosAtuais.forEach(culto => {
        const dataFormatada = formatarDataParaExtenso(culto.data_culto);
        const dataHorario = `${dataFormatada} às ${culto.horario}`;

        if (culto.ministerios && Array.isArray(culto.ministerios)) {
            culto.ministerios.forEach(min => {
                
                if (ministerioSelecionado && min.ministerio_id !== ministerioSelecionado) {
                    return; 
                }
                
                if (!ministeriosDoMes.has(min.ministerio_id)) {
                    ministeriosDoMes.set(min.ministerio_id, {
                        nome: min.ministerio_nome,
                        finalizado: min.finalizado
                    });
                }

                const tr = document.createElement('tr');
                let htmlVagas = '<div style="display:flex; flex-direction:column;">';
                
                if (min.vagas_preenchidas && Array.isArray(min.vagas_preenchidas)) {
                    min.vagas_preenchidas.forEach(vaga => {
                        const classeVago = vaga.nome === 'VAGO' ? 'vaga-nome--vago' : '';

                        let btnEditarHtml = '';
                        if (!min.finalizado) {
                            btnEditarHtml = `<button class="btn-editar" onclick="abrirModalEditar('${culto._id}', '${min.ministerio_id}', ${textoParaOnclick(vaga.funcao)}, ${textoParaOnclick(vaga.nome)}, '${dataHorario}')">Editar</button>`;
                        }

                        htmlVagas += `
                            <div class="vaga-item">
                                <span><strong>${vaga.funcao}:</strong> <span class="${classeVago}">${vaga.nome}</span></span>
                                ${btnEditarHtml}
                            </div>
                        `;
                    });
                }
                htmlVagas += '</div>';

                const statusTxt = min.finalizado
                    ? '<span class="badge badge--salva">Salva</span>'
                    : '<span class="badge badge--rascunho">Rascunho</span>';

                tr.innerHTML = `
                    <td class="td-centro">${dataHorario}</td>
                    <td class="td-centro"><strong>${min.ministerio_nome}</strong></td>
                    <td>${htmlVagas}</td>
                    <td class="td-centro">${statusTxt}</td>
                `;
                tbody.appendChild(tr);
            });
        }
    });

    renderizarPainelAcoes(ministeriosDoMes);
}

function renderizarPainelAcoes(ministeriosDoMes) {
    const painel = document.getElementById('painel-acoes');
    const listaAcoes = document.getElementById('lista-acoes-mes');
    
    if (!painel || !listaAcoes) return;
    
    listaAcoes.innerHTML = '';

    if (ministeriosDoMes.size === 0) {
        painel.style.display = 'none';
        return;
    }

    painel.style.display = 'block';

    ministeriosDoMes.forEach((dados, id) => {
        const div = document.createElement('div');
        div.className = 'linha-acao';
        
        let statusHtml = dados.finalizado
            ? '<span class="badge badge--salva">Salva</span>'
            : '<span class="badge badge--rascunho">Rascunho</span>';

        let botaoHtml = dados.finalizado
            ? `<div class="acoes-linha">
                 <button class="btn-acao btn-whatsapp-ministerio" onclick="compartilharWhatsAppCompleto('${id}', '${dados.nome}')">Enviar ao Ministério</button>
                 <button class="btn-acao btn-whatsapp-individual" onclick="abrirModalWhatsApp('${id}', '${dados.nome}')">Enviar Individual</button>
               </div>`
            : `<button class="btn-salvar-mes" onclick="finalizarMinisterioEscala('${id}')">Salvar Escala do Mês</button>`;

        div.innerHTML = `
            <div class="linha-acao-nome"><strong>${dados.nome}</strong></div>
            <div class="linha-acao-controles">${statusHtml} ${botaoHtml}</div>
        `;
        listaAcoes.appendChild(div);
    });
}

function compartilharWhatsAppCompleto(ministerioId, nomeMinisterio) {
    const mesAtual = document.getElementById('input-mes').value;
    const anoAtual = document.getElementById('input-ano').value;
    
    let mensagem = `*ESCALA DO MÊS - ${nomeMinisterio.toUpperCase()}* (${mesAtual}/${anoAtual})\n\n`;

    let encontrouCultos = false;

    cultosAtuais.forEach(culto => {
        const blocoMinisterio = culto.ministerios.find(m => String(m.ministerio_id) === String(ministerioId));
        
        if (blocoMinisterio) {
            encontrouCultos = true;
            const dataFormatada = formatarDataParaExtenso(culto.data_culto);
            mensagem += `*${dataFormatada} às ${culto.horario}*\n`;
            
            blocoMinisterio.vagas_preenchidas.forEach(vaga => {
                mensagem += `- ${vaga.funcao}: ${vaga.nome}\n`;
            });
            mensagem += `\n`; 
        }
    });

    if (!encontrouCultos) {
        alert("Não foram encontrados cultos para este ministério.");
        return;
    }

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`;
    window.open(url, '_blank');
}

function abrirModalWhatsApp(ministerioId, nomeMinisterio) {
    document.getElementById('zap-ministerio-id').value = ministerioId;
    document.getElementById('zap-ministerio-nome').value = nomeMinisterio;
    
    const select = document.getElementById('select-voluntario-whatsapp');
    select.innerHTML = '<option value="">-- Selecione o Voluntário --</option>';
    
    const voluntariosEscalados = new Map();
    
    cultosAtuais.forEach(culto => {
        const bloco = culto.ministerios.find(m => String(m.ministerio_id) === String(ministerioId));
        if (bloco && bloco.vagas_preenchidas) {
            bloco.vagas_preenchidas.forEach(vaga => {
                if (vaga.voluntario_id && vaga.nome !== 'VAGO') {
                    voluntariosEscalados.set(String(vaga.voluntario_id), vaga.nome);
                }
            });
        }
    });
    
    if (voluntariosEscalados.size === 0) {
        alert('Nenhum voluntário escalado neste ministério (todas as vagas estão livres).');
        return;
    }
    
    voluntariosEscalados.forEach((nome, id) => {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = nome;
        select.appendChild(option);
    });
    
    document.getElementById('modal-whatsapp').style.display = 'flex';
}

function fecharModalWhatsApp() {
    document.getElementById('modal-whatsapp').style.display = 'none';
}

function gerarMensagemWhatsApp() {
    const select = document.getElementById('select-voluntario-whatsapp');
    const voluntarioId = select.value;
    const voluntarioNome = select.options[select.selectedIndex]?.textContent;
    const ministerioId = document.getElementById('zap-ministerio-id').value;
    const nomeMinisterio = document.getElementById('zap-ministerio-nome').value;
    const mesAtual = document.getElementById('input-mes').value;
    const anoAtual = document.getElementById('input-ano').value;
    
    if (!voluntarioId) {
        alert('Por favor, selecione um voluntário na lista.');
        return;
    }
    
    let mensagem = `Olá *${voluntarioNome}*,\n\nSegue sua escala para o ministério *${nomeMinisterio.toUpperCase()}* (${mesAtual}/${anoAtual}):\n\n`;
    
    let encontrouVagas = false;
    
    cultosAtuais.forEach(culto => {
        const bloco = culto.ministerios.find(m => String(m.ministerio_id) === String(ministerioId));
        if (bloco && bloco.vagas_preenchidas) {
            const vagasDoVoluntario = bloco.vagas_preenchidas.filter(v => String(v.voluntario_id) === String(voluntarioId));
            
            if (vagasDoVoluntario.length > 0) {
                encontrouVagas = true;
                const dataFormatada = formatarDataParaExtenso(culto.data_culto);
                mensagem += `*${dataFormatada} às ${culto.horario}*\n`;
                vagasDoVoluntario.forEach(v => {
                    mensagem += `  - Função: ${v.funcao}\n`;
                });
                mensagem += `\n`; 
            }
        }
    });
    
    mensagem += `Deus abençoe seu serviço!`;
    
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`;
    window.open(url, '_blank');
    
    fecharModalWhatsApp();
}

async function finalizarMinisterioEscala(ministerioId) {
    const ano = document.getElementById('input-ano').value;
    const mes = document.getElementById('input-mes').value;
    
    try {
        const response = await fetch(`/api/escalas/mes/${ano}/${mes}/ministerio/${ministerioId}/finalizar`, {
            method: 'POST'
        });
        
        const text = await response.text();
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            alert(`ERRO ${response.status}: A rota de salvar não foi encontrada. REINICIE o seu servidor Node.js (CTRL+C e npm start).`);
            return;
        }
        
        if (response.ok) {
            alert('Escala do ministério salva com sucesso para este mês!');
            carregarEscalas();
        } else {
            alert(`Atenção: ${data.error}`);
        }
    } catch (error) {
        alert(`Erro de conexão ao tentar salvar: ${error.message}`);
    }
}

// Onde a pessoa já está neste culto, fora da vaga que está sendo editada.
// Compara também pelo nome, para apontar cadastros repetidos da mesma pessoa.
function vagaOcupadaNoCulto(voluntario, escalaId, ministerioId, funcao) {
    const culto = cultosAtuais.find(c => c._id === escalaId);
    const nome = (voluntario.nome || '').trim().toLowerCase();
    let mesmoNome = null;

    for (const min of culto?.ministerios || []) {
        for (const vaga of min.vagas_preenchidas || []) {
            if (!vaga.voluntario_id) continue;
            if (min.ministerio_id === ministerioId && vaga.funcao === funcao) continue;
            const local = `${min.ministerio_nome} - ${vaga.funcao}`;
            if (vaga.voluntario_id === voluntario._id) return { local, mesmoCadastro: true };
            if ((vaga.nome || '').trim().toLowerCase() === nome) mesmoNome = { local, mesmoCadastro: false };
        }
    }
    return mesmoNome;
}

function abrirModalEditar(escalaId, ministerioId, funcao, nomeAtual, dataHorario) {
    document.getElementById('edit-escala-id').value = escalaId;
    document.getElementById('edit-ministerio-id').value = ministerioId;
    document.getElementById('edit-funcao').value = funcao;
    
    document.getElementById('edit-info').innerHTML = 
        `<strong>Data:</strong> ${dataHorario}<br>
         <strong>Função:</strong> ${funcao}<br>
         <strong>Escalado Atual:</strong> <span style="color:blue;">${nomeAtual}</span>`;
    
    const select = document.getElementById('select-novo-voluntario');
    select.innerHTML = ''; 
    
    const voluntariosAptos = todosVoluntarios.filter(vol => {
        return vol.funcoes && vol.funcoes.includes(funcao);
    });

    if (voluntariosAptos.length === 0) {
        const option = document.createElement('option');
        option.value = "";
        option.textContent = "Nenhum voluntário apto para esta função";
        select.appendChild(option);
    } else {
        voluntariosAptos.forEach(vol => {
            const option = document.createElement('option');
            option.value = vol._id;
            option.textContent = vol.nome;

            const ocupada = vagaOcupadaNoCulto(vol, escalaId, ministerioId, funcao);
            if (ocupada?.mesmoCadastro) {
                option.textContent += ` (já escalado: ${ocupada.local})`;
                option.disabled = true;
            } else if (ocupada) {
                option.textContent += ` (atenção: mesmo nome em ${ocupada.local})`;
            }
            select.appendChild(option);
        });
    }

    document.getElementById('modal-editar').style.display = 'flex';
}

function fecharModal() {
    document.getElementById('modal-editar').style.display = 'none';
}

async function salvarEdicaoVaga() {
    const escalaId = document.getElementById('edit-escala-id').value;
    const ministerioId = document.getElementById('edit-ministerio-id').value;
    const funcao = document.getElementById('edit-funcao').value;
    const voluntarioIdSelecionado = document.getElementById('select-novo-voluntario').value;
    
    if (!voluntarioIdSelecionado) {
        alert('É obrigatório selecionar um voluntário. A escala não pode ficar vaga.');
        return;
    }
    
    let novo_nome = 'VAGO';
    const volEncontrado = todosVoluntarios.find(v => v._id === voluntarioIdSelecionado);
    if (volEncontrado) {
        novo_nome = volEncontrado.nome;
    }

    try {
        const response = await fetch(`/api/escalas/${escalaId}/ministerio/${ministerioId}/funcao/${funcao}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                novo_voluntario_id: voluntarioIdSelecionado, 
                novo_nome: novo_nome, 
                forcar: true 
            })
        });

        const text = await response.text();
        let data;
        try {
            data = JSON.parse(text);
        } catch (e) {
            alert(`Erro ${response.status}: A rota não foi encontrada.`);
            return;
        }

        if (response.ok) {
            alert('Voluntário atualizado com sucesso!');
            fecharModal();
            carregarEscalas(); 
        } else {
            alert(`Erro: ${data.error}`);
        }
    } catch (error) {
        console.error('Erro ao salvar edição:', error);
        alert('Erro de conexão ao salvar a edição.');
    }
}