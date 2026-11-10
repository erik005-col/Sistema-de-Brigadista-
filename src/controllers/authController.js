const fs = require('fs');
const path = require('path');
const { generarToken, extraerTokenDeRequest, eliminarSesion } = require('../middlewares/authMiddleware');
const { verifyPassword } = require('../utils/passwordUtils');

const USUARIOS_FILE = process.env.SIGEB_USERS_FILE || path.join(__dirname, '../../data/usuarios.json');

function leerUsuarios() {
    const contenido = process.env.SIGEB_USERS_JSON
        ? process.env.SIGEB_USERS_JSON
        : fs.readFileSync(USUARIOS_FILE, 'utf8');
    const usuarios = JSON.parse(contenido || '[]');
    if (!Array.isArray(usuarios)) throw new Error('El archivo de usuarios tiene un formato inválido.');
    return usuarios;
}

exports.login = async (req, res) => {
    try {
        const identificador = typeof req.body.usuario === 'string' ? req.body.usuario.trim().toLowerCase() : '';
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (!identificador || !password) {
            return res.status(400).json({ exito: false, mensaje: 'Ingrese su usuario y contraseña.' });
        }

        const lista = leerUsuarios();
        const usuario = lista.find(item =>
            (String(item.identificador || '').toLowerCase() === identificador ||
             String(item.matricula || '').toLowerCase() === identificador ||
             String(item.correo || '').toLowerCase() === identificador)
        );

        if (!usuario || !(await verifyPassword(password, usuario.password))) {
            return res.status(401).json({ exito: false, mensaje: 'Credenciales inválidas. Verifique sus datos e intente nuevamente.' });
        }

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
            maxAge: 24 * 60 * 60 * 1000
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
