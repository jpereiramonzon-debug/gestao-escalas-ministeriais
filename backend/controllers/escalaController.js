// Atende ao Caso de Uso "Gerar escala automática" (UC03) e Requisitos
// Funcionais RF03/RF04, aplicando as Regras de Negócio RN01 a RN05.
import { getDB } from '../config/db.js';
import { ObjectId } from 'mongodb';
import { gerarCultosDoMes } from '../utils/cultos.js';

function possuiRestricao(voluntario, dataCulto) {
  return (voluntario.restricoes || []).includes(dataCulto);
}

// Compara textos ignorando maiúsculas e acentos ("TERÇA" = "Terça" = "terca").
const semAcento = (texto) =>
  String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// RN02: o voluntário marca os DIAS DA SEMANA em que pode servir (ex.: "Terça"
// vale para todas as terças). Voluntário sem nenhum dia marcado é tratado
// como sempre disponível. O domingo cobre os dois cultos do dia (19h30 e o
// das 10h do primeiro domingo do mês).
function estaDisponivel(voluntario, culto) {
  if (!voluntario.disponibilidades || voluntario.disponibilidades.length === 0) {
    return true;
  }
  const diaDoCulto = semAcento(culto.diaSemana);
  return voluntario.disponibilidades.some((dia) => semAcento(dia) === diaDoCulto);
}

function escolherPorEquidade(candidatos, contagemDeEscalas) {
  return [...candidatos].sort((a, b) => {
    const contagemA = contagemDeEscalas.get(String(a._id)) || 0;
    const contagemB = contagemDeEscalas.get(String(b._id)) || 0;
    return contagemA - contagemB;
  })[0];
}

async function garantirCultosDoMes(db, ano, mes) {
  const cultosCalculados = gerarCultosDoMes(ano, mes);

  for (const culto of cultosCalculados) {
    await db.collection('escalas').updateOne(
      { data_culto: culto.data, horario: culto.horario },
      {
        $setOnInsert: {
          data_culto: culto.data,
          dia_semana: culto.diaSemana,
          horario: culto.horario,
          ministerios: [],
          status: 'rascunho',
          criado_em: new Date()
        }
      },
      { upsert: true }
    );
  }

  return db
    .collection('escalas')
    .find({ data_culto: { $regex: `^${ano}-${String(mes).padStart(2, '0')}` } })
    .sort({ data_culto: 1, horario: 1 })
    .toArray();
}

