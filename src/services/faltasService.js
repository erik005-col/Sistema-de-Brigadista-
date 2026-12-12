
'use strict';

const { FaltaRepo } = require('../models/dataStore');

const TIPOS_VALIDOS = [
    'JUSTIFICADA',
    'NO_JUSTIFICADA',
    'PERMISO',
    'RETARDO'
];

function validarFecha(fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        return false;
    }

    const [anio, mes, dia] = fecha.split('-').map(Number);
    const fechaComprobada = new Date(Date.UTC(anio, mes - 1, dia));

    return fechaComprobada.getUTCFullYear() === anio &&
        fechaComprobada.getUTCMonth() === mes - 1 &&
        fechaComprobada.getUTCDate() === dia;
}

async function registrarFalta({
    matricula,
    fecha,
    tipo,
    motivo,
    registradoPor
}) {
    if (!matricula || !fecha || !tipo) {
        return {
            exito: false,
            mensaje: 'Faltan campos obligatorios: matrícula, fecha y tipo.'
        };
    }

    const matriculaNormalizada = String(matricula).trim().toUpperCase();
    const tipoNormalizado = String(tipo).trim().toUpperCase();

    if (!matriculaNormalizada) {
        return {
            exito: false,
            mensaje: 'La matrícula es obligatoria.'
        };
    }

    if (!TIPOS_VALIDOS.includes(tipoNormalizado)) {
        return {
            exito: false,
            mensaje: `Tipo de falta inválido. Debe ser: ${TIPOS_VALIDOS.join(', ')}.`
        };
    }

    if (!validarFecha(fecha)) {
        return {
            exito: false,
            mensaje: 'El campo fecha debe tener una fecha válida con formato YYYY-MM-DD.'
        };
    }

    try {
        const falta = await FaltaRepo.registrar({
            matricula: matriculaNormalizada,
            fecha,
            tipo: tipoNormalizado,
            motivo: motivo ? String(motivo).trim().slice(0, 250) : null,
            registradoPor: registradoPor || 'asesora'
        });

        return {
            exito: true,
            falta
        };
    } catch (error) {
        if (error.code === 'DUPLICATE_FALTA' || error.code === 11000) {
            return {
                exito: false,
                mensaje: 'Ya existe una falta de este tipo para esta matrícula en la fecha indicada.'
            };
        }

        console.error('Error al registrar falta:', error);

        return {
            exito: false,
            mensaje: 'No se pudo guardar la falta.'
        };
    }
}

async function obtenerFaltas(matriculaFiltro) {
    return await FaltaRepo.obtener(matriculaFiltro || null);
}

async function obtenerFaltasPropias(matricula) {
    return await obtenerFaltas(matricula);
}

async function registrarFaltaBrigadista(matricula, { fecha, justificacion, evidenciaUrl, evidenciaNombre }) {
    const mat = String(matricula || '').trim().toUpperCase();
    const texto = typeof justificacion === 'string' ? justificacion.trim().slice(0, 300) : '';
    if (!mat) return { exito: false, status: 400, mensaje: 'Matrícula requerida.' };
    if (!fecha || !validarFecha(fecha)) {
        return { exito: false, status: 400, mensaje: 'Selecciona una fecha válida.' };
    }
    if (!texto || texto.length < 5) {
        return { exito: false, status: 400, mensaje: 'Escribe el motivo de tu falta (mínimo 5 caracteres).' };
    }
    try {
        const falta = await FaltaRepo.registrar({
            matricula: mat,
            fecha,
            tipo: 'NO_JUSTIFICADA',
            motivo: null,
            justificacion: texto,
            estadoJustificacion: 'EN_REVISION',
            fechaJustificacion: new Date().toISOString(),
            registradoPor: mat,
            evidenciaUrl: evidenciaUrl || null,
            evidenciaNombre: evidenciaNombre || null
        });
        return { exito: true, falta };
    } catch (error) {
        if (error.code === 'DUPLICATE_FALTA' || error.code === 11000) {
            return { exito: false, status: 409, mensaje: 'Ya registraste una falta para esta fecha.' };
        }
        return { exito: false, status: 500, mensaje: 'No se pudo guardar la falta.' };
    }
}

async function solicitarJustificacion(id, matricula, { justificacion }) {
    const texto = typeof justificacion === 'string' ? justificacion.trim().slice(0, 300) : '';
    if (!texto || texto.length < 5) {
        return { exito: false, status: 400, mensaje: 'Escribe el motivo de tu justificación (mínimo 5 caracteres).' };
    }
    const falta = await FaltaRepo.buscarPorId(id);
    if (!falta) {
        return { exito: false, status: 404, mensaje: 'Falta no encontrada.' };
    }
    if (String(falta.matricula).trim().toUpperCase() !== String(matricula || '').trim().toUpperCase()) {
        return { exito: false, status: 403, mensaje: 'Solo puedes justificar tus propias faltas.' };
    }
    if (falta.tipo === 'JUSTIFICADA' || falta.tipo === 'PERMISO') {
        return { exito: false, status: 400, mensaje: 'Esta falta ya está justificada o cuenta con permiso.' };
    }
    if (falta.estadoJustificacion === 'EN_REVISION') {
        return { exito: false, status: 409, mensaje: 'Ya enviaste una justificación y está en revisión.' };
    }
    const actualizada = await FaltaRepo.actualizar(id, {
        justificacion: texto,
        estadoJustificacion: 'EN_REVISION',
        fechaJustificacion: new Date().toISOString(),
        observacionRevision: null
    });
    return { exito: true, falta: actualizada };
}

async function revisarJustificacion(id, { aprobada, observacionRevision, revisadoPor }) {
    const falta = await FaltaRepo.buscarPorId(id);
    if (!falta) {
        return { exito: false, status: 404, mensaje: 'Falta no encontrada.' };
    }
    if (falta.estadoJustificacion !== 'EN_REVISION') {
        return { exito: false, status: 400, mensaje: 'Esta falta no tiene una justificación pendiente de revisión.' };
    }
    const motivo = typeof observacionRevision === 'string' ? observacionRevision.trim().slice(0, 300) : '';
    if (!aprobada && !motivo) {
        return { exito: false, status: 400, mensaje: 'Debes escribir el motivo por el cual se rechaza la justificación.' };
    }
    const actualizada = await FaltaRepo.actualizar(id, {
        tipo: aprobada ? 'JUSTIFICADA' : 'NO_JUSTIFICADA',
        estadoJustificacion: aprobada ? 'APROBADA' : 'RECHAZADA',
        observacionRevision: motivo || null,
        revisadoPor: revisadoPor || 'asesora',
        fechaRevision: new Date().toISOString()
    });
    return { exito: true, falta: actualizada };
}

module.exports = {
    registrarFalta,
    obtenerFaltas,
    obtenerFaltasPropias,
    registrarFaltaBrigadista,
    solicitarJustificacion,
    revisarJustificacion
};
