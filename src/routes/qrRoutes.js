const express = require('express');
const router = express.Router();
const qrController = require('../controllers/qrController');

router.get('/oficial', qrController.obtenerQrOficial);
router.post('/renovar', qrController.renovarQr);
router.post('/validar', qrController.validarQr);

module.exports = router;
