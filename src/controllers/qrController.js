const qrService = require('../services/qrService');

exports.generarTokenDinamico = async (req, res) => {
    try {
        const resultado = await qrService.generarTokenDinamico();
        if (!resultado) return res.status(503).json({ exito: false, mensaje: 'El punto de registro no está configurado.' });
        return res.status(200).json({ exito: true, ...resultado });
    } catch (error) {
        console.error('Error al generar QR temporal:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible actualizar el código de registro.' });
    }
};

exports.obtenerQrOficial = async (req, res) => {
    try {
        const qr = await qrService.obtenerCodigoOficial();
        if (!qr) return res.status(404).json({ exito: false, mensaje: 'No existe un código QR activo. Genere uno nuevo desde la administración.' });
        return res.status(200).json({ exito: true, datos: qr });
    } catch (error) {
        console.error('Error al consultar el QR:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible consultar el código QR.' });
    }
};

exports.renovarQr = async (req, res) => {
    try {
        const descripcion = typeof req.body.descripcion === 'string' ? req.body.descripcion.trim().slice(0, 250) : '';
        const nuevoQr = await qrService.renovarCodigoEstacion(descripcion);
        return res.status(201).json({ exito: true, mensaje: 'Código QR renovado correctamente.', datos: nuevoQr });
    } catch (error) {
        console.error('Error al renovar el QR:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible renovar el código QR.' });
    }
};

exports.configurarUbicacion = async (req, res) => {
    try {
        const { latitud, longitud, radioMetros } = req.body || {};
        const resultado = await qrService.configurarUbicacionEstacion({ latitud, longitud, radioMetros });
        if (!resultado.exito) return res.status(400).json({ exito: false, mensaje: resultado.mensaje });
        return res.status(200).json({ exito: true, mensaje: 'Ubicación de la estación guardada correctamente.', datos: resultado.datos });
    } catch (error) {
        console.error('Error al guardar la ubicación de la estación:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible guardar la ubicación de la estación.' });
    }
};

exports.validarQr = async (req, res) => {
    try {
        const resultado = await qrService.validarCodigoQr(req.body.codigo);
        return res.status(resultado.valido ? 200 : 400).json(resultado);
    } catch (error) {
        console.error('Error al validar el QR:', error.message);
        return res.status(500).json({ valido: false, mensaje: 'No fue posible validar el código QR.' });
    }
};

exports.desactivarQr = async (req, res) => {
    try {
        const cantidad = await qrService.desactivarCodigoEstacion();
        return res.status(200).json({ exito: true, mensaje: 'El código QR activo fue desactivado.', cantidad });
    } catch (error) {
        console.error('Error al desactivar el QR:', error.message);
        return res.status(500).json({ exito: false, mensaje: 'No fue posible desactivar el código QR.' });
    }
};
