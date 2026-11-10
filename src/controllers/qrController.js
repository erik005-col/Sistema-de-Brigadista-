const qrService = require('../services/qrService');

exports.obtenerQrOficial = async (req, res) => {
    try {
        const qr = await qrService.obtenerCodigoOficial();
        return res.status(200).json({
            exito: true,
            datos: qr
        });
    } catch (error) {
        return res.status(500).json({
            exito: false,
            mensaje: 'Error al consultar la configuración del código QR oficial.',
            error: error.message
        });
    }
};

exports.renovarQr = async (req, res) => {
    try {
        const { descripcion } = req.body;
        const nuevoQr = await qrService.renovarCodigoEstacion(descripcion);
        return res.status(200).json({
            exito: true,
            mensaje: 'Código QR de estación renovado correctamente.',
            datos: nuevoQr
        });
    } catch (error) {
        return res.status(500).json({
            exito: false,
            mensaje: 'Error al renovar el código QR de estación.',
            error: error.message
        });
    }
};

exports.validarQr = async (req, res) => {
    try {
        const { codigo } = req.body;
        const resultado = await qrService.validarCodigoQr(codigo);
        return res.status(resultado.valido ? 200 : 400).json(resultado);
    } catch (error) {
        return res.status(500).json({
            valido: false,
            mensaje: 'Error al validar el código QR.',
            error: error.message
        });
    }
};
