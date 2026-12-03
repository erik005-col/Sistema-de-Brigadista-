const crypto = require('crypto');
const { CodigoQRRepo } = require('../models/dataStore');
const {
    COORDENADAS_EJIDO,
    RADIO_MINIMO_METROS,
    RADIO_MAXIMO_METROS,
    coordenadaValida
} = require('../utils/geoUtils');

const ESTACION_OFICIAL = {
    estacion: 'Punto de Control Principal - Ejido Ricardo Flores Magón',
    descripcion: 'Código QR institucional para el registro de asistencia.'
};

const QR_TOKEN_SECRET = process.env.SIGEB_QR_SECRET || process.env.SIGEB_SESSION_SECRET ||
    (process.env.NODE_ENV === 'production' ? null : crypto.randomBytes(32).toString('hex'));
const QR_TOKEN_TTL_SECONDS = 30;

function base64url(value) {
    return Buffer.from(value).toString('base64url');
}

function firmarTokenQr(qr) {
    if (!QR_TOKEN_SECRET) throw new Error('SIGEB_QR_SECRET debe configurarse en producción.');
    const ahora = Math.floor(Date.now() / 1000);
    const encabezado = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64url(JSON.stringify({
        sub: qr.codigo,
        lat: Number(qr.latitudReferencia),
        lon: Number(qr.longitudReferencia),
        radio: Number(qr.radioPermitidoMetros),
        iat: ahora,
        exp: ahora + QR_TOKEN_TTL_SECONDS
    }));
    const contenido = `${encabezado}.${payload}`;
    const firma = crypto.createHmac('sha256', QR_TOKEN_SECRET).update(contenido).digest('base64url');
    return `${contenido}.${firma}`;
}

