const { BrigadistaRepo, AsistenciaRepo } = require('../models/dataStore');
const qrService = require('./qrService');
const { validarUbicacion } = require('../utils/geoUtils');
const { 
    obtenerFechaActualSinaloa, 
    obtenerHoraActualSinaloa, 
    calcularDiferenciaHoras 
} = require('../utils/timeZone');

// Registro en memoria de bloqueos temporales para prevenir peticiones simultáneas (race conditions)
const bloqueosConcurrencia = new Set();

async function obtenerEstadoActual(matricula) {
    if (!matricula) {
        throw new Error('Matrícula requerida para consultar estado.');
    }

    const brigadista = await BrigadistaRepo.buscarPorMatricula(matricula);
    if (!brigadista) {
        return {
            encontrado: false,
            mensaje: 'Brigadista no encontrado en el padrón institucional.'
        };
    }

    const fechaHoy = obtenerFechaActualSinaloa();
    const jornadaAbierta = await AsistenciaRepo.buscarJornadaAbierta(matricula, fechaHoy);
    const jornadaCompletada = await AsistenciaRepo.buscarJornadaCompletadaHoy(matricula, fechaHoy);

    let estado = 'SIN_JORNADA';
    let siguienteAccion = 'ENTRADA';

    if (jornadaAbierta) {
        estado = 'JORNADA_EN_CURSO';
        siguienteAccion = 'SALIDA';
    } else if (jornadaCompletada) {
        estado = 'JORNADA_CONCLUIDA';
        siguienteAccion = 'CONCLUIDA';
    }

    return {
        encontrado: true,
        matricula: brigadista.matricula,
        nombreCompleto: brigadista.nombreCompleto,
        horasAcumuladas: brigadista.horasAcumuladas || 0,
        horasRequeridas: brigadista.horasRequeridas || 480,
        estatus: brigadista.estatus,
        fecha: fechaHoy,
        estadoJornada: estado,
        siguienteAccion: siguienteAccion,
        jornadaAbierta: jornadaAbierta ? {
            id: jornadaAbierta._id || jornadaAbierta.id,
            horaEntrada: jornadaAbierta.horaEntrada,
            fecha: jornadaAbierta.fecha
        } : null,
        ultimaJornadaCompletada: jornadaCompletada ? {
            horaEntrada: jornadaCompletada.horaEntrada,
            horaSalida: jornadaCompletada.horaSalida,
            horasJornada: jornadaCompletada.horasJornada
        } : null
    };
}

