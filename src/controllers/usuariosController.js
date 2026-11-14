const crypto = require('crypto');
const { BrigadistaRepo, UsuarioRepo } = require('../models/dataStore');
const { hashPassword } = require('../utils/passwordUtils');

exports.listar = async (req, res) => {
    try {
        const usuarios = await UsuarioRepo.obtenerTodos();
        return res.json(usuarios.map(usuario => ({
            id: usuario.id || String(usuario._id || ''),
            nombreCompleto: usuario.nombreCompleto,
            identificador: usuario.identificador || usuario.matricula,
            matricula: usuario.matricula || null,
            rol: usuario.rol,
            activo: Boolean(usuario.activo),
            carrera: usuario.carrera || null
        })));
    } catch (error) {
        console.error('Error al listar cuentas:', error.message);
        return res.status(500).json({ mensaje: 'No fue posible consultar las cuentas.' });
    }
};

exports.crearBrigadista = async (req, res) => {
    try {
        const nombreCompleto = typeof req.body.nombreCompleto === 'string' ? req.body.nombreCompleto.trim().replace(/\s+/g, ' ') : '';
        const matricula = typeof req.body.matricula === 'string' ? req.body.matricula.trim().toUpperCase() : '';
        const carrera = typeof req.body.carrera === 'string' ? req.body.carrera.trim().slice(0, 160) : '';
        const password = typeof req.body.password === 'string' ? req.body.password : '';

        if (nombreCompleto.length < 3 || nombreCompleto.length > 150) {
            return res.status(400).json({ mensaje: 'Escribe el nombre completo (de 3 a 150 caracteres).' });
        }
        if (!/^[A-Z0-9-]{3,30}$/.test(matricula)) {
            return res.status(400).json({ mensaje: 'La matrícula debe tener entre 3 y 30 letras, números o guiones.' });
        }
        if (password.length < 10 || password.length > 200) {
            return res.status(400).json({ mensaje: 'La contraseña debe tener al menos 10 caracteres.' });
        }
        if (await UsuarioRepo.buscarPorIdentificador(matricula)) {
            return res.status(409).json({ mensaje: 'Ya existe una cuenta con esa matrícula.' });
        }

        const hash = await hashPassword(password);
        const usuario = {
            id: crypto.randomUUID(),
            identificador: matricula.toLowerCase(),
            matricula,
            nombreCompleto,
            carrera: carrera || null,
            rol: 'BRIGADISTA',
            activo: true,
            password: hash,
            creadoPor: String(req.usuario.id || '') || null
        };

        await BrigadistaRepo.crearOActualizar({ matricula, nombreCompleto, carrera });
        await UsuarioRepo.crear(usuario);

        return res.status(201).json({
            exito: true,
            mensaje: 'Cuenta de brigadista creada. Puede iniciar sesión con su matrícula y contraseña.',
            usuario: {
                nombreCompleto,
                matricula,
                identificador: usuario.identificador,
                rol: usuario.rol,
                activo: usuario.activo
            }
        });
    } catch (error) {
        if (error && error.code === 11000) {
            return res.status(409).json({ mensaje: 'La matrícula o identificador ya está registrado.' });
        }
        if (error && /al menos 10 caracteres/.test(error.message)) {
            return res.status(400).json({ mensaje: error.message });
        }
        console.error('Error al crear cuenta de brigadista:', error.message);
        return res.status(500).json({ mensaje: error.message || 'No fue posible crear la cuenta.' });
    }
};
