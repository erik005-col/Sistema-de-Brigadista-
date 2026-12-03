
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Crear un directorio temporal para no modificar los datos reales.
const directorioTemporal = fs.mkdtempSync(
    path.join(os.tmpdir(), 'sigeb-faltas-')
);

process.env.SIGEB_DATA_DIR = directorioTemporal;
delete process.env.MONGO_URI;

const faltasService = require('../src/services/faltasService');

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
    console.log('--- PRUEBAS AUTOMATIZADAS SIGEB: MODULO DE FALTAS ---');

    await prueba('Rechaza campos obligatorios vacíos', async () => {
        const resultado = await faltasService.registrarFalta({});
        assert.equal(resultado.exito, false);
    });

    await prueba('Rechaza una matrícula vacía', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: '   ',
            fecha: '2026-12-01',
            tipo: 'JUSTIFICADA'
        });

        assert.equal(resultado.exito, false);
    });

    await prueba('Rechaza tipos de falta no permitidos', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'BRIG-001',
            fecha: '2026-12-01',
            tipo: 'INJUSTIFICADA'
        });

        assert.equal(resultado.exito, false);
    });

    await prueba('Rechaza fechas con formato incorrecto', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'BRIG-001',
            fecha: '01-12-2026',
            tipo: 'JUSTIFICADA'
        });

        assert.equal(resultado.exito, false);
    });

    await prueba('Rechaza fechas inexistentes en el calendario', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'BRIG-001',
            fecha: '2026-02-30',
            tipo: 'JUSTIFICADA'
        });

        assert.equal(resultado.exito, false);
    });

    await prueba('Registra correctamente una falta', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'brig-001',
            fecha: '2026-12-01',
            tipo: 'JUSTIFICADA',
            motivo: '  Motivo de prueba  ',
            registradoPor: 'asesora@sigeb.test'
        });

        assert.equal(resultado.exito, true);
        assert.equal(resultado.falta.matricula, 'BRIG-001');
        assert.equal(resultado.falta.tipo, 'JUSTIFICADA');
        assert.equal(resultado.falta.motivo, 'Motivo de prueba');
    });

    await prueba('Evita duplicar una falta del mismo tipo, matrícula y fecha', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'BRIG-001',
            fecha: '2026-12-01',
            tipo: 'JUSTIFICADA'
        });

        assert.equal(resultado.exito, false);
        assert.match(resultado.mensaje, /Ya existe una falta/);
    });

    await prueba('Permite registrar otro tipo de falta en la misma fecha', async () => {
        const resultado = await faltasService.registrarFalta({
            matricula: 'BRIG-001',
            fecha: '2026-12-01',
            tipo: 'PERMISO'
        });

        assert.equal(resultado.exito, true);
    });

    await prueba('Consulta todas las faltas registradas', async () => {
        const lista = await faltasService.obtenerFaltas();

        assert.equal(lista.length, 2);
    });

    await prueba('Consulta únicamente las faltas de una matrícula', async () => {
        const lista = await faltasService.obtenerFaltasPropias('BRIG-001');

        assert.equal(lista.length, 2);
        assert.ok(lista.every(f => f.matricula === 'BRIG-001'));
    });

    await prueba('Brigadista justifica su falta y asesora la aprueba o rechaza con motivo', async () => {
        const reg = await faltasService.registrarFalta({
            matricula: 'BRIG-002',
            fecha: '2026-12-02',
            tipo: 'NO_JUSTIFICADA',
            registradoPor: 'asesora@sigeb.test'
        });
        assert.equal(reg.exito, true);

        const just = await faltasService.solicitarJustificacion(reg.falta.id, 'BRIG-002', {
            justificacion: 'Cita médica en el IMSS con receta adjunta.'
        });
        assert.equal(just.exito, true);
        assert.equal(just.falta.estadoJustificacion, 'EN_REVISION');

        const rechazoSinMotivo = await faltasService.revisarJustificacion(reg.falta.id, {
            aprobada: false,
            observacionRevision: ''
        });
        assert.equal(rechazoSinMotivo.exito, false);

        const aprobada = await faltasService.revisarJustificacion(reg.falta.id, {
            aprobada: true,
            revisadoPor: 'asesora@sigeb.test'
        });
        assert.equal(aprobada.exito, true);
        assert.equal(aprobada.falta.tipo, 'JUSTIFICADA');
        assert.equal(aprobada.falta.estadoJustificacion, 'APROBADA');
    });

    console.log(`--- RESULTADO: ${aprobadas}/${ejecutadas} PRUEBAS APROBADAS ---`);

    fs.rmSync(directorioTemporal, { recursive: true, force: true });

    if (aprobadas !== ejecutadas) {
        process.exitCode = 1;
    }
}

ejecutarPruebas().catch(error => {
    console.error('Error fatal en las pruebas:', error);
    fs.rmSync(directorioTemporal, { recursive: true, force: true });
    process.exitCode = 1;
});
