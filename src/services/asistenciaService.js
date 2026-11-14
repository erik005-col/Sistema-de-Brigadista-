const { BrigadistaRepo, AsistenciaRepo } = require('../models/dataStore');
const qrService = require('./qrService');
const { validarUbicacion, PRECISION_MAXIMA_METROS } = require('../utils/geoUtils');
const {
    obtenerFechaActualSinaloa,
    obtenerHoraActualSinaloa,
    calcularDiferenciaHoras
} = require('../utils/timeZone');

const bloqueosConcurrencia = new Set();
const DURACION_MINIMA_JORNADA_MS = 30 * 1000;

async function obtenerEstadoActual(matricula) {
    if (!matricula) throw new Error('Matrícula requerida para consultar estado.');

    const brigadista = await BrigadistaRepo.buscarPorMatricula(matricula);
    if (!brigadista) return { encontrado: false, mensaje: 'Brigadista no encontrado en el padrón institucional.' };

    const fechaHoy = obtenerFechaActualSinaloa();
    const jornadaAbierta = await AsistenciaRepo.buscarJornadaAbierta(matricula);
    const jornadaCompletada = jornadaAbierta ? null : await AsistenciaRepo.buscarJornadaCompletadaHoy(matricula, fechaHoy);

    let estadoJornada = 'SIN_JORNADA';
    let siguienteAccion = 'ENTRADA';
    if (jornadaAbierta) {
        estadoJornada = 'JORNADA_EN_CURSO';
        siguienteAccion = 'SALIDA';
    } else if (jornadaCompletada) {
        estadoJornada = 'JORNADA_CONCLUIDA';
        siguienteAccion = 'CONCLUIDA';
    }

    return {
        encontrado: true,
        matricula: brigadista.matricula,
        nombreCompleto: brigadista.nombreCompleto,
        horasAcumuladas: Number(brigadista.horasAcumuladas) || 0,
        horasRequeridas: Number(brigadista.horasRequeridas) || 480,
        estatus: brigadista.estatus,
        fecha: fechaHoy,
        estadoJornada,
        siguienteAccion,
        jornadaAbierta: jornadaAbierta ? {
            id: jornadaAbierta._id || jornadaAbierta.id,
            fecha: jornadaAbierta.fecha,
            horaEntrada: jornadaAbierta.horaEntrada
        } : null,
        ultimaJornadaCompletada: jornadaCompletada ? {
            horaEntrada: jornadaCompletada.horaEntrada,
            horaSalida: jornadaCompletada.horaSalida,
            horasJornada: jornadaCompletada.horasJornada
        } : null
    };
}

