/* SIGEB - Rutas de Documentos y Evidencias */
'use strict';

const express = require('express');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const router = express.Router();

const documentosController = require('../controllers/documentosController');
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
        cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    }
});

const EXTENSIONES_PERMITIDAS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (!EXTENSIONES_PERMITIDAS.has(ext)) {
            return cb(new Error('Solo se permiten archivos PDF, JPG o PNG.'));
        }
        cb(null, true);
    }
});

router.get('/', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), documentosController.listarDocumentos);
router.get('/archivo/:nombre', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), documentosController.descargarArchivo);
router.post('/', requerirAutenticacion(['BRIGADISTA']), (req, res, next) => {
    upload.single('archivo')(req, res, (err) => {
        if (err) {
            return res.status(400).json({ exito: false, mensaje: err.message || 'Error al procesar el archivo.' });
        }
        next();
    });
}, documentosController.subirDocumento);
router.put('/:id/estado', requerirAutenticacion(['ASESORA']), documentosController.actualizarEstado);

module.exports = router;
