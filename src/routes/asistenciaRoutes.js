const express = require('express');
const router = express.Router();
const asistenciaController = require('../controllers/asistenciaController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.post('/registro', requerirAutenticacion(['BRIGADISTA']), asistenciaController.registrarAsistencia);
router.get('/estado/me', requerirAutenticacion(['BRIGADISTA']), asistenciaController.obtenerEstadoBrigadista);
router.get('/mi-historial', requerirAutenticacion(['BRIGADISTA']), asistenciaController.obtenerHistorialPropio);
router.get('/mi-mes', requerirAutenticacion(['BRIGADISTA']), asistenciaController.obtenerResumenMesPropio);
router.get('/historial', requerirAutenticacion(['ASESORA']), asistenciaController.obtenerHistorial);
router.get('/brigadistas', requerirAutenticacion(['ASESORA']), asistenciaController.listarBrigadistas);
router.get('/config-horas', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), asistenciaController.obtenerConfigHoras);
router.put('/config-horas', requerirAutenticacion(['ASESORA']), asistenciaController.actualizarConfigHoras);
router.get('/discrepancias', requerirAutenticacion(['ASESORA']), asistenciaController.listarDiscrepancias);
router.put('/discrepancias/:id/revisar', requerirAutenticacion(['ASESORA']), asistenciaController.revisarDiscrepancia);

module.exports = router;
