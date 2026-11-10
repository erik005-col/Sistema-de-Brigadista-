const express = require('express');
const router = express.Router();
const qrController = require('../controllers/qrController');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

router.get('/oficial', requerirAutenticacion(['ASESORA']), qrController.obtenerQrOficial);
router.post('/renovar', requerirAutenticacion(['ASESORA']), qrController.renovarQr);
router.post('/desactivar', requerirAutenticacion(['ASESORA']), qrController.desactivarQr);
router.post('/validar', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), qrController.validarQr);

module.exports = router;
