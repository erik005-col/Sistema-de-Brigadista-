const crypto = require('crypto');

const DURACION_SESION_MS = 30 * 24 * 60 * 60 * 1000;
const sesionesActivas = new Map();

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

function generarToken(usuario) {
    const token = crypto.randomBytes(32).toString('base64url');
    sesionesActivas.set(token, {
        usuario: usuarioPublico(usuario),
        expiracion: Date.now() + DURACION_SESION_MS
    });
    return token;
}

function obtenerUsuarioPorToken(token) {
    if (!token || typeof token !== 'string') return null;
    const sesion = sesionesActivas.get(token);
    if (!sesion) return null;
    if (Date.now() >= sesion.expiracion) {
        sesionesActivas.delete(token);
        return null;
    }
    return sesion.usuario;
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
    if (token) sesionesActivas.delete(token);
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