function verificarTokenQr(token) {
    if (!QR_TOKEN_SECRET) return null;
    if (typeof token !== 'string' || token.length > 2000) return null;
    const partes = token.split('.');
    if (partes.length !== 3) return null;
    const contenido = `${partes[0]}.${partes[1]}`;
    const firmaEsperada = crypto.createHmac('sha256', QR_TOKEN_SECRET).update(contenido).digest();
    let firmaRecibida;
    try { firmaRecibida = Buffer.from(partes[2], 'base64url'); } catch { return null; }
    if (firmaEsperada.length !== firmaRecibida.length || !crypto.timingSafeEqual(firmaEsperada, firmaRecibida)) return null;
    try {
        const encabezado = JSON.parse(Buffer.from(partes[0], 'base64url').toString('utf8'));
        const payload = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
        if (encabezado.alg !== 'HS256' || !payload.sub || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
        return payload;
    } catch { return null; }
}

async function generarTokenDinamico() {
    if (!QR_TOKEN_SECRET) throw new Error('SIGEB_QR_SECRET debe configurarse en producción.');
    const qr = await CodigoQRRepo.obtenerVigente();
    if (!qr) return null;
    return { token: firmarTokenQr(qr), expiraEn: QR_TOKEN_TTL_SECONDS, estacion: qr.estacion };
}

function generarCodigoSeguro() {
    return `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`;
}

async function obtenerCodigoOficial() {
    return CodigoQRRepo.obtenerVigente();
}

async function validarCodigoQr(codigoRecibido) {
    if (typeof codigoRecibido !== 'string' || !codigoRecibido.trim() || codigoRecibido.length > 2000) {
        return { valido: false, mensaje: 'El código QR no fue proporcionado o tiene un formato inválido.' };
    }

    const limpio = codigoRecibido.trim();
    const esTokenJwt = limpio.split('.').length === 3;
    const tokenQr = esTokenJwt ? verificarTokenQr(limpio) : null;
    if (esTokenJwt && !tokenQr) {
        return { valido: false, mensaje: 'El código QR temporal ya expiró o no es válido. Escanea nuevamente la pantalla.' };
    }

    const qrRegistrado = await CodigoQRRepo.buscarPorCodigo(tokenQr ? tokenQr.sub : limpio);
    if (!qrRegistrado || qrRegistrado.vigente !== true) {
        return { valido: false, mensaje: 'El código QR no está autorizado o fue desactivado.' };
    }

    if (!tokenQr && qrRegistrado.soloDinamico === true) {
        return { valido: false, mensaje: 'Esta estación requiere escanear el código QR rotativo en pantalla.' };
    }

    if (qrRegistrado.fechaExpiracion) {
        const expiracion = new Date(qrRegistrado.fechaExpiracion).getTime();
        if (!Number.isFinite(expiracion) || expiracion <= Date.now()) {
            return { valido: false, mensaje: 'El código QR ha expirado o tiene una fecha de vigencia inválida.' };
        }
    }

    const latitud = Number(tokenQr ? tokenQr.lat : qrRegistrado.latitudReferencia);
    const longitud = Number(tokenQr ? tokenQr.lon : qrRegistrado.longitudReferencia);
    const radioMetros = Number(tokenQr ? tokenQr.radio : qrRegistrado.radioPermitidoMetros);
    if (!Number.isFinite(latitud) || !Number.isFinite(longitud) || !Number.isFinite(radioMetros) || radioMetros <= 0) {
        return { valido: false, mensaje: 'La configuración geográfica del código QR no es válida.' };
    }

    return {
        valido: true,
        dinamico: Boolean(tokenQr),
        codigo: qrRegistrado.codigo,
        estacion: qrRegistrado.estacion,
        latitud,
        longitud,
        radioMetros
    };
}

async function renovarCodigoEstacion(nuevaDescripcion = '') {
    // Al renovar el identificador se conserva la ubicación configurada de la estación.
    const anterior = await CodigoQRRepo.obtenerVigente();
    return CodigoQRRepo.crearOActualizar({
        codigo: generarCodigoSeguro(),
        estacion: ESTACION_OFICIAL.estacion,
        descripcion: nuevaDescripcion || ESTACION_OFICIAL.descripcion,
        latitudReferencia: anterior ? anterior.latitudReferencia : COORDENADAS_EJIDO.latitud,
        longitudReferencia: anterior ? anterior.longitudReferencia : COORDENADAS_EJIDO.longitud,
        radioPermitidoMetros: anterior ? anterior.radioPermitidoMetros : COORDENADAS_EJIDO.radioPermitidoMetros,
        fechaExpiracion: null
    });
}

async function configurarUbicacionEstacion({ latitud, longitud, radioMetros }) {
    if (!coordenadaValida(latitud, -90, 90) || !coordenadaValida(longitud, -180, 180)) {
        return { exito: false, mensaje: 'Las coordenadas de la estación no son válidas.' };
    }
    const radio = Number(radioMetros);
    if (!Number.isFinite(radio) || radio < RADIO_MINIMO_METROS || radio > RADIO_MAXIMO_METROS) {
        return { exito: false, mensaje: `El radio debe estar entre ${RADIO_MINIMO_METROS} y ${RADIO_MAXIMO_METROS} metros.` };
    }
    const actualizado = await CodigoQRRepo.actualizarUbicacionVigente({
        latitud: Number(latitud),
        longitud: Number(longitud),
        radioMetros: Math.round(radio)
    });
    if (!actualizado) {
        return { exito: false, mensaje: 'No existe un código QR activo. Genere uno antes de configurar la ubicación.' };
    }
    return { exito: true, datos: actualizado };
}

async function desactivarCodigoEstacion() {
    return CodigoQRRepo.desactivarTodos();
}

module.exports = {
    ESTACION_OFICIAL,
    generarTokenDinamico,
    generarCodigoSeguro,
    obtenerCodigoOficial,
    validarCodigoQr,
    renovarCodigoEstacion,
    configurarUbicacionEstacion,
    desactivarCodigoEstacion
};
