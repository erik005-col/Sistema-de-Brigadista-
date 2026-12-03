
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const crypto = require('crypto');

const Brigadista = require('./Brigadista');
const CodigoQR = require('./CodigoQR');
const Asistencia = require('./Asistencia');
const Usuario = require('./Usuario');
const Falta = require('./Falta');

const DATA_DIR = process.env.SIGEB_DATA_DIR || path.join(__dirname, '../../data');
const BRIGADISTAS_FILE = path.join(DATA_DIR, 'brigadistas.json');
const CODIGOS_QR_FILE = path.join(DATA_DIR, 'codigos_qr.json');
const ASISTENCIAS_FILE = path.join(DATA_DIR, 'asistencias.json');
const USUARIOS_FILE = process.env.SIGEB_USERS_FILE || path.join(DATA_DIR, 'usuarios.json');
const FALTAS_FILE = path.join(DATA_DIR, 'faltas.json');

// Datos iniciales institucionales
const BRIGADISTAS_SEMILLA = [
    {
        matricula: '20261234',
        nombreCompleto: 'Erik Ortiz Leal',
        carrera: 'Licenciatura en Ingeniería de Software',
        horasRequeridas: 480,
        horasAcumuladas: 0,
        estatus: 'ACTIVO'
    },
    {
        matricula: '20261001',
        nombreCompleto: 'Ana López Torres',
        carrera: 'Licenciatura en Ingeniería de Software',
        horasRequeridas: 480,
        horasAcumuladas: 24,
        estatus: 'ACTIVO'
    },
    {
        matricula: '20261002',
        nombreCompleto: 'Carlos Méndez Ruiz',
        carrera: 'Licenciatura en Ingeniería de Software',
        horasRequeridas: 480,
        horasAcumuladas: 18,
        estatus: 'ACTIVO'
    }
];

const QR_OFICIAL_SEMILLA = {
    codigo: `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`,
    estacion: 'Punto de Control Principal - Ejido Ricardo Flores Magón',
    descripcion: 'Código QR Institucional de la Estación de Asistencia',
    vigente: true,
    latitudReferencia: 25.7904,
    longitudReferencia: -108.9958,
    radioPermitidoMetros: 300,
    fechaEmision: new Date().toISOString(),
    fechaExpiracion: null
};

// Caché en memoria
let memoriaBrigadistas = [...BRIGADISTAS_SEMILLA];
let memoriaCodigosQR = [QR_OFICIAL_SEMILLA];
let memoriaAsistencias = [];
let memoriaUsuarios = [];

function leerJSON(ruta, fallback = []) {
    try {
        if (!fs.existsSync(ruta)) return fallback;
        const contenido = fs.readFileSync(ruta, 'utf-8');
        return JSON.parse(contenido || '[]');
    } catch (e) {
        return fallback;
    }
}

function escribirJSON(ruta, datos) {
    try {
        fs.mkdirSync(path.dirname(ruta), { recursive: true });
        fs.writeFileSync(ruta, JSON.stringify(datos, null, 2), 'utf-8');
        return true;
    } catch (e) {
        return false;
    }
}

function usuariosIniciales() {
    try {
        if (process.env.SIGEB_USERS_JSON) {
            const usuarios = JSON.parse(process.env.SIGEB_USERS_JSON);
            return Array.isArray(usuarios) ? usuarios : [];
        }
    } catch (error) {
        console.error('SIGEB_USERS_JSON no contiene una lista JSON válida.');
        return [];
    }

    return leerJSON(USUARIOS_FILE, []);
}

function inicializarAlmacenamiento() {
    memoriaBrigadistas = leerJSON(BRIGADISTAS_FILE, BRIGADISTAS_SEMILLA);
    memoriaCodigosQR = leerJSON(CODIGOS_QR_FILE, [QR_OFICIAL_SEMILLA]);
    memoriaAsistencias = leerJSON(ASISTENCIAS_FILE, []);
    memoriaUsuarios = usuariosIniciales();
    memoriaUsuarios
        .filter(u => u.rol === 'BRIGADISTA' && u.matricula)
        .forEach(u => {
            const mat = String(u.matricula).trim().toUpperCase();
            if (!memoriaBrigadistas.some(b => String(b.matricula).trim().toUpperCase() === mat)) {
                memoriaBrigadistas.push({
                    matricula: mat,
                    nombreCompleto: u.nombreCompleto || mat,
                    carrera: u.carrera || '',
                    horasRequeridas: 480,
                    horasAcumuladas: 0,
                    estatus: u.activo === false ? 'INACTIVO' : 'ACTIVO'
                });
            }
        });
}

