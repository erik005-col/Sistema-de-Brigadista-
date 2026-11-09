const express = require('express');
const router = express.Router();
const asistenciaController = require('../controllers/asistenciaController');

// Ruta POST para registrar asistencia
router.post('/registrar', asistenciaController.registrarAsistencia);

// Ruta GET para obtener historial de registros
router.get('/historial', asistenciaController.obtenerHistorial);

module.exports = router;