export async function statusDoMes(req, res) {
  try {
    const { ano, mes } = req.params;
    const db = getDB();

    const todosMinisterios = await db.collection('ministerios').find().toArray();
    const cultosDoMes = await garantirCultosDoMes(db, Number(ano), Number(mes));

    const idsProcessados = new Set();
    cultosDoMes.forEach((culto) => {
      culto.ministerios.forEach((min) => idsProcessados.add(String(min.ministerio_id)));
    });

    const ministeriosComStatus = todosMinisterios.map((min) => {
      let finalizado = false;
      for (const culto of cultosDoMes) {
        const bloco = culto.ministerios.find((m) => String(m.ministerio_id) === String(min._id));
        if (bloco) {
          finalizado = bloco.finalizado === true;
          break;
        }
      }

      return {
        _id: min._id,
        nome: min.nome,
        processado: idsProcessados.has(String(min._id)),
        finalizado
      };
    });

    res.status(200).json({
      total_cultos: cultosDoMes.length,
      ministerios: ministeriosComStatus
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao buscar status do mês.' });
  }
}

// Escolhe os voluntários de um ministério para um culto, sem repetir quem já
// está escalado nele (em qualquer ministério).
function montarVagas(ministerio, cultoDoc, voluntarios, contagemDeEscalas) {
  const voluntariosJaUsados = new Set();
  cultoDoc.ministerios.forEach((min) => {
    min.vagas_preenchidas.forEach((vaga) => {
      if (vaga.voluntario_id) voluntariosJaUsados.add(String(vaga.voluntario_id));
    });
  });

  const culto = { data: cultoDoc.data_culto, diaSemana: cultoDoc.dia_semana, horario: cultoDoc.horario };

  return ministerio.funcoes_obrigatorias.map((funcao) => {
    const candidatos = voluntarios.filter((voluntario) => {
      const pertenceAoMinisterio = (voluntario.ministerios || []).includes(ministerio.nome);
      const temAFuncao = (voluntario.funcoes || []).includes(funcao);
      const disponivel = estaDisponivel(voluntario, culto);
      const semRestricao = !possuiRestricao(voluntario, culto.data);
      const naoUsadoAinda = !voluntariosJaUsados.has(String(voluntario._id));

      return pertenceAoMinisterio && temAFuncao && disponivel && semRestricao && naoUsadoAinda;
    });

    if (candidatos.length === 0) {
      return { funcao, voluntario_id: null, nome: 'VAGO' };
    }

    const escolhido = escolherPorEquidade(candidatos, contagemDeEscalas);
    voluntariosJaUsados.add(String(escolhido._id));
    return { funcao, voluntario_id: escolhido._id, nome: escolhido.nome };
  });
}

// Grava o bloco do ministério no culto. O filtro é conferido pelo banco no
// momento da gravação: se outra geração simultânea (clique duplo ou outro
// ministério) já mudou o culto, nada é gravado; o culto é relido e as vagas
// são recalculadas. Devolve null se o ministério já estava no culto.
async function gravarMinisterioNoCulto(db, ministerio, cultoInicial, voluntarios, contagemDeEscalas) {
  const TENTATIVAS = 10;
  let cultoDoc = cultoInicial;

  for (let tentativa = 0; tentativa < TENTATIVAS; tentativa++) {
    const jaExisteEsteMinisterio = cultoDoc.ministerios.some(
      (min) => String(min.ministerio_id) === String(ministerio._id)
    );
    if (jaExisteEsteMinisterio) return null;

    const vagasPreenchidas = montarVagas(ministerio, cultoDoc, voluntarios, contagemDeEscalas);
    const idsEscolhidos = vagasPreenchidas.filter((vaga) => vaga.voluntario_id).map((vaga) => vaga.voluntario_id);

    const gravacao = await db.collection('escalas').updateOne(
      {
        _id: cultoDoc._id,
        'ministerios.ministerio_id': { $ne: ministerio._id },
        'ministerios.vagas_preenchidas.voluntario_id': { $nin: idsEscolhidos }
      },
      {
        $push: {
          ministerios: {
            ministerio_id: ministerio._id,
            ministerio_nome: ministerio.nome,
            vagas_preenchidas: vagasPreenchidas,
            finalizado: false
          }
        },
        $set: { atualizado_em: new Date() }
      }
    );

    if (gravacao.matchedCount === 1) return vagasPreenchidas;

    cultoDoc = await db.collection('escalas').findOne({ _id: cultoDoc._id });
    if (!cultoDoc) break;
  }

  throw new Error('Não foi possível gravar o ministério no culto: a escala está sendo alterada ao mesmo tempo.');
}

export async function gerarParaMinisterio(req, res) {
  try {
    const { ano, mes, ministerio_id } = req.body;

    if (!ano || !mes || !ministerio_id) {
      return res.status(400).json({ error: 'Informe ano, mês e ministerio_id.' });
    }

    const db = getDB();
    const ministerio = await db.collection('ministerios').findOne({ _id: new ObjectId(ministerio_id) });

    if (!ministerio) {
      return res.status(404).json({ error: 'Ministério não encontrado.' });
    }

    const voluntarios = await db.collection('voluntarios').find().toArray();
    const cultosDoMes = await garantirCultosDoMes(db, Number(ano), Number(mes));

    const contagemDeEscalas = new Map();
    const resultado = [];

    for (const cultoDoc of cultosDoMes) {
      const vagasPreenchidas = await gravarMinisterioNoCulto(db, ministerio, cultoDoc, voluntarios, contagemDeEscalas);

      if (!vagasPreenchidas) {
        resultado.push({ data_culto: cultoDoc.data_culto, horario: cultoDoc.horario, aviso: 'Já processado, pulado.' });
        continue;
      }

      vagasPreenchidas.forEach((vaga) => {
        if (!vaga.voluntario_id) return;
        const id = String(vaga.voluntario_id);
        contagemDeEscalas.set(id, (contagemDeEscalas.get(id) || 0) + 1);
      });

      resultado.push({ data_culto: cultoDoc.data_culto, horario: cultoDoc.horario, vagas_preenchidas: vagasPreenchidas });
    }

    res.status(201).json({
      message: `Ministério "${ministerio.nome}" processado para ${cultosDoMes.length} cultos.`,
      resultado
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao gerar escala do ministério.' });
  }
}

export async function desfazerMinisterio(req, res) {
  try {
    const { ano, mes, ministerioId } = req.params;
    const db = getDB();

    await db.collection('escalas').updateMany(
      { data_culto: { $regex: `^${ano}-${String(mes).padStart(2, '0')}` } },
      { $pull: { ministerios: { ministerio_id: new ObjectId(ministerioId) } } }
    );

    res.status(200).json({ message: 'Ministério removido da escala deste mês. Pode gerar novamente.' });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao desfazer ministério.' });
  }
}

export async function finalizarMinisterio(req, res) {
  try {
    const { ano, mes, ministerioId } = req.params;
    const db = getDB();

    const cultosDoMes = await db
      .collection('escalas')
      .find({ data_culto: { $regex: `^${ano}-${String(mes).padStart(2, '0')}` } })
      .sort({ data_culto: 1, horario: 1 })
      .toArray();

    const vagasAbertas = [];
    let ministerioFoiGerado = false;

    cultosDoMes.forEach((culto) => {
      const bloco = culto.ministerios.find((m) => String(m.ministerio_id) === ministerioId);
      if (!bloco) return;
      ministerioFoiGerado = true;

      bloco.vagas_preenchidas.forEach((vaga) => {
        if (vaga.nome === 'VAGO') {
          vagasAbertas.push(`${culto.data_culto} (${vaga.funcao})`);
        }
      });
    });

    if (!ministerioFoiGerado) {
      return res.status(400).json({ error: 'Gere a escala deste ministério antes de finalizar.' });
    }

    if (vagasAbertas.length > 0) {
      return res.status(400).json({
        error: `Não é possível finalizar: ainda há vagas em aberto em: ${vagasAbertas.join(', ')}`
      });
    }

    await db.collection('escalas').updateMany(
      {
        data_culto: { $regex: `^${ano}-${String(mes).padStart(2, '0')}` },
        'ministerios.ministerio_id': new ObjectId(ministerioId)
      },
      { $set: { 'ministerios.$[elem].finalizado': true } },
      { arrayFilters: [{ 'elem.ministerio_id': new ObjectId(ministerioId) }] }
    );

    res.status(200).json({ message: 'Ministério finalizado com sucesso para todo o mês.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao finalizar ministério.' });
  }
}

export async function reabrirMinisterio(req, res) {
  try {
    const { ano, mes, ministerioId } = req.params;
    const db = getDB();

    await db.collection('escalas').updateMany(
      {
        data_culto: { $regex: `^${ano}-${String(mes).padStart(2, '0')}` },
        'ministerios.ministerio_id': new ObjectId(ministerioId)
      },
      { $set: { 'ministerios.$[elem].finalizado': false } },
      { arrayFilters: [{ 'elem.ministerio_id': new ObjectId(ministerioId) }] }
    );

    res.status(200).json({ message: 'Ministério reaberto para edição.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Erro ao reabrir ministério.' });
  }
}

export async function listarEscalas(req, res) {
  try {
    const db = getDB();
    const { ano, mes } = req.query;

    const filtro = {};
    if (ano && mes) {
      const prefixo = `${ano}-${String(mes).padStart(2, '0')}`;
      filtro.data_culto = { $regex: `^${prefixo}` };
    }

    const escalas = await db.collection('escalas').find(filtro).sort({ data_culto: 1, horario: 1 }).toArray();
    res.status(200).json(escalas);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao buscar escalas.' });
  }
}

export async function substituirVoluntarioNaVaga(req, res) {
  try {
    const { escalaId, ministerioId, funcao } = req.params;
    const { novo_voluntario_id, novo_nome, forcar } = req.body;

    const db = getDB();
    const escala = await db.collection('escalas').findOne({ _id: new ObjectId(escalaId) });

    if (!escala) {
      return res.status(404).json({ error: 'Escala não encontrada.' });
    }

    const blocoMinisterio = escala.ministerios.find((min) => String(min.ministerio_id) === ministerioId);
    if (blocoMinisterio && blocoMinisterio.finalizado) {
      return res.status(400).json({
        error: 'Este ministério já foi finalizado neste mês. Reabra-o para poder editar as vagas.'
      });
    }

    const hoje = new Date().toISOString().slice(0, 10);
    const ehEscalaPassada = escala.data_culto < hoje;
    if (ehEscalaPassada && !forcar) {
      return res.status(403).json({
        error: 'Esta escala já ocorreu. Envie "forcar: true" para confirmar a edição retroativa.'
      });
    }

    const novoId = novo_voluntario_id ? new ObjectId(novo_voluntario_id) : null;
    const ehEstaVaga = (min, vaga) => String(min.ministerio_id) === ministerioId && vaga.funcao === funcao;

    // Uma pessoa só pode ocupar uma vaga por culto, em qualquer ministério.
    if (novoId) {
      for (const min of escala.ministerios) {
        const ocupada = min.vagas_preenchidas.find(
          (vaga) => String(vaga.voluntario_id) === String(novoId) && !ehEstaVaga(min, vaga)
        );
        if (ocupada) {
          return res.status(400).json({
            error: `${ocupada.nome} já está neste culto: ${min.ministerio_nome} (${ocupada.funcao}). Escolha outra pessoa.`
          });
        }
      }
    }

    const jaEstaNestaVaga = novoId && escala.ministerios.some((min) =>
      min.vagas_preenchidas.some((vaga) => ehEstaVaga(min, vaga) && String(vaga.voluntario_id) === String(novoId))
    );

    // Altera só esta vaga; o filtro confere de novo, na hora de gravar, se a
    // pessoa não foi escalada no culto por outra alteração simultânea.
    const filtro = { _id: escala._id };
    if (novoId && !jaEstaNestaVaga) {
      filtro['ministerios.vagas_preenchidas.voluntario_id'] = { $ne: novoId };
    }

    const gravacao = await db.collection('escalas').updateOne(
      filtro,
      {
        $set: {
          'ministerios.$[min].vagas_preenchidas.$[vaga]': { funcao, voluntario_id: novoId, nome: novo_nome || 'VAGO' },
          editado_em: new Date()
        }
      },
      { arrayFilters: [{ 'min.ministerio_id': new ObjectId(ministerioId) }, { 'vaga.funcao': funcao }] }
    );

    if (gravacao.matchedCount === 0) {
      return res.status(400).json({
        error: 'Esta pessoa acabou de ser escalada neste culto. Atualize a página e escolha outra.'
      });
    }

    res.status(200).json({ message: 'Vaga atualizada com sucesso.' });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao substituir voluntário na vaga.' });
  }
}