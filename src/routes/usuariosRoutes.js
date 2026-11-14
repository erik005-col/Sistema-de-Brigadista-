const express = require('express');
const router = express.Router();
const usuariosController = require('../controllers/usuariosController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.use(requerirAutenticacion(['ASESORA']));
router.get('/', usuariosController.listar);
router.post('/brigadistas', usuariosController.crearBrigadista);

module.exports = router;
