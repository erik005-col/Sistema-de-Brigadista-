const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const directorioTemporal = fs.mkdtempSync(path.join(os.tmpdir(), 'sigeb-pruebas-'));
process.env.SIGEB_DATA_DIR = directorioTemporal;
delete process.env.MONGO_URI;

const codigoInicial = `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`;
const brigadistas = [
    { matricula: 'BRIG-001', nombreCompleto: 'Brigadista de Prueba', horasRequeridas: 480, horasAcumuladas: 0, estatus: 'ACTIVO' },
    { matricula: 'BRIG-002', nombreCompleto: 'Segundo Brigadista', horasRequeridas: 480, horasAcumuladas: 0, estatus: 'ACTIVO' },
    { matricula: 'BRIG-003', nombreCompleto: 'Brigadista Inactivo', horasRequeridas: 480, horasAcumuladas: 0, estatus: 'INACTIVO' }
];

fs.writeFileSync(path.join(directorioTemporal, 'brigadistas.json'), JSON.stringify(brigadistas, null, 2));
fs.writeFileSync(path.join(directorioTemporal, 'codigos_qr.json'), JSON.stringify([{
    codigo: codigoInicial,
    estacion: 'Estación de prueba',
    descripcion: 'QR exclusivo para pruebas automatizadas',
    vigente: true,
    latitudReferencia: 25.7904,
    longitudReferencia: -108.9958,
    radioPermitidoMetros: 300,
    fechaEmision: new Date().toISOString(),
    fechaExpiracion: null
}], null, 2));
fs.writeFileSync(path.join(directorioTemporal, 'asistencias.json'), '[]');

const qrService = require('../src/services/qrService');
const asistenciaService = require('../src/services/asistenciaService');
const { validarUbicacion, calcularDistanciaHaversine } = require('../src/utils/geoUtils');
const { obtenerFechaActualSinaloa, obtenerHoraActualSinaloa } = require('../src/utils/timeZone');
const { hashPassword, verifyPassword } = require('../src/utils/passwordUtils');

let aprobadas = 0;
let ejecutadas = 0;

async function prueba(descripcion, ejecutar) {
    ejecutadas += 1;
    try {
        await ejecutar();
        aprobadas += 1;
        console.log(`[PASS] ${ejecutadas}. ${descripcion}`);
    } catch (error) {
        console.error(`[FAIL] ${ejecutadas}. ${descripcion}: ${error.message}`);
    }
}

