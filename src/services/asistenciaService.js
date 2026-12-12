const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { BrigadistaRepo, AsistenciaRepo, FaltaRepo } = require('../models/dataStore');
const qrService = require('./qrService');
const { validarUbicacion, PRECISION_MAXIMA_METROS } = require('../utils/geoUtils');
const {
    obtenerFechaActualSinaloa,
    obtenerHoraActualSinaloa,
    calcularDiferenciaHoras
} = require('../utils/timeZone');

const bloqueosConcurrencia = new Set();
const DURACION_MINIMA_JORNADA_MS = 30 * 1000;
const DATA_DIR = process.env.SIGEB_DATA_DIR || path.join(__dirname, '../../data');
const DISCREPANCIAS_FILE = path.join(DATA_DIR, 'discrepancias.json');
const CONFIG_HORAS_FILE = path.join(DATA_DIR, 'config_horas.json');

function leerConfigHoras() {
    const mesActual = obtenerFechaActualSinaloa().slice(0, 7);
    try {
        if (!fs.existsSync(CONFIG_HORAS_FILE)) return { mes: mesActual, horasBaseMes: 60 };
        const parsed = JSON.parse(fs.readFileSync(CONFIG_HORAS_FILE, 'utf-8') || '{}');
        const base = Number(parsed.meses?.[mesActual] ?? (parsed.mes === mesActual ? parsed.horasBaseMes : 60));
        return { mes: mesActual, horasBaseMes: Number.isFinite(base) && base > 0 ? base : 60 };
    } catch { return { mes: mesActual, horasBaseMes: 60 }; }
}

function guardarConfigHoras(horasBaseMes) {
    const base = Number(horasBaseMes);
    if (!Number.isFinite(base) || base < 1 || base > 300) {
        return { exito: false, mensaje: 'Las horas base del mes deben estar entre 1 y 300.' };
    }
    const mes = obtenerFechaActualSinaloa().slice(0, 7);
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        let anterior = {};
        try { anterior = JSON.parse(fs.readFileSync(CONFIG_HORAS_FILE, 'utf-8') || '{}'); } catch {}
        const config = { meses: { ...(anterior.meses || {}), [mes]: Math.round(base * 10) / 10 }, actualizadoEn: new Date().toISOString() };
        fs.writeFileSync(CONFIG_HORAS_FILE, JSON.stringify(config, null, 2), 'utf-8');
        return { exito: true, config: { mes, horasBaseMes: config.meses[mes] } };
    } catch {
        return { exito: false, mensaje: 'No se pudo guardar la configuración de horas.' };
    }
}

async function calcularHorasMesActual(matricula) {
    const mesActual = obtenerFechaActualSinaloa().slice(0, 7); // YYYY-MM
    const registros = await AsistenciaRepo.obtenerPorMatricula(matricula, 200);
    const jornadas = registros.filter(r => r.estadoJornada === 'COMPLETADA' && r.discrepancia !== true && String(r.fecha || '').startsWith(mesActual));
    const horasEntreSemana = jornadas.reduce((s, r) => {
        const [anio, mes, dia] = String(r.fecha).split('-').map(Number);
        const diaSemana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
        return s + (diaSemana >= 1 && diaSemana <= 5 ? Number(r.horasJornada) || 0 : 0);
    }, 0);
    const incidencias = (await FaltaRepo.obtener(matricula)).filter(f => String(f.fecha || '').startsWith(mesActual));
    const faltas = incidencias.filter(f => f.tipo === 'NO_JUSTIFICADA' && f.estadoJustificacion !== 'EN_REVISION').length;
    const retardos = incidencias.filter(f => f.tipo === 'RETARDO').length;
    const descuento = (faltas + Math.floor(retardos / 3)) * 10;
    const { horasBaseMes } = leerConfigHoras();
    const base = horasBaseMes + horasEntreSemana;
    return {
        horasBaseMes,
        horasExtraMes: Math.round(horasEntreSemana * 100) / 100,
        faltasMes: faltas,
        retardosMes: retardos,
        descuentosMes: descuento,
        horasMesActual: Math.round(Math.max(0, base - descuento) * 100) / 100
    };
}

async function obtenerDetalleMesActual(matricula) {
    const mes = obtenerFechaActualSinaloa().slice(0, 7);
    const resumen = await calcularHorasMesActual(matricula);
    const jornadas = (await AsistenciaRepo.obtenerPorMatricula(matricula, 500))
        .filter(r => String(r.fecha || '').startsWith(mes))
        .sort((a, b) => String(b.fechaHoraEntrada || '').localeCompare(String(a.fechaHoraEntrada || '')));
    return { mes, ...resumen, jornadas };
}

function leerDiscrepancias() {
    try {
        if (!fs.existsSync(DISCREPANCIAS_FILE)) return [];
        return JSON.parse(fs.readFileSync(DISCREPANCIAS_FILE, 'utf-8') || '[]');
    } catch { return []; }
}

function escribirDiscrepancias(lista) {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(DISCREPANCIAS_FILE, JSON.stringify(lista, null, 2), 'utf-8');
    } catch {}
}

function registrarDiscrepanciaGeo({ matricula, nombreCompleto, latitud, longitud, distanciaMetros, radioPermitidoMetros, motivoDiscrepancia }) {
    const ahora = new Date();
    const lista = leerDiscrepancias();
    lista.unshift({
        id: 'disc_' + crypto.randomBytes(6).toString('hex'),
        matricula,
        nombreCompleto,
        fecha: obtenerFechaActualSinaloa(ahora),
        hora: obtenerHoraActualSinaloa(ahora),
        latitud: Number(latitud),
        longitud: Number(longitud),
        distanciaMetros,
        radioPermitidoMetros,
        motivoDiscrepancia,
        estado: 'PENDIENTE',
        revisadoPor: null,
        fechaRevision: null,
        createdAt: ahora.toISOString()
    });
    escribirDiscrepancias(lista.slice(0, 200));
}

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
            const motivo = `El dispositivo se encuentra fuera del área autorizada. Distancia: ${validacionGeo.distanciaMetros} m; radio permitido: ${validacionGeo.radioPermitidoMetros} m.`;
            registrarDiscrepanciaGeo({
                matricula: matLimpia,
                nombreCompleto: brigadista.nombreCompleto,
                latitud,
                longitud,
                distanciaMetros: validacionGeo.distanciaMetros,
                radioPermitidoMetros: validacionGeo.radioPermitidoMetros,
                motivoDiscrepancia: motivo
            });
            return {
                exito: false,
                codigoError: 'UBICACION_FUERA_DE_RANGO',
                distanciaMetros: validacionGeo.distanciaMetros,
                radioPermitidoMetros: validacionGeo.radioPermitidoMetros,
                mensaje: motivo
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

async function obtenerDiscrepancias() {
    return leerDiscrepancias();
}

async function marcarDiscrepanciaRevisada(id, revisadoPor) {
    const lista = leerDiscrepancias();
    const item = lista.find(d => d.id === id);
    if (!item) return null;
    item.estado = 'REVISADA';
    item.revisadoPor = revisadoPor || 'asesora';
    item.fechaRevision = new Date().toISOString();
    escribirDiscrepancias(lista);
    return item;
}

module.exports = {
    obtenerEstadoActual,
    procesarRegistroAsistencia,
    obtenerHistorialRegistros,
    obtenerHistorialPorMatricula,
    obtenerDiscrepancias,
    marcarDiscrepanciaRevisada,
    leerConfigHoras,
    guardarConfigHoras,
    calcularHorasMesActual,
    obtenerDetalleMesActual
};
