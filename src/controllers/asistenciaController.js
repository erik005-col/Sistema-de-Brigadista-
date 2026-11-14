const asistenciaService = require('../services/asistenciaService');
const { BrigadistaRepo } = require('../models/dataStore');

exports.registrarAsistencia = async (req, res) => {
    try {
        const { codigoQr, latitud, longitud, precision } = req.body;
        if (typeof codigoQr !== 'string' || !codigoQr.trim() || latitud === undefined || longitud === undefined) {
            return res.status(400).json({ valido: false, error: 'Se requiere un código QR y la ubicación del dispositivo.' });
        }

        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: req.usuario.matricula,
            codigoQr,
            latitud,
            longitud,
            precision
        });

        if (!resultado.exito) {
            const statusPorError = {
                BRIGADISTA_NO_ENCONTRADO: 404,
                BRIGADISTA_INACTIVO: 403,
                UBICACION_FUERA_DE_RANGO: 403,
                SOLICITUD_DUPLICADA: 409,
                JORNADA_YA_COMPLETADA: 409,
                SALIDA_DEMASIADO_PRONTO: 409,
                QR_INVALIDO: 400,
                UBICACION_INVALIDA: 400,
                UBICACION_IMPRECISA: 400,
                DATOS_INCOMPLETOS: 400
            };
            return res.status(statusPorError[resultado.codigoError] || 400).json({
                valido: false,
                error: resultado.mensaje,
                codigoError: resultado.codigoError,
                distancia: resultado.distanciaMetros,
                radioPermitido: resultado.radioPermitidoMetros
            });
        }

        return res.status(200).json({ valido: true, mensaje: resultado.mensaje, tipo: resultado.tipoRegistro, registro: resultado.detalle });
    } catch (error) {
        console.error('Error al registrar asistencia:', error.message);
        return res.status(500).json({ valido: false, error: 'Ocurrió un error interno al procesar la asistencia.' });
    }
};

exports.obtenerEstadoBrigadista = async (req, res) => {
    try {
        const estado = await asistenciaService.obtenerEstadoActual(req.usuario.matricula);
        return res.status(estado.encontrado ? 200 : 404).json(estado);
    } catch (error) {
        console.error('Error al consultar el estado de asistencia:', error.message);
        return res.status(500).json({ error: 'No fue posible consultar el estado de la jornada.' });
    }
};

exports.obtenerHistorial = async (req, res) => {
    try {
        const limiteSolicitado = Number.parseInt(req.query.limite, 10);
        const limite = Number.isInteger(limiteSolicitado) ? Math.min(Math.max(limiteSolicitado, 1), 200) : 50;
        const registros = await asistenciaService.obtenerHistorialRegistros(limite);
        return res.status(200).json(registros);
    } catch (error) {
        console.error('Error al obtener historial:', error.message);
        return res.status(500).json({ error: 'No fue posible obtener el historial de asistencias.' });
    }
};

exports.obtenerHistorialPropio = async (req, res) => {
    try {
        const registros = await asistenciaService.obtenerHistorialPorMatricula(req.usuario.matricula, 100);
        return res.status(200).json(registros);
    } catch (error) {
        console.error('Error al consultar el historial personal:', error.message);
        return res.status(500).json({ error: 'No fue posible consultar su historial de asistencia.' });
    }
};

exports.listarBrigadistas = async (req, res) => {
    try {
        const brigadistas = await BrigadistaRepo.obtenerTodos();
        return res.status(200).json(brigadistas);
    } catch (error) {
        console.error('Error al listar brigadistas:', error.message);
        return res.status(500).json({ error: 'No fue posible consultar el padrón de brigadistas.' });
    }
};