async function ejecutarPruebas() {
    console.log('--- PRUEBAS AUTOMATIZADAS SIGEB: ENTORNO AISLADO ---');

    await prueba('Fecha y hora se generan en formato institucional de Sinaloa', async () => {
        assert.match(obtenerFechaActualSinaloa(), /^\d{4}-\d{2}-\d{2}$/);
        assert.match(obtenerHoraActualSinaloa(), /^\d{2}:\d{2}:\d{2}$/);
    });

    await prueba('Coordenadas válidas dentro del radio permitido', async () => {
        const resultado = validarUbicacion(25.7904, -108.9958);
        assert.equal(resultado.valida, true);
        assert.equal(resultado.distanciaMetros, 0);
    });

    await prueba('Coordenadas fuera del radio permitido son rechazadas', async () => {
        const resultado = validarUbicacion(25.85, -108.9958);
        assert.equal(resultado.valida, false);
        assert.ok(resultado.distanciaMetros > 300);
    });

    await prueba('Coordenadas inválidas no se interpretan como ubicación válida', async () => {
        assert.equal(calcularDistanciaHaversine('texto', 0, 0, 0), null);
        assert.equal(validarUbicacion(100, -108.9).coordenadasValidas, false);
    });

    await prueba('QR registrado y vigente es aceptado', async () => {
        const resultado = await qrService.validarCodigoQr(codigoInicial);
        assert.equal(resultado.valido, true);
    });

    await prueba('QR desconocido es rechazado', async () => {
        const resultado = await qrService.validarCodigoQr('QR_NO_REGISTRADO');
        assert.equal(resultado.valido, false);
    });

    await prueba('QR expirado es rechazado', async () => {
        const expirado = await qrService.renovarCodigoEstacion('QR de prueba con expiración');
        const { CodigoQRRepo } = require('../src/models/dataStore');
        await CodigoQRRepo.crearOActualizar({
            codigo: `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`,
            estacion: 'Estación de prueba',
            descripcion: 'Código expirado de prueba',
            latitudReferencia: 25.7904,
            longitudReferencia: -108.9958,
            radioPermitidoMetros: 300,
            fechaExpiracion: new Date(Date.now() - 60000).toISOString()
        });
        const lista = JSON.parse(fs.readFileSync(path.join(directorioTemporal, 'codigos_qr.json'), 'utf8'));
        const qrExpirado = lista.find(item => item.vigente);
        const resultado = await qrService.validarCodigoQr(qrExpirado.codigo);
        assert.equal(resultado.valido, false);
        assert.match(resultado.mensaje, /expirado/i);
        assert.ok(expirado.codigo);
    });

    await prueba('La renovación desactiva el código anterior y genera uno nuevo', async () => {
        const { CodigoQRRepo } = require('../src/models/dataStore');
        const nuevo = await qrService.renovarCodigoEstacion('Renovación de prueba');
        assert.match(nuevo.codigo, /^SIGEB-QR-V1\./);
        assert.equal((await qrService.validarCodigoQr(nuevo.codigo)).valido, true);
        assert.equal((await CodigoQRRepo.buscarPorCodigo(codigoInicial)).vigente, false);
    });

    await prueba('La desactivación invalida el QR vigente', async () => {
        const qr = await qrService.obtenerCodigoOficial();
        assert.ok(qr);
        await qrService.desactivarCodigoEstacion();
        assert.equal(await qrService.obtenerCodigoOficial(), null);
        assert.equal((await qrService.validarCodigoQr(qr.codigo)).valido, false);
    });

    await prueba('La renovación posterior a desactivar restablece un QR vigente', async () => {
        const nuevo = await qrService.renovarCodigoEstacion('QR activo de prueba');
        assert.equal((await qrService.validarCodigoQr(nuevo.codigo)).valido, true);
    });

    await prueba('Matrícula inexistente no puede registrar asistencia', async () => {
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'NO-EXISTE', codigoQr: codigoInicial, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.codigoError, 'BRIGADISTA_NO_ENCONTRADO');
    });

    await prueba('Brigadista inactivo no puede registrar asistencia', async () => {
        const qr = await qrService.obtenerCodigoOficial();
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-003', codigoQr: qr.codigo, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.codigoError, 'BRIGADISTA_INACTIVO');
    });

    let qrActivo;
    await prueba('Entrada válida se registra con fecha, hora, QR y ubicación del servidor', async () => {
        qrActivo = await qrService.obtenerCodigoOficial();
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-001', codigoQr: qrActivo.codigo, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.exito, true);
        assert.equal(resultado.tipoRegistro, 'ENTRADA');
        const lista = JSON.parse(fs.readFileSync(path.join(directorioTemporal, 'asistencias.json'), 'utf8'));
        assert.ok(lista[0].fechaHoraEntrada);
        assert.equal(lista[0].estadoJornada, 'ABIERTA');
    });

    await prueba('El escaneo inmediato no se convierte accidentalmente en salida', async () => {
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-001', codigoQr: qrActivo.codigo, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.codigoError, 'SALIDA_DEMASIADO_PRONTO');
    });

    await prueba('La salida válida cierra la jornada y recalcula las horas acumuladas', async () => {
        const archivo = path.join(directorioTemporal, 'asistencias.json');
        const lista = JSON.parse(fs.readFileSync(archivo, 'utf8'));
        const entrada = new Date(Date.now() - 2 * 60 * 1000);
        lista[0].fechaHoraEntrada = entrada.toISOString();
        fs.writeFileSync(archivo, JSON.stringify(lista, null, 2));

        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-001', codigoQr: qrActivo.codigo, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.exito, true);
        assert.equal(resultado.tipoRegistro, 'SALIDA');
        assert.equal(resultado.detalle.estadoJornada, 'COMPLETADA');
        assert.ok(resultado.detalle.horasAcumuladasTotales > 0);
    });

    await prueba('No se permite abrir una segunda jornada el mismo día después de completar una', async () => {
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-001', codigoQr: qrActivo.codigo, latitud: 25.7904, longitud: -108.9958
        });
        assert.equal(resultado.codigoError, 'JORNADA_YA_COMPLETADA');
    });

    await prueba('Ubicación fuera del radio impide el registro', async () => {
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-002', codigoQr: qrActivo.codigo, latitud: 24.8, longitud: -107.4
        });
        assert.equal(resultado.codigoError, 'UBICACION_FUERA_DE_RANGO');
    });

    await prueba('Dos solicitudes simultáneas no generan dos entradas', async () => {
        const solicitudes = [1, 2].map(() => asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-002', codigoQr: qrActivo.codigo, latitud: 25.7904, longitud: -108.9958
        }));
        const resultados = await Promise.all(solicitudes);
        assert.equal(resultados.filter(resultado => resultado.exito).length, 1);
        assert.equal(resultados.filter(resultado => resultado.codigoError === 'SOLICITUD_DUPLICADA').length, 1);
    });

    await prueba('El historial personal solo devuelve registros de la matrícula consultada', async () => {
        const propio = await asistenciaService.obtenerHistorialPorMatricula('BRIG-001');
        assert.ok(propio.length > 0);
        assert.ok(propio.every(registro => registro.matricula === 'BRIG-001'));
    });

    await prueba('API protegida rechaza una solicitud sin sesión', async () => {
        const { requerirAutenticacion } = require('../src/middlewares/authMiddleware');
        const middleware = requerirAutenticacion(['BRIGADISTA']);
        const req = { headers: {}, query: {}, originalUrl: '/api/asistencia/registro' };
        let status = 200;
        let body;
        const res = { status(value) { status = value; return this; }, json(value) { body = value; return this; } };
        let continuo = false;
        middleware(req, res, () => { continuo = true; });
        assert.equal(status, 401);
        assert.equal(continuo, false);
        assert.equal(body.exito, false);
    });

    await prueba('API protegida rechaza un rol que no tiene autorización', async () => {
        const { generarToken, requerirAutenticacion } = require('../src/middlewares/authMiddleware');
        const token = generarToken({ id: 'asesora-test', nombreCompleto: 'Asesora de prueba', rol: 'ASESORA', activo: true });
        const middleware = requerirAutenticacion(['BRIGADISTA']);
        const req = { headers: { cookie: `sigeb_token=${encodeURIComponent(token)}` }, query: {}, originalUrl: '/api/asistencia/registro' };
        let status = 200;
        const res = { status(value) { status = value; return this; }, json() { return this; } };
        let continuo = false;
        middleware(req, res, () => { continuo = true; });
        assert.equal(status, 403);
        assert.equal(continuo, false);
    });

    await prueba('Sesión autenticada no expone campos privados del usuario', async () => {
        const { generarToken, obtenerUsuarioPorToken } = require('../src/middlewares/authMiddleware');
        const token = generarToken({ id: 'brig-test', nombreCompleto: 'Brigadista de prueba', rol: 'BRIGADISTA', matricula: 'BRIG-001', password: 'no-debe-exponerse', activo: true });
        const usuario = obtenerUsuarioPorToken(token);
        assert.equal(usuario.matricula, 'BRIG-001');
        assert.equal(Object.hasOwn(usuario, 'password'), false);
    });

    await prueba('Hash de contraseña verifica el valor original sin almacenarlo en texto plano', async () => {
        const hash = await hashPassword('ClaveSeguraDePrueba2026');
        assert.match(hash, /^scrypt\$/);
        assert.equal(await verifyPassword('ClaveSeguraDePrueba2026', hash), true);
        assert.equal(await verifyPassword('OtraClaveIncorrecta', hash), false);
    });

    await prueba('Ubicación con precisión deficiente (>150 m) es rechazada aunque esté dentro del radio', async () => {
        const qr = await qrService.obtenerCodigoOficial();
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-002', codigoQr: qr.codigo, latitud: 25.7904, longitud: -108.9958, precision: 800
        });
        assert.equal(resultado.exito, false);
        assert.equal(resultado.codigoError, 'UBICACION_IMPRECISA');
    });

    await prueba('Precisión no numérica es rechazada como ubicación inválida', async () => {
        const qr = await qrService.obtenerCodigoOficial();
        const resultado = await asistenciaService.procesarRegistroAsistencia({
            matricula: 'BRIG-002', codigoQr: qr.codigo, latitud: 25.7904, longitud: -108.9958, precision: 'abc'
        });
        assert.equal(resultado.exito, false);
        assert.equal(resultado.codigoError, 'UBICACION_INVALIDA');
    });

    await prueba('La asesora puede configurar la ubicación y el radio de la estación', async () => {
        const resultado = await qrService.configurarUbicacionEstacion({ latitud: 25.80, longitud: -109.00, radioMetros: 120 });
        assert.equal(resultado.exito, true);
        const validacion = await qrService.validarCodigoQr((await qrService.obtenerCodigoOficial()).codigo);
        assert.equal(validacion.latitud, 25.80);
        assert.equal(validacion.longitud, -109.00);
        assert.equal(validacion.radioMetros, 120);
    });

    await prueba('Configuración de ubicación rechaza coordenadas o radios inválidos', async () => {
        assert.equal((await qrService.configurarUbicacionEstacion({ latitud: 200, longitud: -109, radioMetros: 100 })).exito, false);
        assert.equal((await qrService.configurarUbicacionEstacion({ latitud: 25.8, longitud: -109, radioMetros: 5 })).exito, false);
        assert.equal((await qrService.configurarUbicacionEstacion({ latitud: 25.8, longitud: -109, radioMetros: 99999 })).exito, false);
    });

    await prueba('Renovar el QR conserva la ubicación configurada de la estación', async () => {
        await qrService.configurarUbicacionEstacion({ latitud: 25.81, longitud: -109.01, radioMetros: 150 });
        const nuevo = await qrService.renovarCodigoEstacion('Renovación con ubicación conservada');
        assert.equal(nuevo.latitudReferencia, 25.81);
        assert.equal(nuevo.longitudReferencia, -109.01);
        assert.equal(nuevo.radioPermitidoMetros, 150);
    });

    console.log(`--- RESULTADO: ${aprobadas}/${ejecutadas} PRUEBAS APROBADAS ---`);
    fs.rmSync(directorioTemporal, { recursive: true, force: true });
    if (aprobadas !== ejecutadas) process.exitCode = 1;
}

ejecutarPruebas().catch(error => {
    console.error('Error fatal en las pruebas:', error);
    fs.rmSync(directorioTemporal, { recursive: true, force: true });
    process.exitCode = 1;
});
