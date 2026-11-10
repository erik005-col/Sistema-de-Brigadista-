const crypto = require('crypto');
const { CodigoQRRepo } = require('../models/dataStore');
const { COORDENADAS_EJIDO } = require('../utils/geoUtils');

const ESTACION_OFICIAL = {
    estacion: 'Punto de Control Principal - Ejido Ricardo Flores Magón',
    descripcion: 'Código QR institucional para el registro de asistencia.'
};

function generarCodigoSeguro() {
    return `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`;
}

async function obtenerCodigoOficial() {
    return CodigoQRRepo.obtenerVigente();
}

async function validarCodigoQr(codigoRecibido) {
    if (typeof codigoRecibido !== 'string' || !codigoRecibido.trim() || codigoRecibido.length > 200) {
        return { valido: false, mensaje: 'El código QR no fue proporcionado o tiene un formato inválido.' };
    }

    const qrRegistrado = await CodigoQRRepo.buscarPorCodigo(codigoRecibido.trim());
    if (!qrRegistrado || qrRegistrado.vigente !== true) {
        return { valido: false, mensaje: 'El código QR no está autorizado o fue desactivado.' };
    }

    if (qrRegistrado.fechaExpiracion) {
        const expiracion = new Date(qrRegistrado.fechaExpiracion).getTime();
        if (!Number.isFinite(expiracion) || expiracion <= Date.now()) {
            return { valido: false, mensaje: 'El código QR ha expirado o tiene una fecha de vigencia inválida.' };
        }
    }

    const latitud = Number(qrRegistrado.latitudReferencia);
    const longitud = Number(qrRegistrado.longitudReferencia);
    const radioMetros = Number(qrRegistrado.radioPermitidoMetros);
    if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || !Number.isFinite(radioMetros) || radioMetros <= 0) {
        return { valido: false, mensaje: 'La configuración geográfica del código QR no es válida.' };
    }

    return {
        valido: true,
        codigo: qrRegistrado.codigo,
        estacion: qrRegistrado.estacion,
        latitud,
        longitud,
        radioMetros
    };
}

async function renovarCodigoEstacion(nuevaDescripcion = '') {
    return CodigoQRRepo.crearOActualizar({
        codigo: generarCodigoSeguro(),
        estacion: ESTACION_OFICIAL.estacion,
        descripcion: nuevaDescripcion || ESTACION_OFICIAL.descripcion,
        latitudReferencia: COORDENADAS_EJIDO.latitud,
        longitudReferencia: COORDENADAS_EJIDO.longitud,
        radioPermitidoMetros: COORDENADAS_EJIDO.radioPermitidoMetros,
        fechaExpiracion: null
    });
}

async function desactivarCodigoEstacion() {
    return CodigoQRRepo.desactivarTodos();
}

module.exports = {
    ESTACION_OFICIAL,
    generarCodigoSeguro,
    obtenerCodigoOficial,
    validarCodigoQr,
    renovarCodigoEstacion,
    desactivarCodigoEstacion
};
