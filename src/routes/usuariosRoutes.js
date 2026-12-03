const express = require('express');
const router = express.Router();
const usuariosController = require('../controllers/usuariosController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.use(requerirAutenticacion(['ASESORA']));
router.get('/', usuariosController.listar);
router.post('/brigadistas', usuariosController.crearBrigadista);
router.put('/brigadistas/:matricula', usuariosController.editarBrigadista);
router.patch('/brigadistas/:matricula/estado', usuariosController.cambiarEstadoBrigadista);

module.exports = router;
