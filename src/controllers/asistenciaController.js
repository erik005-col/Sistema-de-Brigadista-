const asistenciaService = require('../services/asistenciaService');
const { BrigadistaRepo } = require('../models/dataStore');

exports.registrarAsistencia = async (req, res) => {
    try {
        const { matricula, codigoQr, latitud, longitud } = req.body;

        if (!matricula || !codigoQr || latitud === undefined || longitud === undefined) {
            return res.status(400).json({
                valido: false,
                error: 'Información incompleta. Se requiere matrícula, código QR y señal de ubicación GPS.'
            });
        }

        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula,
            codigoQr,
            latitud,
            longitud
        });

        if (!resultado.exito) {
            let status = 400;
            if (resultado.codigoError === 'UBICACION_FUERA_DE_RANGO' || resultado.codigoError === 'BRIGADISTA_INACTIVO') {
                status = 403;
            } else if (resultado.codigoError === 'BRIGADISTA_NO_ENCONTRADO') {
                status = 404;
            }
            return res.status(status).json({
                valido: false,
                error: resultado.mensaje,
                codigoError: resultado.codigoError,
                distancia: resultado.distanciaMetros,
                radioPermitido: resultado.radioPermitidoMetros
            });
        }

        return res.status(200).json({
            valido: true,
            mensaje: resultado.mensaje,
            tipo: resultado.tipoRegistro,
            registro: resultado.detalle
        });
    } catch (error) {
        return res.status(500).json({
            valido: false,
            error: 'Ocurrió un error interno en el servidor al procesar el registro de asistencia.',
            detalle: error.message
        });
    }
};

exports.obtenerEstadoBrigadista = async (req, res) => {
    try {
        const { matricula } = req.params;
        const estado = await asistenciaService.obtenerEstadoActual(matricula);
        return res.status(estado.encontrado ? 200 : 404).json(estado);
    } catch (error) {
        return res.status(500).json({
            error: 'Error al consultar el estado de la jornada del brigadista.',
            detalle: error.message
        });
    }
};

exports.obtenerHistorial = async (req, res) => {
    try {
        const limite = parseInt(req.query.limite, 10) || 50;
        const registros = await asistenciaService.obtenerHistorialRegistros(limite);
        return res.status(200).json(registros);
    } catch (error) {
        return res.status(500).json({
            error: 'Error al obtener el historial de asistencias.',
            detalle: error.message
        });
    }
};

exports.listarBrigadistas = async (req, res) => {
    try {
        const brigadistas = await BrigadistaRepo.obtenerTodos();
        return res.status(200).json(brigadistas);
    } catch (error) {
        return res.status(500).json({
            error: 'Error al listar brigadistas.',
            detalle: error.message
        });
    }
};
