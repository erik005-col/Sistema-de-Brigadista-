/* SIGEB - Rutas de Faltas */
'use strict';

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const router = express.Router();
const faltasController = require('../controllers/faltasController');
const documentosService = require('../services/documentosService');
const { requerirAutenticacion } = require('../middlewares/authMiddleware');

documentosService.asegurarDirectorios();

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        documentosService.asegurarDirectorios();
        cb(null, documentosService.UPLOADS_DIR);
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
        cb(null, `falta-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!['.pdf', '.jpg', '.jpeg', '.png'].includes(ext)) {
            return cb(new Error('Solo se permiten imágenes (JPG, PNG) o PDF.'));
        }
        cb(null, true);
    }
});

// Asesora: registrar, consultar todas y revisar justificaciones
router.post('/', requerirAutenticacion(['ASESORA']), faltasController.registrarFalta);
router.get('/', requerirAutenticacion(['ASESORA']), faltasController.obtenerFaltas);
router.put('/:id/revision', requerirAutenticacion(['ASESORA']), faltasController.revisarJustificacion);

// Brigadista: consulta sus propias faltas, registra falta con justificación/foto y envía justificación
router.get('/me', requerirAutenticacion(['BRIGADISTA']), faltasController.obtenerFaltasPropias);
router.post('/me', requerirAutenticacion(['BRIGADISTA']), (req, res, next) => {
    upload.single('evidencia')(req, res, (err) => {
        if (err) return res.status(400).json({ exito: false, mensaje: err.message || 'Error al subir archivo.' });
        next();
    });
}, faltasController.registrarFaltaPropia);
router.post('/:id/justificar', requerirAutenticacion(['BRIGADISTA']), faltasController.justificarFalta);

// Ver comprobante adjunto (asesora o brigadista)
router.get('/evidencia/:nombre', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), faltasController.verEvidencia);

module.exports = router;
