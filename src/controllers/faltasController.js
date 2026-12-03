/* SIGEB - Controlador de Faltas */
'use strict';

const faltasService = require('../services/faltasService');

exports.registrarFalta = async (req, res) => {
    try {
        const { matricula, fecha, tipo, motivo } = req.body;
        const registradoPor = req.usuario?.correo || req.usuario?.identificador || 'asesora';
        const resultado = await faltasService.registrarFalta({ matricula, fecha, tipo, motivo, registradoPor });
        if (!resultado.exito) {
            return res.status(400).json({ exito: false, mensaje: resultado.mensaje });
        }
        return res.status(201).json({ exito: true, falta: resultado.falta });
    } catch (err) {
        console.error('Error al registrar falta:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al registrar la falta.' });
    }
};

exports.obtenerFaltas = async (req, res) => {
    try {
        const { matricula } = req.query;
        const lista = await faltasService.obtenerFaltas(matricula || null);
        return res.status(200).json(lista);
    } catch (err) {
        console.error('Error al obtener faltas:', err.message);
        return res.status(500).json({ error: 'No fue posible obtener las faltas.' });
    }
};

exports.obtenerFaltasPropias = async (req, res) => {
    try {
        const lista = await faltasService.obtenerFaltasPropias(req.usuario.matricula);
        return res.status(200).json(lista);
    } catch (err) {
        console.error('Error al obtener faltas propias:', err.message);
        return res.status(500).json({ error: 'No fue posible obtener tus faltas.' });
    }
};

exports.registrarFaltaPropia = async (req, res) => {
    try {
        const { fecha, justificacion } = req.body;
        const evidenciaUrl = req.file ? `/api/faltas/evidencia/${encodeURIComponent(req.file.filename)}` : null;
        const evidenciaNombre = req.file ? req.file.originalname : null;
        const resultado = await faltasService.registrarFaltaBrigadista(req.usuario.matricula, {
            fecha,
            justificacion,
            evidenciaUrl,
            evidenciaNombre
        });
        if (!resultado.exito) {
            return res.status(resultado.status || 400).json({ exito: false, mensaje: resultado.mensaje });
        }
        return res.status(201).json({ exito: true, falta: resultado.falta });
    } catch (err) {
        console.error('Error al registrar falta del brigadista:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al registrar la falta.' });
    }
};

exports.verEvidencia = async (req, res) => {
    const path = require('path');
    const fs = require('fs');
    const { UPLOADS_DIR } = require('../services/documentosService');
    const nombre = path.basename(req.params.nombre || '');
    if (!nombre) return res.status(400).send('Archivo inválido.');
    const ruta = path.join(UPLOADS_DIR, nombre);
    if (!fs.existsSync(ruta)) return res.status(404).send('Archivo no encontrado.');
    return res.sendFile(ruta);
};

exports.justificarFalta = async (req, res) => {
    try {
        const { id } = req.params;
        const { justificacion } = req.body;
        const resultado = await faltasService.solicitarJustificacion(id, req.usuario.matricula, { justificacion });
        if (!resultado.exito) {
            return res.status(resultado.status || 400).json({ exito: false, mensaje: resultado.mensaje });
        }
        return res.status(200).json({ exito: true, falta: resultado.falta });
    } catch (err) {
        console.error('Error al justificar falta:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al enviar la justificación.' });
    }
};

exports.revisarJustificacion = async (req, res) => {
    try {
        const { id } = req.params;
        const { aprobada, observacionRevision } = req.body;
        const revisadoPor = req.usuario?.correo || req.usuario?.identificador || 'asesora';
        const resultado = await faltasService.revisarJustificacion(id, {
            aprobada: Boolean(aprobada),
            observacionRevision,
            revisadoPor
        });
        if (!resultado.exito) {
            return res.status(resultado.status || 400).json({ exito: false, mensaje: resultado.mensaje });
        }
        return res.status(200).json({ exito: true, falta: resultado.falta });
    } catch (err) {
        console.error('Error al revisar justificación:', err.message);
        return res.status(500).json({ exito: false, mensaje: 'Error interno al revisar la justificación.' });
    }
};