async function procesarRegistroAsistencia({ matricula, codigoQr, latitud, longitud, precision }) {
    if (typeof matricula !== 'string' || !matricula.trim() || typeof codigoQr !== 'string' ||
        !codigoQr.trim() || latitud === undefined || longitud === undefined) {
        return { exito: false, codigoError: 'DATOS_INCOMPLETOS', mensaje: 'Se requieren los datos de la sesión, el código QR y la ubicación.' };
    }

    const matLimpia = matricula.trim();
    if (bloqueosConcurrencia.has(matLimpia)) {
        return { exito: false, codigoError: 'SOLICITUD_DUPLICADA', mensaje: 'Ya existe una solicitud en proceso. Espere un momento antes de intentarlo nuevamente.' };
    }

    bloqueosConcurrencia.add(matLimpia);
    try {
        const brigadista = await BrigadistaRepo.buscarPorMatricula(matLimpia);
        if (!brigadista) {
            return { exito: false, codigoError: 'BRIGADISTA_NO_ENCONTRADO', mensaje: 'La cuenta no está asociada a un brigadista registrado.' };
        }
        if (brigadista.estatus !== 'ACTIVO') {
            return { exito: false, codigoError: 'BRIGADISTA_INACTIVO', mensaje: 'La cuenta no está habilitada para registrar asistencia.' };
        }

        const validacionQr = await qrService.validarCodigoQr(codigoQr);
        if (!validacionQr.valido) {
            return { exito: false, codigoError: 'QR_INVALIDO', mensaje: validacionQr.mensaje };
        }

        const validacionGeo = validarUbicacion(
            latitud, longitud,
            validacionQr.latitud, validacionQr.longitud, validacionQr.radioMetros
        );
        if (!validacionGeo.coordenadasValidas) {
            return { exito: false, codigoError: 'UBICACION_INVALIDA', mensaje: 'El navegador no proporcionó coordenadas geográficas válidas.' };
        }
        let precisionMetros = null;
        if (precision !== undefined && precision !== null) {
            precisionMetros = Number(precision);
            if (!Number.isFinite(precisionMetros) || precisionMetros < 0) {
                return { exito: false, codigoError: 'UBICACION_INVALIDA', mensaje: 'La precisión de la ubicación enviada no es válida.' };
            }
            precisionMetros = Math.round(precisionMetros);
            if (precisionMetros > PRECISION_MAXIMA_METROS) {
                return {
                    exito: false,
                    codigoError: 'UBICACION_IMPRECISA',
                    mensaje: `La ubicación del dispositivo es poco precisa (±${precisionMetros} m; máximo ${PRECISION_MAXIMA_METROS} m). Salga a un lugar abierto e intente de nuevo.`
                };
            }
        }
        if (!validacionGeo.valida) {
            return {
                exito: false,
                codigoError: 'UBICACION_FUERA_DE_RANGO',
                distanciaMetros: validacionGeo.distanciaMetros,
                radioPermitidoMetros: validacionGeo.radioPermitidoMetros,
                mensaje: `El dispositivo se encuentra fuera del área autorizada. Distancia: ${validacionGeo.distanciaMetros} m; radio permitido: ${validacionGeo.radioPermitidoMetros} m.`
            };
        }

        const ahora = new Date();
        const fechaServidor = obtenerFechaActualSinaloa(ahora);
        const horaServidor = obtenerHoraActualSinaloa(ahora);
        const jornadaAbierta = await AsistenciaRepo.buscarJornadaAbierta(matLimpia);

        if (!jornadaAbierta) {
            const jornadaCompletada = await AsistenciaRepo.buscarJornadaCompletadaHoy(matLimpia, fechaServidor);
            if (jornadaCompletada) {
                return { exito: false, codigoError: 'JORNADA_YA_COMPLETADA', mensaje: 'La jornada de hoy ya tiene entrada y salida registradas.' };
            }

            const nuevaEntrada = await AsistenciaRepo.crearEntrada({
                matricula: matLimpia,
                nombreCompleto: brigadista.nombreCompleto,
                fecha: fechaServidor,
                horaEntrada: horaServidor,
                fechaHoraEntrada: ahora.toISOString(),
                horaSalida: null,
                fechaHoraSalida: null,
                horasJornada: 0,
                estadoJornada: 'ABIERTA',
                codigoQR: validacionQr.codigo,
                ubicacionEntrada: {
                    latitud: Number(latitud),
                    longitud: Number(longitud),
                    distanciaMetros: validacionGeo.distanciaMetros,
                    precisionMetros
                },
                discrepancia: false
            });

            return {
                exito: true,
                tipoRegistro: 'ENTRADA',
                mensaje: `Entrada registrada correctamente para ${brigadista.nombreCompleto}.`,
                detalle: {
                    matricula: matLimpia,
                    nombreCompleto: brigadista.nombreCompleto,
                    fecha: fechaServidor,
                    horaEntrada: horaServidor,
                    estadoJornada: 'ABIERTA',
                    distanciaMetros: validacionGeo.distanciaMetros,
                    id: nuevaEntrada._id || nuevaEntrada.id
                }
            };
        }

        const instanteEntrada = jornadaAbierta.fechaHoraEntrada
            ? new Date(jornadaAbierta.fechaHoraEntrada).getTime()
            : null;
        const duracionMs = Number.isFinite(instanteEntrada)
            ? ahora.getTime() - instanteEntrada
            : calcularDiferenciaHoras(jornadaAbierta.horaEntrada, horaServidor) * 60 * 60 * 1000;

        if (duracionMs < DURACION_MINIMA_JORNADA_MS) {
            return { exito: false, codigoError: 'SALIDA_DEMASIADO_PRONTO', mensaje: 'La salida no puede registrarse inmediatamente después de la entrada. Verifique que no se trate de un escaneo duplicado.' };
        }

        const horasTranscurridas = Math.round((duracionMs / 3600000) * 100) / 100;
        const salidaActualizada = await AsistenciaRepo.registrarSalida(
            jornadaAbierta._id || jornadaAbierta.id,
            {
                horaSalida: horaServidor,
                fechaHoraSalida: ahora.toISOString(),
                horasJornada: horasTranscurridas,
                ubicacionSalida: {
                    latitud: Number(latitud),
                    longitud: Number(longitud),
                    distanciaMetros: validacionGeo.distanciaMetros,
                    precisionMetros
                }
            }
        );

        if (!salidaActualizada) {
            return { exito: false, codigoError: 'SOLICITUD_DUPLICADA', mensaje: 'La jornada ya fue cerrada por otra solicitud. Actualice la pantalla.' };
        }

        const horasAcumuladas = await AsistenciaRepo.calcularHorasCompletadas(matLimpia);
        const brigadistaActualizado = await BrigadistaRepo.establecerHoras(matLimpia, horasAcumuladas);

        return {
            exito: true,
            tipoRegistro: 'SALIDA',
            mensaje: `Salida registrada correctamente para ${brigadista.nombreCompleto}. Duración: ${horasTranscurridas.toFixed(2)} horas.`,
            detalle: {
                matricula: matLimpia,
                nombreCompleto: brigadista.nombreCompleto,
                fecha: jornadaAbierta.fecha,
                horaEntrada: jornadaAbierta.horaEntrada,
                horaSalida: horaServidor,
                horasJornada: horasTranscurridas,
                horasAcumuladasTotales: brigadistaActualizado ? brigadistaActualizado.horasAcumuladas : horasAcumuladas,
                estadoJornada: 'COMPLETADA',
                distanciaMetros: validacionGeo.distanciaMetros
            }
        };
    } catch (error) {
        if (error && error.code === 11000) {
            return { exito: false, codigoError: 'SOLICITUD_DUPLICADA', mensaje: 'Ya existe una jornada abierta para este brigadista.' };
        }
        throw error;
    } finally {
        bloqueosConcurrencia.delete(matLimpia);
    }
}

async function obtenerHistorialRegistros(limite = 50) {
    return AsistenciaRepo.obtenerHistorial(limite);
}

async function obtenerHistorialPorMatricula(matricula, limite = 100) {
    if (!matricula) throw new Error('La sesión no tiene una matrícula asociada.');
    return AsistenciaRepo.obtenerPorMatricula(matricula, limite);
}

module.exports = { obtenerEstadoActual, procesarRegistroAsistencia, obtenerHistorialRegistros, obtenerHistorialPorMatricula };