inicializarAlmacenamiento();

function usaMongo() {
    return mongoose.connection && mongoose.connection.readyState === 1;
}

async function sincronizarSemillasMongo() {
    if (!usaMongo()) return;

    try {
        const totalBrigadistas = await Brigadista.countDocuments();

        if (totalBrigadistas === 0) {
            await Brigadista.insertMany(BRIGADISTAS_SEMILLA);
        }

        await CodigoQR.updateMany(
            {
                codigo: {
                    $in: [
                        'SIGEB-ESTACION-EJIDO-FM-2026',
                        '20261234',
                        'ESTACION_EJIDO_FLORES_MAGON'
                    ]
                }
            },
            { $set: { vigente: false } }
        );

        const qrVigente = await CodigoQR.exists({ vigente: true });

        if (!qrVigente) {
            await CodigoQR.create(QR_OFICIAL_SEMILLA);
        }

        const usuarios = usuariosIniciales();

        if ((await Usuario.countDocuments()) === 0 && usuarios.length > 0) {
            const normalizados = usuarios.map(usuario => ({
                ...usuario,
                id: String(usuario.id || crypto.randomUUID()),
                identificador: String(
                    usuario.identificador ||
                    usuario.matricula ||
                    usuario.correo ||
                    ''
                ).trim().toLowerCase(),
                matricula: usuario.matricula
                    ? String(usuario.matricula).trim().toUpperCase()
                    : undefined,
                correo: usuario.correo
                    ? String(usuario.correo).trim().toLowerCase()
                    : undefined
            }));

            await Usuario.insertMany(normalizados);

            console.log(
                `Se cargaron ${normalizados.length} cuentas iniciales en MongoDB.`
            );
        }
    } catch (err) {
        console.error(
            'Error al sincronizar datos semilla en MongoDB:',
            err.message
        );
    }
}

