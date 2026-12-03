/* SIGEB - Servicio de Documentos y Evidencias */
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const DATA_DIR = process.env.SIGEB_DATA_DIR || path.join(__dirname, '../../data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const DOCUMENTOS_FILE = path.join(DATA_DIR, 'documentos.json');

function asegurarDirectorios() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function leerDocumentos() {
    try {
        if (!fs.existsSync(DOCUMENTOS_FILE)) return [];
        return JSON.parse(fs.readFileSync(DOCUMENTOS_FILE, 'utf-8') || '[]');
    } catch { return []; }
}

function escribirDocumentos(lista) {
    try {
        asegurarDirectorios();
        fs.writeFileSync(DOCUMENTOS_FILE, JSON.stringify(lista, null, 2), 'utf-8');
        return true;
    } catch { return false; }
}

const TIPOS_DOC_VALIDOS = ['JUSTIFICANTE', 'REPORTE_MENSUAL', 'EVIDENCIA', 'CONSTANCIA', 'OTRO'];
const ESTADOS_VALIDOS = ['PENDIENTE', 'APROBADO', 'RECHAZADO'];

async function registrarDocumento({ matricula, nombreOriginal, nombreArchivo, tipo, descripcion, tamanoBytes, subidoPor }) {
    const mat = String(matricula || '').trim().toUpperCase();
    const tipoLimpio = String(tipo || 'EVIDENCIA').trim().toUpperCase();
    if (!mat || !nombreArchivo) {
        return { exito: false, mensaje: 'Faltan datos obligatorios del documento.' };
    }
    if (!TIPOS_DOC_VALIDOS.includes(tipoLimpio)) {
        return { exito: false, mensaje: `Tipo de documento inválido. Válidos: ${TIPOS_DOC_VALIDOS.join(', ')}` };
    }

    const lista = leerDocumentos();
    const nuevo = {
        id: 'doc_' + crypto.randomBytes(8).toString('hex'),
        matricula: mat,
        nombreOriginal: String(nombreOriginal || nombreArchivo).slice(0, 180),
        nombreArchivo,
        url: `/api/documentos/archivo/${encodeURIComponent(nombreArchivo)}`,
        tipo: tipoLimpio,
        descripcion: descripcion ? String(descripcion).trim().slice(0, 300) : null,
        tamanoBytes: Number(tamanoBytes) || 0,
        estado: 'PENDIENTE',
        observacionRevision: null,
        revisadoPor: null,
        fechaRevision: null,
        subidoPor: subidoPor || mat,
        fechaSubida: new Date().toISOString()
    };
    lista.unshift(nuevo);
    if (!escribirDocumentos(lista)) {
        return { exito: false, mensaje: 'No se pudo guardar el registro del documento.' };
    }
    return { exito: true, documento: nuevo };
}

async function obtenerDocumentos(matriculaFiltro = null) {
    const lista = leerDocumentos();
    if (matriculaFiltro) {
        const mat = String(matriculaFiltro).trim().toUpperCase();
        return lista.filter(d => d.matricula === mat);
    }
    return lista;
}

async function buscarPorId(id) {
    return leerDocumentos().find(d => d.id === id) || null;
}

async function actualizarEstadoDocumento(id, { estado, observacionRevision, revisadoPor }) {
    const est = String(estado || '').trim().toUpperCase();
    if (!ESTADOS_VALIDOS.includes(est)) {
        return { exito: false, mensaje: `Estado inválido. Debe ser: ${ESTADOS_VALIDOS.join(', ')}` };
    }
    const lista = leerDocumentos();
    const doc = lista.find(d => d.id === id);
    if (!doc) return { exito: false, mensaje: 'Documento no encontrado.' };

    doc.estado = est;
    doc.observacionRevision = observacionRevision ? String(observacionRevision).trim().slice(0, 300) : null;
    doc.revisadoPor = revisadoPor || 'asesora';
    doc.fechaRevision = new Date().toISOString();

    if (!escribirDocumentos(lista)) {
        return { exito: false, mensaje: 'No se pudo actualizar el estado del documento.' };
    }
    return { exito: true, documento: doc };
}

module.exports = {
    UPLOADS_DIR,
    asegurarDirectorios,
    registrarDocumento,
    obtenerDocumentos,
    buscarPorId,
    actualizarEstadoDocumento
};
