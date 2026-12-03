/* SIGEB - Controlador de Documentos y Evidencias */
'use strict';

const path = require('path');
const fs = require('fs');
const documentosService = require('../services/documentosService');

exports.subirDocumento = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ exito: false, mensaje: 'Debes adjuntar un archivo (PDF, JPG o PNG, máx. 5 MB).' });
        }
        const esAsesora = req.usuario?.rol === 'ASESORA';
        const matricula = esAsesora && req.body.matricula
            ? String(req.body.matricula).trim().toUpperCase()
            : req.usuario?.matricula;

        if (!matricula) {
            return res.status(400).json({ exito: false, mensaje: 'Se requiere la matrícula del brigadista.' });
        }

        const resultado = await documentosService.registrarDocumento({
            matricula,
            nombreOriginal: req.file.originalname,
            nombreArchivo: req.file.filename,
            tipo: req.body.tipo || 'EVIDENCIA',
            descripcion: req.body.descripcion || null,
            tamanoBytes: req.file.size,
            subidoPor: req.usuario?.identificador || matricula
        });

        if (!resultado.exito) {
            return res.status(400).json(resultado);
        }
        return res.status(201).json({ exito: true, documento: resultado.documento });
    } catch (err) {
        console.error('Error al subir documento:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al guardar el documento.' });
    }
};

exports.listarDocumentos = async (req, res) => {
    try {
        const esAsesora = req.usuario?.rol === 'ASESORA';
        const matricula = esAsesora ? (req.query.matricula || null) : req.usuario?.matricula;
        const lista = await documentosService.obtenerDocumentos(matricula);
        return res.status(200).json(lista);
    } catch (err) {
        console.error('Error al listar documentos:', err.message);
        return res.status(500).json({ error: 'No fue posible obtener los documentos.' });
    }
};

exports.actualizarEstado = async (req, res) => {
    try {
        const { id } = req.params;
        const { estado, observacionRevision } = req.body;
        const est = String(estado || '').trim().toUpperCase();
        const motivo = typeof observacionRevision === 'string' ? observacionRevision.trim() : '';
        if (est === 'RECHAZADO' && !motivo) {
            return res.status(400).json({ exito: false, mensaje: 'Debes escribir el motivo del rechazo para el brigadista.' });
        }
        const revisadoPor = req.usuario?.correo || req.usuario?.identificador || 'asesora';
        const resultado = await documentosService.actualizarEstadoDocumento(id, {
            estado: est,
            observacionRevision: motivo || null,
            revisadoPor
        });
        if (!resultado.exito) {
            return res.status(resultado.mensaje === 'Documento no encontrado.' ? 404 : 400).json(resultado);
        }
        return res.status(200).json(resultado);
    } catch (err) {
        console.error('Error al actualizar estado del documento:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al revisar el documento.' });
    }
};

exports.descargarArchivo = async (req, res) => {
    try {
        const nombre = path.basename(req.params.nombre || '');
        if (!nombre) return res.status(400).send('Nombre de archivo inválido.');
        const docs = await documentosService.obtenerDocumentos();
        const doc = docs.find(d => d.nombreArchivo === nombre);
        if (!doc) return res.status(404).send('Documento no encontrado.');
        if (req.usuario?.rol !== 'ASESORA' && doc.matricula !== req.usuario?.matricula) {
            return res.status(403).send('No tienes permiso para acceder a este documento.');
        }
        const ruta = path.join(documentosService.UPLOADS_DIR, nombre);
        if (!fs.existsSync(ruta)) return res.status(404).send('Archivo no encontrado en disco.');
        return res.sendFile(ruta);
    } catch (err) {
        console.error('Error al descargar documento:', err.message);
        return res.status(500).send('Error al leer el archivo.');
    }
};