// Operaciones para Brigadistas
const BrigadistaRepo = {
    async buscarPorMatricula(matricula) {
        const valor = String(matricula).trim().toUpperCase();

        if (usaMongo()) {
            return await Brigadista.findOne({ matricula: valor });
        }

        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);

        return lista.find(
            b => String(b.matricula).trim().toUpperCase() === valor
        ) || null;
    },

    async obtenerTodos() {
        if (usaMongo()) {
            return await Brigadista.find().sort({ nombreCompleto: 1 });
        }

        return leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);
    },

    async crearOActualizar(datos) {
        const matricula = String(datos.matricula).trim().toUpperCase();

        if (usaMongo()) {
            return Brigadista.findOneAndUpdate(
                { matricula },
                {
                    $set: {
                        nombreCompleto: datos.nombreCompleto,
                        ...(datos.carrera ? { carrera: datos.carrera } : {})
                    },
                    $setOnInsert: {
                        horasRequeridas: 480,
                        horasAcumuladas: 0,
                        estatus: 'ACTIVO'
                    }
                },
                {
                    new: true,
                    upsert: true,
                    runValidators: true,
                    setDefaultsOnInsert: true
                }
            );
        }

        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);

        let brigadista = lista.find(
            item => String(item.matricula).trim().toUpperCase() === matricula
        );

        if (brigadista) {
            brigadista.nombreCompleto = datos.nombreCompleto;

            if (datos.carrera) {
                brigadista.carrera = datos.carrera;
            }
        } else {
            brigadista = {
                matricula,
                nombreCompleto: datos.nombreCompleto,
                carrera: datos.carrera || '',
                horasRequeridas: 480,
                horasAcumuladas: 0,
                estatus: 'ACTIVO'
            };

            lista.push(brigadista);
        }

        memoriaBrigadistas = lista;

        if (!escribirJSON(BRIGADISTAS_FILE, lista)) {
            throw new Error('No se pudo guardar el padrón de brigadistas.');
        }

        return brigadista;
    },

    async establecerHoras(matricula, horasAcumuladas) {
        const horas = Math.max(
            0,
            Math.round(Number(horasAcumuladas) * 100) / 100
        );

        if (usaMongo()) {
            return await Brigadista.findOneAndUpdate(
                { matricula: matricula.trim() },
                {
                    $set: {
                        horasAcumuladas: horas,
                        ...(horas >= 480 ? { estatus: 'CONCLUIDO' } : {})
                    }
                },
                { new: true }
            );
        }

        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);

        const brigadista = lista.find(
            item => item.matricula.trim() === matricula.trim()
        );

        if (!brigadista) return null;

        brigadista.horasAcumuladas = horas;

        if (horas >= (brigadista.horasRequeridas || 480)) {
            brigadista.estatus = 'CONCLUIDO';
        }

        memoriaBrigadistas = lista;
        escribirJSON(BRIGADISTAS_FILE, lista);

        return brigadista;
    },

    async actualizarPorMatricula(matricula, cambios) {
        const mat = String(matricula || '').trim().toUpperCase();
        const permitidos = {};
        if (typeof cambios.nombreCompleto === 'string' && cambios.nombreCompleto.trim()) {
            permitidos.nombreCompleto = cambios.nombreCompleto.trim();
        }
        if (cambios.carrera !== undefined) {
            permitidos.carrera = String(cambios.carrera || '').trim();
        }
        if (['ACTIVO', 'INACTIVO', 'CONCLUIDO'].includes(cambios.estatus)) {
            permitidos.estatus = cambios.estatus;
        }

        if (usaMongo()) {
            return Brigadista.findOneAndUpdate(
                { matricula: mat },
                { $set: permitidos },
                { new: true, runValidators: true }
            );
        }

        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);
        const brigadista = lista.find(item => String(item.matricula).trim().toUpperCase() === mat);
        if (!brigadista) return null;
        if (typeof cambios.matricula === 'string' && cambios.matricula.trim()) {
            brigadista.matricula = cambios.matricula.trim().toUpperCase();
        }
        Object.assign(brigadista, permitidos);
        memoriaBrigadistas = lista;
        if (!escribirJSON(BRIGADISTAS_FILE, lista)) throw new Error('No se pudo actualizar el padrón de brigadistas.');
        return brigadista;
    }
};

