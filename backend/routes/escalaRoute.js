import express from 'express';
import {
  statusDoMes,
  gerarParaMinisterio,
  desfazerMinisterio,
  finalizarMinisterio,
  reabrirMinisterio,
  listarEscalas,
  substituirVoluntarioNaVaga
} from '../controllers/escalaController.js';

const router = express.Router();

router.get('/', listarEscalas);
router.post('/gerar', gerarParaMinisterio);

router.get('/mes/:ano/:mes/status', statusDoMes);
router.delete('/mes/:ano/:mes/ministerio/:ministerioId', desfazerMinisterio);
router.post('/mes/:ano/:mes/ministerio/:ministerioId/finalizar', finalizarMinisterio);
router.post('/mes/:ano/:mes/ministerio/:ministerioId/reabrir', reabrirMinisterio);

router.put('/:escalaId/ministerio/:ministerioId/funcao/:funcao', substituirVoluntarioNaVaga);

export default router;