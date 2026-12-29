// Atende ao Caso de Uso UC01 (Manter Voluntários) e Requisito Funcional RF01
// Modelagem NoSQL (Cap 4.4): Dados e disponibilidades como subdocumentos embutidos
import { getDB } from '../config/db.js';
import { ObjectId } from 'mongodb';

export async function listarVoluntarios(req, res) {
  try {
    const db = getDB();
    const voluntarios = await db.collection('voluntarios').find().toArray();
    res.status(200).json(voluntarios);
  } catch (error) {
    res.status(500).json({ error: 'Erro ao buscar voluntários.' });
  }
}

// RNF04 - Validação em camada: confirma que todos os ministérios existem e
// que cada função informada pertence a pelo menos um deles (evita
// "Baixista no Diaconato" quando Baixista só existe no Louvor). Assim a
// mesma pessoa serve em vários ministérios com um único cadastro.
async function validarMinisteriosEFuncoes(db, nomesMinisterios, funcoes) {
  const ministerios = await db
    .collection('ministerios')
    .find({ nome: { $in: nomesMinisterios } })
    .toArray();

  const inexistente = nomesMinisterios.find((nome) => !ministerios.some((min) => min.nome === nome));
  if (inexistente) {
    return { valido: false, erro: `O ministério "${inexistente}" não existe. Cadastre-o antes.` };
  }

  const funcoesPermitidas = [...new Set(ministerios.flatMap((min) => min.funcoes_obrigatorias))];
  const funcoesInvalidas = (funcoes || []).filter((funcao) => !funcoesPermitidas.includes(funcao));

  if (funcoesInvalidas.length > 0) {
    return {
      valido: false,
      erro: `As funções [${funcoesInvalidas.join(', ')}] não existem em [${nomesMinisterios.join(', ')}]. Funções cadastradas: [${funcoesPermitidas.join(', ')}]`
    };
  }

  return { valido: true };
}

export async function criarVoluntario(req, res) {
  try {
    const { nome, ministerios, funcoes, disponibilidades, restricoes } = req.body;

    if (!nome || !ministerios || ministerios.length === 0) {
      return res.status(400).json({ error: 'Nome e ao menos um ministério são obrigatórios.' });
    }

    const db = getDB();

    const validacao = await validarMinisteriosEFuncoes(db, ministerios, funcoes);
    if (!validacao.valido) {
      return res.status(400).json({ error: validacao.erro });
    }

    const novoVoluntario = {
      nome,
      ministerios: ministerios || [],
      funcoes: funcoes || [],
      disponibilidades: disponibilidades || [],
      restricoes: restricoes || [],
      criado_em: new Date()
    };

    const resultado = await db.collection('voluntarios').insertOne(novoVoluntario);
    res.status(201).json({ _id: resultado.insertedId, ...novoVoluntario });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao cadastrar voluntario.' });
  }
}

export async function atualizarVoluntario(req, res) {
  try {
    const { id } = req.params;
    const { nome, ministerios, funcoes, disponibilidades, restricoes } = req.body;

    if (!nome || !ministerios || ministerios.length === 0) {
      return res.status(400).json({ error: 'Nome e ao menos um ministério são obrigatórios.' });
    }

    const db = getDB();

    const validacao = await validarMinisteriosEFuncoes(db, ministerios, funcoes);
    if (!validacao.valido) {
      return res.status(400).json({ error: validacao.erro });
    }

    const resultado = await db.collection('voluntarios').updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          nome,
          ministerios,
          funcoes: funcoes || [],
          disponibilidades: disponibilidades || [],
          restricoes: restricoes || [],
          atualizado_em: new Date()
        }
      }
    );

    if (resultado.matchedCount === 0) {
      return res.status(404).json({ error: 'Voluntário não encontrado.' });
    }

    res.status(200).json({ message: 'Voluntário atualizado com sucesso.' });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao atualizar voluntário.' });
  }
}

export async function deletarVoluntario(req, res) {
  try {
    const { id } = req.params;
    const db = getDB();
    const resultado = await db.collection('voluntarios').deleteOne({ _id: new ObjectId(id) });

    if (resultado.deletedCount === 0) {
      return res.status(404).json({ error: 'Voluntário não encontrado.' });
    }

    res.status(200).json({ message: 'Voluntário removido com sucesso.' });
  } catch (error) {
    res.status(500).json({ error: 'Erro ao remover voluntário.' });
  }
}