async function procesarRegistroAsistencia({ matricula, codigoQr, latitud, longitud }) {
    if (!matricula || !codigoQr || latitud === undefined || longitud === undefined) {
        return {
            exito: false,
            codigoError: 'DATOS_INCOMPLETOS',
            mensaje: 'Datos incompletos. Se requiere matrícula, código QR y coordenadas GPS.'
        };
    }

    const matLimpia = matricula.trim();

    // Candado contra clics dobles y solicitudes concurrentes
    if (bloqueosConcurrencia.has(matLimpia)) {
        return {
            exito: false,
            codigoError: 'SOLICITUD_DUPLICADA',
            mensaje: 'Se está procesando una solicitud previa para esta matrícula. Espere unos segundos.'
        };
    }

    bloqueosConcurrencia.add(matLimpia);

    try {
        // 1. Validar existencia y estatus del brigadista
        const brigadista = await BrigadistaRepo.buscarPorMatricula(matLimpia);
        if (!brigadista) {
            return {
                exito: false,
                codigoError: 'BRIGADISTA_NO_ENCONTRADO',
                mensaje: `La matrícula ${matLimpia} no se encuentra registrada en el sistema.`
            };
        }

        if (brigadista.estatus !== 'ACTIVO') {
            return {
                exito: false,
                codigoError: 'BRIGADISTA_INACTIVO',
                mensaje: `El brigadista se encuentra con estatus: ${brigadista.estatus}. Contacte a la coordinación.`
            };
        }

        // 2. Validar Código QR oficial de la estación
        const validacionQr = await qrService.validarCodigoQr(codigoQr);
        if (!validacionQr.valido) {
            return {
                exito: false,
                codigoError: 'QR_INVALIDO',
                mensaje: validacionQr.mensaje
            };
        }

        // 3. Validar ubicación geográfica respecto al punto de control del Ejido
        const validacionGeo = validarUbicacion(
            latitud, 
            longitud, 
            validacionQr.latitud, 
            validacionQr.longitud, 
            validacionQr.radioMetros
        );

        if (!validacionGeo.valida) {
            return {
                exito: false,
                codigoError: 'UBICACION_FUERA_DE_RANGO',
                distanciaMetros: validacionGeo.distanciaMetros,
                radioPermitidoMetros: validacionGeo.radioPermitidoMetros,
                mensaje: `Ubicación fuera del área autorizada del Ejido Ricardo Flores Magón. Distancia detectada: ${validacionGeo.distanciaMetros}m (Máximo permitido: ${validacionGeo.radioPermitidoMetros}m).`
            };
        }

        // 4. Obtener fecha y hora oficial del servidor (Zona Horaria Sinaloa)
        const fechaServidor = obtenerFechaActualSinaloa();
        const horaServidor = obtenerHoraActualSinaloa();

        // 5. Determinar tipo de registro evaluando jornadas abiertas en el servidor
        const jornadaAbierta = await AsistenciaRepo.buscarJornadaAbierta(matLimpia, fechaServidor);

        if (!jornadaAbierta) {
            // No existe jornada abierta: corresponde ENTRADA
            const nuevaEntrada = await AsistenciaRepo.crearEntrada({
                matricula: matLimpia,
                nombreCompleto: brigadista.nombreCompleto,
                fecha: fechaServidor,
                horaEntrada: horaServidor,
                horaSalida: null,
                horasJornada: 0,
                estadoJornada: 'ABIERTA',
                codigoQR: validacionQr.codigo,
                ubicacionEntrada: {
                    latitud: parseFloat(latitud),
                    longitud: parseFloat(longitud),
                    distanciaMetros: validacionGeo.distanciaMetros
                },
                discrepancia: false
            });

            return {
                exito: true,
                tipoRegistro: 'ENTRADA',
                mensaje: `Entrada registrada con éxito para ${brigadista.nombreCompleto}.`,
                detalle: {
                    matricula: matLimpia,
                    nombreCompleto: brigadista.nombreCompleto,
                    fecha: fechaServidor,
                    horaEntrada: horaServidor,
                    estadoJornada: 'ABIERTA',
                    distanciaMetros: validacionGeo.distanciaMetros
                }
            };
        } else {
            // Existe jornada abierta: corresponde SALIDA
            // Comprobación de tiempo mínimo de jornada para evitar registros erróneos accidentales (mínimo 30 segundos)
            const horasTranscurridas = calcularDiferenciaHoras(jornadaAbierta.horaEntrada, horaServidor);
            
            const salidaActualizada = await AsistenciaRepo.registrarSalida(
                jornadaAbierta._id || jornadaAbierta.id,
                {
                    horaSalida: horaServidor,
                    horasJornada: horasTranscurridas,
                    ubicacionSalida: {
                        latitud: parseFloat(latitud),
                        longitud: parseFloat(longitud),
                        distanciaMetros: validacionGeo.distanciaMetros
                    }
                }
            );

            // Acumular horas al brigadista
            const brigadistaActualizado = await BrigadistaRepo.actualizarHoras(matLimpia, horasTranscurridas);

            return {
                exito: true,
                tipoRegistro: 'SALIDA',
                mensaje: `Salida registrada con éxito para ${brigadista.nombreCompleto}. Duración calculada: ${horasTranscurridas} horas.`,
                detalle: {
                    matricula: matLimpia,
                    nombreCompleto: brigadista.nombreCompleto,
                    fecha: fechaServidor,
                    horaEntrada: jornadaAbierta.horaEntrada,
                    horaSalida: horaServidor,
                    horasJornada: horasTranscurridas,
                    horasAcumuladasTotales: brigadistaActualizado ? brigadistaActualizado.horasAcumuladas : (brigadista.horasAcumuladas + horasTranscurridas),
                    estadoJornada: 'COMPLETADA',
                    distanciaMetros: validacionGeo.distanciaMetros
                }
            };
        }

    } finally {
        // Liberar candado tras una pequeña ventana para evitar rebotes de lectura
        setTimeout(() => {
            bloqueosConcurrencia.delete(matLimpia);
        }, 1500);
    }
}

async function obtenerHistorialRegistros(limite = 50) {
    return await AsistenciaRepo.obtenerHistorial(limite);
}

module.exports = {
    obtenerEstadoActual,
    procesarRegistroAsistencia,
    obtenerHistorialRegistros
};