// Operaciones para Usuarios
const UsuarioRepo = {
    async buscarPorIdentificador(identificador) {
        const valor = String(identificador || '').trim().toLowerCase();

        if (usaMongo()) {
            return Usuario.findOne({
                $or: [
                    { identificador: valor },
                    { correo: valor },
                    { matricula: valor.toUpperCase() }
                ]
            }).select('+password');
        }

        return usuariosIniciales().find(usuario =>
            String(usuario.identificador || '').trim().toLowerCase() === valor ||
            String(usuario.correo || '').trim().toLowerCase() === valor ||
            String(usuario.matricula || '').trim().toLowerCase() === valor
        ) || null;
    },

    async obtenerTodos() {
        if (usaMongo()) {
            return Usuario.find()
                .select('-password')
                .sort({ nombreCompleto: 1 })
                .lean();
        }

        return usuariosIniciales()
            .map(({ password, ...usuario }) => usuario)
            .sort((a, b) =>
                String(a.nombreCompleto).localeCompare(String(b.nombreCompleto))
            );
    },

    async crear(datos) {
        if (usaMongo()) return Usuario.create(datos);

        if (process.env.SIGEB_USERS_JSON) {
            throw new Error(
                'Las altas desde la página requieren MongoDB conectado para guardarse permanentemente.'
            );
        }

        const lista = leerJSON(USUARIOS_FILE, memoriaUsuarios);
        lista.push(datos);

        if (!escribirJSON(USUARIOS_FILE, lista)) {
            throw new Error(
                'No se pudo guardar el nuevo usuario. Verifica los permisos de data/usuarios.json.'
            );
        }

        memoriaUsuarios = lista;

        return datos;
    },

    async actualizarPorMatricula(matricula, cambios) {
        const mat = String(matricula || '').trim().toUpperCase();
        const permitidos = {};
        if (typeof cambios.nombreCompleto === 'string' && cambios.nombreCompleto.trim()) {
            permitidos.nombreCompleto = cambios.nombreCompleto.trim();
        }
        if (cambios.carrera !== undefined) {
            permitidos.carrera = cambios.carrera ? String(cambios.carrera).trim() : null;
        }
        if (typeof cambios.activo === 'boolean') {
            permitidos.activo = cambios.activo;
        }
        if (typeof cambios.password === 'string' && cambios.password.length > 0) {
            permitidos.password = cambios.password;
        }
        if (typeof cambios.matricula === 'string' && cambios.matricula.trim()) {
            const nueva = cambios.matricula.trim().toUpperCase();
            permitidos.matricula = nueva;
            permitidos.identificador = nueva.toLowerCase();
        }

        if (usaMongo()) {
            return Usuario.findOneAndUpdate(
                { matricula: mat, rol: 'BRIGADISTA' },
                { $set: permitidos },
                { new: true }
            ).select('-password');
        }

        if (process.env.SIGEB_USERS_JSON) {
            throw new Error('Los cambios desde la página requieren MongoDB conectado o almacenamiento local.');
        }

        const lista = leerJSON(USUARIOS_FILE, memoriaUsuarios);
        const usuario = lista.find(u => String(u.matricula || '').trim().toUpperCase() === mat && u.rol === 'BRIGADISTA');
        if (!usuario) return null;
        if (typeof cambios.matricula === 'string' && cambios.matricula.trim()) {
            const nueva = cambios.matricula.trim().toUpperCase();
            usuario.matricula = nueva;
            usuario.identificador = nueva.toLowerCase();
        }
        Object.assign(usuario, permitidos);
        if (!escribirJSON(USUARIOS_FILE, lista)) {
            throw new Error('No se pudo actualizar la cuenta del usuario.');
        }
        memoriaUsuarios = lista;
        const { password, ...sinPassword } = usuario;
        return sinPassword;
    },

    async actualizarPorId(id, cambios) {
        const permitidos = {};
        if (typeof cambios.nombreCompleto === 'string' && cambios.nombreCompleto.trim()) {
            permitidos.nombreCompleto = cambios.nombreCompleto.trim();
        }
        if (cambios.cargo !== undefined) {
            permitidos.cargo = cambios.cargo ? String(cambios.cargo).trim() : null;
        }
        if (cambios.carrera !== undefined) {
            permitidos.carrera = cambios.carrera ? String(cambios.carrera).trim() : null;
        }
        if (typeof cambios.password === 'string' && cambios.password.length > 0) {
            permitidos.password = cambios.password;
        }
        if (typeof cambios.matricula === 'string' && cambios.matricula.trim()) {
            const nueva = cambios.matricula.trim().toUpperCase();
            permitidos.matricula = nueva;
            permitidos.identificador = nueva.toLowerCase();
        }
        if (usaMongo()) {
            return Usuario.findOneAndUpdate({ id: String(id) }, { $set: permitidos }, { new: true }).select('-password');
        }
        const lista = leerJSON(USUARIOS_FILE, memoriaUsuarios);
        const usuario = lista.find(u => String(u.id) === String(id));
        if (!usuario) return null;
        Object.assign(usuario, permitidos);
        if (!escribirJSON(USUARIOS_FILE, lista)) {
            throw new Error('No se pudo actualizar el perfil.');
        }
        memoriaUsuarios = lista;
        const { password, ...sinPassword } = usuario;
        return sinPassword;
    }
};

