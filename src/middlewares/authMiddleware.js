const crypto = require('crypto');

const DURACION_SESION_MS = 30 * 24 * 60 * 60 * 1000;
const sesionesActivas = new Map();
const sesionesRevocadas = new Map();
const SESSION_SECRET = process.env.SIGEB_SESSION_SECRET || process.env.SIGEB_QR_SECRET || crypto.randomBytes(32).toString('hex');

function usuarioPublico(usuario) {
    return {
        id: usuario.id,
        identificador: usuario.identificador,
        nombreCompleto: usuario.nombreCompleto,
        correo: usuario.correo || null,
        rol: usuario.rol,
        matricula: usuario.matricula || null,
        cargo: usuario.cargo || null,
        carrera: usuario.carrera || null,
        activo: Boolean(usuario.activo)
    };
}

function firmarPayloadSesion(payloadObj) {
    const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const firma = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    return `${payload}.${firma}`;
}

function verificarPayloadSesion(token) {
    if (typeof token !== 'string') return null;
    const partes = token.split('.');
    if (partes.length !== 2) return null;
    const [payload, firma] = partes;
    const firmaEsperada = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest();
    let firmaRecibida;
    try { firmaRecibida = Buffer.from(firma, 'base64url'); } catch { return null; }
    if (firmaEsperada.length !== firmaRecibida.length || !crypto.timingSafeEqual(firmaEsperada, firmaRecibida)) return null;
    try {
        const datos = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (!datos || !datos.jti || !datos.usuario || !Number.isFinite(datos.exp)) return null;
        if (Date.now() >= datos.exp) return null;
        if (sesionesRevocadas.has(datos.jti)) return null;
        return datos;
    } catch {
        return null;
    }
}

function generarToken(usuario) {
    const expiracion = Date.now() + DURACION_SESION_MS;
    const jti = crypto.randomBytes(16).toString('base64url');
    const publico = usuarioPublico(usuario);
    const token = firmarPayloadSesion({ jti, usuario: publico, exp: expiracion });
    sesionesActivas.set(token, { jti, usuario: publico, expiracion });
    return token;
}

function obtenerUsuarioPorToken(token) {
    if (!token || typeof token !== 'string') return null;
    const sesion = sesionesActivas.get(token);
    if (sesion) {
        if (Date.now() >= sesion.expiracion) {
            sesionesActivas.delete(token);
            return null;
        }
        return sesion.usuario;
    }
    const verificado = verificarPayloadSesion(token);
    if (!verificado) return null;
    sesionesActivas.set(token, { jti: verificado.jti, usuario: verificado.usuario, expiracion: verificado.exp });
    return verificado.usuario;
}

function extraerTokenDeRequest(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();

    const cookieHeader = req.headers.cookie || '';
    const cookie = cookieHeader.split(';').map(value => value.trim()).find(value => value.startsWith('sigeb_token='));
    if (!cookie) return null;

    try {
        return decodeURIComponent(cookie.slice('sigeb_token='.length));
    } catch {
        return null;
    }
}

function requerirAutenticacion(rolesPermitidos = []) {
    return (req, res, next) => {
        const usuario = obtenerUsuarioPorToken(extraerTokenDeRequest(req));
        if (!usuario) {
            if (req.originalUrl.startsWith('/api/')) {
                return res.status(401).json({ exito: false, mensaje: 'La sesión no es válida o ha expirado. Inicie sesión nuevamente.' });
            }
            return res.redirect('/login');
        }

        if (rolesPermitidos.length && !rolesPermitidos.includes(usuario.rol)) {
            if (req.originalUrl.startsWith('/api/')) {
                return res.status(403).json({ exito: false, mensaje: 'Su rol no tiene permisos para realizar esta operación.' });
            }
            return res.redirect(usuario.rol === 'ASESORA' ? '/historial' : '/asistencia');
        }

        req.usuario = usuario;
        next();
    };
}

function eliminarSesion(token) {
    if (!token) return;
    const sesion = sesionesActivas.get(token);
    if (sesion && sesion.jti) {
        sesionesRevocadas.set(sesion.jti, sesion.expiracion);
    } else {
        const verificado = verificarPayloadSesion(token);
        if (verificado && verificado.jti) {
            sesionesRevocadas.set(verificado.jti, verificado.exp);
        }
    }
    sesionesActivas.delete(token);
}

module.exports = {
    generarToken,
    obtenerUsuarioPorToken,
    extraerTokenDeRequest,
    requerirAutenticacion,
    eliminarSesion,
    sesionesActivas,
    DURACION_SESION_MS
};
