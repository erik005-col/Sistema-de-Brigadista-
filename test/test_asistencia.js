const { BrigadistaRepo, CodigoQRRepo, AsistenciaRepo } = require('../src/models/dataStore');
const qrService = require('../src/services/qrService');
const asistenciaService = require('../src/services/asistenciaService');
const { validarUbicacion } = require('../src/utils/geoUtils');
const { obtenerFechaActualSinaloa, obtenerHoraActualSinaloa } = require('../src/utils/timeZone');

async function ejecutarPruebas() {
    console.log('--- INICIO DE PRUEBAS AUTOMATIZADAS DE SIGEB ---');
    let pruebasPasadas = 0;
    let totalPruebas = 0;

    function assert(condicion, descripcion) {
        totalPruebas++;
        if (condicion) {
            console.log(`[PASS] Prueba ${totalPruebas}: ${descripcion}`);
            pruebasPasadas++;
        } else {
            console.error(`[FAIL] Prueba ${totalPruebas}: ${descripcion}`);
        }
    }

    // 1. Prueba de Zona Horaria Sinaloa
    const fecha = obtenerFechaActualSinaloa();
    const hora = obtenerHoraActualSinaloa();
    assert(typeof fecha === 'string' && fecha.length === 10, 'Obtención de fecha oficial en formato YYYY-MM-DD');
    assert(typeof hora === 'string' && hora.includes(':'), 'Obtención de hora oficial en formato HH:MM:SS');

    // 2. Prueba de validación de coordenadas (Haversine)
    const geoCerca = validarUbicacion(25.7904, -108.9958);
    assert(geoCerca.valida === true && geoCerca.distanciaMetros === 0, 'Coordenadas exactas en el Ejido dentro de rango (0m)');

    const geoLejos = validarUbicacion(25.8500, -108.9958);
    assert(geoLejos.valida === false && geoLejos.distanciaMetros > 300, `Coordenadas fuera de rango rechazadas (${geoLejos.distanciaMetros}m > 300m)`);

    // 3. Prueba de Código QR Oficial
    const qrOficial = await qrService.obtenerCodigoOficial();
    assert(qrOficial && qrOficial.codigo.includes('SIGEB-ESTACION'), 'Generación y consulta de Código QR Oficial de estación');

    const qrValido = await qrService.validarCodigoQr(qrOficial.codigo);
    assert(qrValido.valido === true, 'Validación exitosa de Código QR oficial vigente');

    const qrFalso = await qrService.validarCodigoQr('QR_NO_AUTORIZADO_999');
    assert(qrFalso.valido === false, 'Rechazo de Código QR no autorizado');

    // 4. Prueba de Brigadista Inexistente
    const resNoExiste = await asistenciaService.procesarRegistroAsistencia({
        matricula: 'MATRICULA_INEXISTENTE',
        codigoQr: qrOficial.codigo,
        latitud: 25.7904,
        longitud: -108.9958
    });
    assert(resNoExiste.exito === false && resNoExiste.codigoError === 'BRIGADISTA_NO_ENCONTRADO', 'Rechazo de matrícula no registrada');

    // 5. Prueba de Registro de ENTRADA (Matrícula Erik Ortiz Leal: 20261234)
    const resEntrada = await asistenciaService.procesarRegistroAsistencia({
        matricula: '20261234',
        codigoQr: qrOficial.codigo,
        latitud: 25.7904,
        longitud: -108.9958
    });
    assert(resEntrada.exito === true && (resEntrada.tipoRegistro === 'ENTRADA' || resEntrada.tipoRegistro === 'SALIDA'), 'Procesamiento exitoso de marcaje en el servidor');

    // 6. Prueba de Consulta de Estado de Jornada
    const estadoJornada = await asistenciaService.obtenerEstadoActual('20261234');
    assert(estadoJornada.encontrado === true && estadoJornada.nombreCompleto === 'Erik Ortiz Leal', 'Consulta de estado de jornada para Erik Ortiz Leal');

    // 7. Prueba de Rechazo por Ubicación fuera de rango (usando matrícula 20261001)
    const resUbicacionInvalida = await asistenciaService.procesarRegistroAsistencia({
        matricula: '20261001',
        codigoQr: qrOficial.codigo,
        latitud: 24.8000,
        longitud: -107.4000
    });
    assert(resUbicacionInvalida.exito === false && resUbicacionInvalida.codigoError === 'UBICACION_FUERA_DE_RANGO', 'Rechazo de marcaje cuando el brigadista está fuera del área del Ejido');

    console.log(`--- RESUMEN: ${pruebasPasadas}/${totalPruebas} PRUEBAS EXITOSAS ---`);
}

ejecutarPruebas().catch(err => {
    console.error('Error fatal durante la ejecución de pruebas:', err);
});