// Operaciones para Códigos QR
const CodigoQRRepo = {
    async obtenerVigente() {
        if (usaMongo()) {
            return await CodigoQR.findOne({ vigente: true })
                .sort({ createdAt: -1 });
        }

        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);

        return lista.find(q => q.vigente === true) || null;
    },

    async buscarPorCodigo(codigo) {
        if (usaMongo()) {
            return await CodigoQR.findOne({ codigo: codigo.trim() });
        }

        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);

        return lista.find(q => q.codigo.trim() === codigo.trim()) || null;
    },

    async crearOActualizar(datos) {
        if (usaMongo()) {
            await CodigoQR.updateMany({}, { vigente: false });

            return await CodigoQR.create({
                ...datos,
                vigente: true
            });
        }

        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);

        lista.forEach(q => {
            q.vigente = false;
        });

        const nuevo = {
            id: Date.now(),
            ...datos,
            vigente: true,
            fechaEmision: new Date().toISOString()
        };

        lista.unshift(nuevo);
        memoriaCodigosQR = lista;
        escribirJSON(CODIGOS_QR_FILE, lista);

        return nuevo;
    },

    async actualizarUbicacionVigente({ latitud, longitud, radioMetros }) {
        const cambios = {
            latitudReferencia: latitud,
            longitudReferencia: longitud,
            radioPermitidoMetros: radioMetros
        };

        if (usaMongo()) {
            return await CodigoQR.findOneAndUpdate(
                { vigente: true },
                { $set: cambios },
                {
                    new: true,
                    sort: { createdAt: -1 }
                }
            );
        }

        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);
        const vigente = lista.find(q => q.vigente === true);

        if (!vigente) return null;

        Object.assign(vigente, cambios);
        memoriaCodigosQR = lista;
        escribirJSON(CODIGOS_QR_FILE, lista);

        return vigente;
    },

    async desactivarTodos() {
        if (usaMongo()) {
            const resultado = await CodigoQR.updateMany(
                { vigente: true },
                { $set: { vigente: false } }
            );

            return resultado.modifiedCount;
        }

        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);
        let modificados = 0;

        lista.forEach(qr => {
            if (qr.vigente) {
                qr.vigente = false;
                modificados += 1;
            }
        });

        memoriaCodigosQR = lista;
        escribirJSON(CODIGOS_QR_FILE, lista);

        return modificados;
    }
};

// Operaciones para Faltas
const FaltaRepo = {
    async registrar(datos) {
        const matricula = String(datos.matricula).trim().toUpperCase();

        if (usaMongo()) {
            return await Falta.create({
                ...datos,
                matricula
            });
        }

        const lista = leerJSON(FALTAS_FILE, []);

        const duplicado = lista.find(f =>
            String(f.matricula).trim().toUpperCase() === matricula &&
            f.fecha === datos.fecha &&
            f.tipo === datos.tipo
        );

        if (duplicado) {
            const error = new Error('La falta ya está registrada.');
            error.code = 'DUPLICATE_FALTA';
            throw error;
        }

        const nueva = {
            id: `flt_${crypto.randomBytes(8).toString('hex')}`,
            ...datos,
            matricula,
            fechaRegistro: new Date().toISOString()
        };

        lista.unshift(nueva);

        if (!escribirJSON(FALTAS_FILE, lista)) {
            throw new Error('No se pudo guardar la falta.');
        }

        return nueva;
    },

    async obtener(matriculaFiltro = null) {
        if (usaMongo()) {
            const filtro = matriculaFiltro
                ? {
                    matricula: String(matriculaFiltro)
                        .trim()
                        .toUpperCase()
                }
                : {};

            return await Falta.find(filtro)
                .sort({ fechaRegistro: -1 });
        }

        const lista = leerJSON(FALTAS_FILE, []);

        if (!matriculaFiltro) return lista;

        const matricula = String(matriculaFiltro).trim().toUpperCase();

        return lista.filter(f =>
            String(f.matricula).trim().toUpperCase() === matricula
        );
    },

    async buscarPorId(id) {
        if (usaMongo()) {
            return await Falta.findById(id).catch(() => null);
        }
        const lista = leerJSON(FALTAS_FILE, []);
        return lista.find(f => f.id === id || f._id === id) || null;
    },

    async actualizar(id, cambios) {
        if (usaMongo()) {
            return await Falta.findByIdAndUpdate(id, { $set: cambios }, { new: true });
        }
        const lista = leerJSON(FALTAS_FILE, []);
        const idx = lista.findIndex(f => f.id === id || f._id === id);
        if (idx === -1) return null;
        Object.assign(lista[idx], cambios);
        if (!escribirJSON(FALTAS_FILE, lista)) {
            throw new Error('No se pudo actualizar la falta.');
        }
        return lista[idx];
    }
};

