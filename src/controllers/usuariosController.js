const crypto = require('crypto');
const { BrigadistaRepo, UsuarioRepo } = require('../models/dataStore');
const { hashPassword, MIN_PASSWORD_LENGTH, MIN_TEMPORARY_PASSWORD_LENGTH } = require('../utils/passwordUtils');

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
        if (password.length < MIN_TEMPORARY_PASSWORD_LENGTH || password.length > 200) {
            return res.status(400).json({ mensaje: `La contraseña inicial debe tener entre ${MIN_TEMPORARY_PASSWORD_LENGTH} y 200 caracteres. El brigadista deberá cambiarla después.` });
        }
        if (await UsuarioRepo.buscarPorIdentificador(matricula)) {
            return res.status(409).json({ mensaje: 'Ya existe una cuenta con esa matrícula.' });
        }

        const hash = await hashPassword(password, { minLength: MIN_TEMPORARY_PASSWORD_LENGTH });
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
        if (error && /contraseña debe contener entre/.test(error.message)) {
            return res.status(400).json({ mensaje: error.message });
        }
        console.error('Error al crear cuenta de brigadista:', error.message);
        return res.status(500).json({ mensaje: error.message || 'No fue posible crear la cuenta.' });
    }
};

exports.editarBrigadista = async (req, res) => {
    try {
        const matricula = String(req.params.matricula || '').trim().toUpperCase();
        if (!matricula) return res.status(400).json({ mensaje: 'Matrícula requerida.' });

        const existente = await UsuarioRepo.buscarPorIdentificador(matricula);
        if (!existente || existente.rol !== 'BRIGADISTA') {
            return res.status(404).json({ mensaje: 'Brigadista no encontrado.' });
        }

        const nuevaMatricula = typeof req.body.matricula === 'string' && req.body.matricula.trim()
            ? req.body.matricula.trim().toUpperCase()
            : matricula;
        if (!/^[A-Z0-9-]{3,30}$/.test(nuevaMatricula)) {
            return res.status(400).json({ mensaje: 'La matrícula debe tener entre 3 y 30 letras, números o guiones.' });
        }
        if (nuevaMatricula !== matricula && await UsuarioRepo.buscarPorIdentificador(nuevaMatricula)) {
            return res.status(409).json({ mensaje: 'Ya existe otro usuario con esa matrícula.' });
        }

        const nombreCompleto = typeof req.body.nombreCompleto === 'string'
            ? req.body.nombreCompleto.trim().replace(/\s+/g, ' ')
            : existente.nombreCompleto;
        if (nombreCompleto.length < 3 || nombreCompleto.length > 150) {
            return res.status(400).json({ mensaje: 'El nombre completo debe tener entre 3 y 150 caracteres.' });
        }

        const carrera = req.body.carrera !== undefined
            ? String(req.body.carrera || '').trim().slice(0, 160)
            : (existente.carrera || '');

        const estatusSolicitado = typeof req.body.estatus === 'string'
            ? req.body.estatus.trim().toUpperCase()
            : null;
        if (estatusSolicitado && !['ACTIVO', 'INACTIVO', 'CONCLUIDO'].includes(estatusSolicitado)) {
            return res.status(400).json({ mensaje: 'Estatus inválido. Valores permitidos: ACTIVO, INACTIVO, CONCLUIDO.' });
        }

        const cambiosUsuario = { nombreCompleto, carrera: carrera || null };
        if (nuevaMatricula !== matricula) {
            cambiosUsuario.matricula = nuevaMatricula;
        }
        if (estatusSolicitado) {
            cambiosUsuario.activo = estatusSolicitado !== 'INACTIVO';
        }

        const nuevaPassword = typeof req.body.password === 'string' ? req.body.password : '';
        if (nuevaPassword.length > 0) {
            if (nuevaPassword.length < MIN_TEMPORARY_PASSWORD_LENGTH || nuevaPassword.length > 200) {
                return res.status(400).json({ mensaje: `La contraseña temporal debe tener entre ${MIN_TEMPORARY_PASSWORD_LENGTH} y 200 caracteres.` });
            }
            cambiosUsuario.password = await hashPassword(nuevaPassword, { minLength: MIN_TEMPORARY_PASSWORD_LENGTH });
        }

        const usuarioActualizado = await UsuarioRepo.actualizarPorMatricula(matricula, cambiosUsuario);
        await BrigadistaRepo.actualizarPorMatricula(matricula, {
            ...(nuevaMatricula !== matricula ? { matricula: nuevaMatricula } : {}),
            nombreCompleto,
            carrera,
            ...(estatusSolicitado ? { estatus: estatusSolicitado } : {})
        });

        return res.status(200).json({
            exito: true,
            mensaje: `Datos de ${nombreCompleto} actualizados correctamente.`,
            usuario: usuarioActualizado
        });
    } catch (error) {
        console.error('Error al editar brigadista:', error.message);
        return res.status(500).json({ mensaje: error.message || 'No fue posible actualizar al brigadista.' });
    }
};

exports.cambiarEstadoBrigadista = async (req, res) => {
    try {
        const matricula = String(req.params.matricula || '').trim().toUpperCase();
        if (!matricula) return res.status(400).json({ mensaje: 'Matrícula requerida.' });

        const existente = await UsuarioRepo.buscarPorIdentificador(matricula);
        if (!existente || existente.rol !== 'BRIGADISTA') {
            return res.status(404).json({ mensaje: 'Brigadista no encontrado.' });
        }

        const activo = typeof req.body.activo === 'boolean' ? req.body.activo : !existente.activo;
        const nuevoEstatus = activo ? 'ACTIVO' : 'INACTIVO';

        const usuarioActualizado = await UsuarioRepo.actualizarPorMatricula(matricula, { activo });
        await BrigadistaRepo.actualizarPorMatricula(matricula, { estatus: nuevoEstatus });

        return res.status(200).json({
            exito: true,
            mensaje: activo
                ? `La cuenta ${matricula} fue reactivada.`
                : `La cuenta ${matricula} fue dada de baja.`,
            usuario: usuarioActualizado
        });
    } catch (error) {
        console.error('Error al cambiar estado de brigadista:', error.message);
        return res.status(500).json({ mensaje: error.message || 'No fue posible cambiar el estado de la cuenta.' });
    }
};
