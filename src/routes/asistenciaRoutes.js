const express = require('express');
const router = express.Router();
const asistenciaController = require('../controllers/asistenciaController');

router.post('/registro', asistenciaController.registrarAsistencia);
router.get('/historial', asistenciaController.obtenerHistorial);

module.exports = router;
