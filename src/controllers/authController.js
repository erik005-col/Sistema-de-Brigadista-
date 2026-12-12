const fs = require('fs');
const path = require('path');
const { generarToken, extraerTokenDeRequest, eliminarSesion } = require('../middlewares/authMiddleware');
const { verifyPassword, hashPassword, MIN_PASSWORD_LENGTH } = require('../utils/passwordUtils');
const { UsuarioRepo, BrigadistaRepo } = require('../models/dataStore');

const USUARIOS_FILE = process.env.SIGEB_USERS_FILE || path.join(__dirname, '../../data/usuarios.json');

function leerUsuarios() {
    const contenido = process.env.SIGEB_USERS_JSON
        ? process.env.SIGEB_USERS_JSON
        : fs.readFileSync(USUARIOS_FILE, 'utf8');
    const usuarios = JSON.parse(contenido || '[]');
    if (!Array.isArray(usuarios)) throw new Error('El archivo de usuarios tiene un formato inválido.');
    return usuarios;
}

const intentosFallidos = new Map();
const MAX_INTENTOS_LOGIN = 15;
const VENTANA_BLOQUEO_MS = 10 * 60 * 1000;

function obtenerClaveRateLimit(req) {
    return String(req.ip || req.headers['x-forwarded-for'] || 'local').split(',')[0].trim();
}

function estaBloqueadoLogin(clave) {
    const registro = intentosFallidos.get(clave);
    if (!registro) return false;
    if (Date.now() > registro.expira) {
        intentosFallidos.delete(clave);
        return false;
    }
    return registro.conteo >= MAX_INTENTOS_LOGIN;
}

function registrarFalloLogin(clave) {
    const ahora = Date.now();
    const registro = intentosFallidos.get(clave);
    if (!registro || ahora > registro.expira) {
        intentosFallidos.set(clave, { conteo: 1, expira: ahora + VENTANA_BLOQUEO_MS });
    } else {
        registro.conteo += 1;
    }
}

exports.login = async (req, res) => {
    try {
        const claveIp = obtenerClaveRateLimit(req);
        if (estaBloqueadoLogin(claveIp)) {
            return res.status(429).json({
                exito: false,
                mensaje: 'Demasiados intentos fallidos. Espera unos minutos antes de volver a intentar.'
            });
        }

        const identificador = typeof req.body.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (!identificador || !password) {
            return res.status(400).json({ exito: false, mensaje: 'Ingrese su usuario y contraseña.' });
        }

        const usuario = await UsuarioRepo.buscarPorIdentificador(identificador);

        if (!usuario || !(await verifyPassword(password, usuario.password))) {
            registrarFalloLogin(claveIp);
            return res.status(401).json({ exito: false, mensaje: 'Credenciales inválidas. Verifique sus datos e intente nuevamente.' });
        }

        intentosFallidos.delete(claveIp);

        if (!usuario.activo) {
            return res.status(403).json({ exito: false, mensaje: 'La cuenta se encuentra inactiva. Contacte a la coordinación.' });
        }

        if (!['ASESORA', 'BRIGADISTA'].includes(usuario.rol)) {
            return res.status(403).json({ exito: false, mensaje: 'La cuenta no tiene un rol autorizado.' });
        }

        const token = generarToken(usuario);
        res.cookie('sigeb_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });

        return res.status(200).json({
            exito: true,
            mensaje: 'Inicio de sesión exitoso.',
            redireccion: usuario.rol === 'ASESORA' ? '/historial' : '/asistencia',
            usuario: {
                id: usuario.id,
                nombreCompleto: usuario.nombreCompleto,
                rol: usuario.rol,
                matricula: usuario.matricula || null,
                cargo: usuario.cargo || null,
                carrera: usuario.carrera || null
            }
        });
    } catch (error) {
        console.error('Error durante la autenticación:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible completar el inicio de sesión.' });
    }
};

exports.obtenerPerfil = (req, res) => {
    return res.status(200).json({ autenticado: true, usuario: req.usuario });
};

exports.actualizarPerfil = async (req, res) => {
    try {
        const nombreCompleto = typeof req.body.nombreCompleto === 'string'
            ? req.body.nombreCompleto.trim().replace(/\s+/g, ' ')
            : '';
        if (nombreCompleto.length < 3 || nombreCompleto.length > 150) {
            return res.status(400).json({ exito: false, mensaje: 'El nombre debe tener entre 3 y 150 caracteres.' });
        }

        const cambios = { nombreCompleto };
        if (req.usuario.rol === 'ASESORA' && req.body.cargo !== undefined) {
            cambios.cargo = String(req.body.cargo || '').trim().slice(0, 120);
        }
        if (req.usuario.rol === 'BRIGADISTA' && req.body.carrera !== undefined) {
            cambios.carrera = String(req.body.carrera || '').trim().slice(0, 160);
        }

        const nuevaPassword = typeof req.body.password === 'string' ? req.body.password : '';
        if (nuevaPassword.length > 0) {
            if (nuevaPassword.length < MIN_PASSWORD_LENGTH || nuevaPassword.length > 200) {
                return res.status(400).json({ exito: false, mensaje: `La contraseña debe tener entre ${MIN_PASSWORD_LENGTH} y 200 caracteres.` });
            }
            cambios.password = await hashPassword(nuevaPassword);
        }

        const actualizado = await UsuarioRepo.actualizarPorId(req.usuario.id, cambios);
        if (!actualizado) {
            return res.status(404).json({ exito: false, mensaje: 'Cuenta no encontrada.' });
        }
        if (req.usuario.rol === 'BRIGADISTA' && req.usuario.matricula) {
            await BrigadistaRepo.actualizarPorMatricula(req.usuario.matricula, {
                nombreCompleto,
                ...(cambios.carrera !== undefined ? { carrera: cambios.carrera } : {})
            });
        }

        const nuevoToken = generarToken(actualizado);
        res.cookie('sigeb_token', nuevoToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });

        return res.status(200).json({ exito: true, mensaje: 'Perfil actualizado.', usuario: actualizado });
    } catch (error) {
        console.error('Error al actualizar perfil:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible actualizar el perfil.' });
    }
};

exports.logout = (req, res) => {
    eliminarSesion(extraerTokenDeRequest(req));
    res.clearCookie('sigeb_token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/'
    });
    return res.status(200).json({ exito: true, mensaje: 'Sesión finalizada correctamente.' });
};
