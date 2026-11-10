const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const Brigadista = require('./Brigadista');
const CodigoQR = require('./CodigoQR');
const Asistencia = require('./Asistencia');

const DATA_DIR = path.join(__dirname, '../../data');
const BRIGADISTAS_FILE = path.join(DATA_DIR, 'brigadistas.json');
const CODIGOS_QR_FILE = path.join(DATA_DIR, 'codigos_qr.json');
const ASISTENCIAS_FILE = path.join(DATA_DIR, 'asistencias.json');

// Datos iniciales institucionales basados en la documentación oficial de SIGEB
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
    codigo: 'SIGEB-ESTACION-EJIDO-FM-2026',
    estacion: 'Punto de Control Principal - Ejido Ricardo Flores Magón',
    descripcion: 'Código QR Institucional de la Estación de Asistencia',
    vigente: true,
    latitudReferencia: 25.7904,
    longitudReferencia: -108.9958,
    radioPermitidoMetros: 300,
    fechaEmision: new Date().toISOString(),
    fechaExpiracion: null
};

// Caché en memoria para entornos con permisos de escritura restringidos
let memoriaBrigadistas = [...BRIGADISTAS_SEMILLA];
let memoriaCodigosQR = [QR_OFICIAL_SEMILLA];
let memoriaAsistencias = [];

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
        fs.writeFileSync(ruta, JSON.stringify(datos, null, 2), 'utf-8');
    } catch (e) {
        // En caso de entorno de solo lectura o restricción de permisos, mantiene en memoria
    }
}

function inicializarAlmacenamiento() {
    memoriaBrigadistas = leerJSON(BRIGADISTAS_FILE, BRIGADISTAS_SEMILLA);
    memoriaCodigosQR = leerJSON(CODIGOS_QR_FILE, [QR_OFICIAL_SEMILLA]);
    memoriaAsistencias = leerJSON(ASISTENCIAS_FILE, []);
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
        const totalQR = await CodigoQR.countDocuments();
        if (totalQR === 0) {
            await CodigoQR.create(QR_OFICIAL_SEMILLA);
        }
    } catch (err) {
        console.error('Error al sincronizar datos semilla en MongoDB:', err.message);
    }
}

// Operaciones para Brigadistas
const BrigadistaRepo = {
    async buscarPorMatricula(matricula) {
        if (usaMongo()) {
            return await Brigadista.findOne({ matricula: matricula.trim() });
        }
        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);
        return lista.find(b => b.matricula.trim() === matricula.trim()) || null;
    },

    async obtenerTodos() {
        if (usaMongo()) {
            return await Brigadista.find().sort({ nombreCompleto: 1 });
        }
        return leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);
    },

    async actualizarHoras(matricula, horasSumadas) {
        if (usaMongo()) {
            return await Brigadista.findOneAndUpdate(
                { matricula: matricula.trim() },
                { $inc: { horasAcumuladas: horasSumadas } },
                { new: true }
            );
        }
        const lista = leerJSON(BRIGADISTAS_FILE, memoriaBrigadistas);
        const brig = lista.find(b => b.matricula.trim() === matricula.trim());
        if (brig) {
            brig.horasAcumuladas = Math.round(((brig.horasAcumuladas || 0) + horasSumadas) * 100) / 100;
            if (brig.horasAcumuladas >= (brig.horasRequeridas || 480)) {
                brig.estatus = 'CONCLUIDO';
            }
            memoriaBrigadistas = lista;
            escribirJSON(BRIGADISTAS_FILE, lista);
        }
        return brig;
    }
};

// Operaciones para Códigos QR
const CodigoQRRepo = {
    async obtenerVigente() {
        if (usaMongo()) {
            let qr = await CodigoQR.findOne({ vigente: true }).sort({ createdAt: -1 });
            if (!qr) {
                qr = await CodigoQR.create(QR_OFICIAL_SEMILLA);
            }
            return qr;
        }
        const lista = leerJSON(CODIGOS_QR_FILE, memoriaCodigosQR);
        return lista.find(q => q.vigente === true) || lista[0];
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
        lista.forEach(q => { q.vigente = false; });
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
    }
};

// Operaciones para Asistencias
const AsistenciaRepo = {
    async buscarJornadaAbierta(matricula, fecha) {
        if (usaMongo()) {
            return await Asistencia.findOne({
                matricula: matricula.trim(),
                fecha: fecha,
                estadoJornada: 'ABIERTA'
            });
        }
        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);
        return lista.find(a => 
            a.matricula.trim() === matricula.trim() && 
            a.fecha === fecha && 
            a.estadoJornada === 'ABIERTA'
        ) || null;
    },

    async buscarJornadaCompletadaHoy(matricula, fecha) {
        if (usaMongo()) {
            return await Asistencia.findOne({
                matricula: matricula.trim(),
                fecha: fecha,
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
            return await Asistencia.findByIdAndUpdate(
                asistenciaId,
                {
                    $set: {
                        horaSalida: datosSalida.horaSalida,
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
        const index = lista.findIndex(a => (a._id === asistenciaId || a.id === asistenciaId));
        if (index !== -1) {
            lista[index].horaSalida = datosSalida.horaSalida;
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

    async obtenerHistorial(limite = 100) {
        if (usaMongo()) {
            return await Asistencia.find().sort({ createdAt: -1 }).limit(limite);
        }
        const lista = leerJSON(ASISTENCIAS_FILE, memoriaAsistencias);
        return lista.slice(0, limite);
    }
};

module.exports = {
    sincronizarSemillasMongo,
    BrigadistaRepo,
    CodigoQRRepo,
    AsistenciaRepo
};
