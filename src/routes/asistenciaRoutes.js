const express = require('express');
const router = express.Router();
const asistenciaController = require('../controllers/asistenciaController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.post('/registro', requerirAutenticacion(['BRIGADISTA']), asistenciaController.registrarAsistencia);
router.get('/estado/me', requerirAutenticacion(['BRIGADISTA']), asistenciaController.obtenerEstadoBrigadista);
router.get('/mi-historial', requerirAutenticacion(['BRIGADISTA']), asistenciaController.obtenerHistorialPropio);
router.get('/historial', requerirAutenticacion(['ASESORA']), asistenciaController.obtenerHistorial);
router.get('/brigadistas', requerirAutenticacion(['ASESORA']), asistenciaController.listarBrigadistas);

module.exports = router;