// Operaciones para Asistencias
const AsistenciaRepo = {
    async buscarJornadaAbierta(matricula) {
        if (usaMongo()) {
            return await Asistencia.findOne({
                matricula: matricula.trim(),
                estadoJornada: 'ABIERTA'
            }).sort({
                fechaHoraEntrada: -1,
                createdAt: -1
            });
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        return lista.find(
            a => a.matricula.trim() === matricula.trim() &&
                a.estadoJornada === 'ABIERTA'
        ) || null;
    },

    async buscarJornadaCompletadaHoy(matricula, fecha) {
        if (usaMongo()) {
            return await Asistencia.findOne({
                matricula: matricula.trim(),
                fecha,
                estadoJornada: 'COMPLETADA'
            });
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        return lista.find(a =>
            a.matricula.trim() === matricula.trim() &&
            a.fecha === fecha &&
            a.estadoJornada === 'COMPLETADA'
        ) || null;
    },

    async crearEntrada(datos) {
        if (usaMongo()) {
            return await Asistencia.create(datos);
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        const nuevo = {
            _id: 'ast_' + Date.now(),
            ...datos,
            createdAt: new Date().toISOString()
        };

        lista.unshift(nuevo);
        memoriaAsistencias = lista;

        escribirJSON(ASISTENCIAS_FILE, lista);

        return nuevo;
    },

    async registrarSalida(asistenciaId, datosSalida) {
        if (usaMongo()) {
            return await Asistencia.findOneAndUpdate(
                {
                    _id: asistenciaId,
                    estadoJornada: 'ABIERTA',
                    horaSalida: null
                },
                {
                    $set: {
                        horaSalida: datosSalida.horaSalida,
                        fechaHoraSalida: datosSalida.fechaHoraSalida,
                        horasJornada: datosSalida.horasJornada,
                        estadoJornada: 'COMPLETADA',
                        ubicacionSalida: datosSalida.ubicacionSalida,
                        observaciones: datosSalida.observaciones || null
                    }
                },
                { new: true }
            );
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        const index = lista.findIndex(
            a => a._id === asistenciaId || a.id === asistenciaId
        );

        if (index !== -1) {
            if (
                lista[index].estadoJornada !== 'ABIERTA' ||
                lista[index].horaSalida
            ) {
                return null;
            }

            lista[index].horaSalida = datosSalida.horaSalida;
            lista[index].fechaHoraSalida = datosSalida.fechaHoraSalida;
            lista[index].horasJornada = datosSalida.horasJornada;
            lista[index].estadoJornada = 'COMPLETADA';
            lista[index].ubicacionSalida = datosSalida.ubicacionSalida;

            if (datosSalida.observaciones) {
                lista[index].observaciones = datosSalida.observaciones;
            }

            memoriaAsistencias = lista;
            escribirJSON(ASISTENCIAS_FILE, lista);

            return lista[index];
        }

        return null;
    },

    async calcularHorasCompletadas(matricula) {
        if (usaMongo()) {
            const resultado = await Asistencia.aggregate([
                {
                    $match: {
                        matricula: matricula.trim(),
                        estadoJornada: 'COMPLETADA',
                        discrepancia: { $ne: true }
                    }
                },
                {
                    $group: {
                        _id: null,
                        total: { $sum: '$horasJornada' }
                    }
                }
            ]);

            return Math.round((resultado[0]?.total || 0) * 100) / 100;
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        const total = lista
            .filter(a =>
                a.matricula.trim() === matricula.trim() &&
                a.estadoJornada === 'COMPLETADA' &&
                a.discrepancia !== true
            )
            .reduce(
                (suma, a) => suma + (Number(a.horasJornada) || 0),
                0
            );

        return Math.round(total * 100) / 100;
    },

    async obtenerPorMatricula(matricula, limite = 100) {
        if (usaMongo()) {
            return await Asistencia.find({
                matricula: matricula.trim()
            })
                .sort({
                    fechaHoraEntrada: -1,
                    createdAt: -1
                })
                .limit(limite);
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        return lista
            .filter(registro =>
                registro.matricula.trim() === matricula.trim()
            )
            .slice(0, limite);
    },

    async obtenerHistorial(limite = 100) {
        if (usaMongo()) {
            return await Asistencia.find()
                .sort({ createdAt: -1 })
                .limit(limite);
        }

        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);

        return lista.slice(0, limite);
    }
};

module.exports = {
    sincronizarSemillasMongo,
    BrigadistaRepo,
    UsuarioRepo,
    CodigoQRRepo,
    AsistenciaRepo,
    FaltaRepo
};
