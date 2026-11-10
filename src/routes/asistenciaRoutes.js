const express = require('express');
const router = express.Router();
const asistenciaController = require('../controllers/asistenciaController');

router.post('/registro', asistenciaController.registrarAsistencia);
router.get('/estado/:matricula', asistenciaController.obtenerEstadoBrigadista);
router.get('/historial', asistenciaController.obtenerHistorial);
router.get('/brigadistas', asistenciaController.listarBrigadistas);

module.exports = router;
