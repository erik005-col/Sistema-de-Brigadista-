const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { hashPassword } = require('../src/utils/passwordUtils');

function obtenerPuertoDisponible() {
    return new Promise((resolve, reject) => {
        const servidor = net.createServer();
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', () => {
            const puerto = servidor.address().port;
            servidor.close(error => error ? reject(error) : resolve(puerto));
        });
    });
}

async function esperarServidor(baseUrl, proceso) {
    for (let intento = 0; intento < 240; intento += 1) {
        if (proceso.exitCode !== null) throw new Error('El servidor terminó antes de estar disponible.');
        try {
            const respuesta = await fetch(`${baseUrl}/health`);
            if (respuesta.ok) return;
        } catch {}
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error('El servidor no respondió dentro del tiempo esperado.');
}

async function esperarPuerto(baseUrl, proceso) {
    for (let intento = 0; intento < 240; intento += 1) {
        if (proceso.exitCode !== null) throw new Error('El servidor de producción terminó antes de estar disponible.');
        try { return await fetch(`${baseUrl}/health`); } catch {}
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error('El servidor de producción no abrió el puerto esperado.');
}

async function ejecutar() {
    const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'sigeb-http-'));
    const datosDir = path.join(temporal, 'data');
    fs.mkdirSync(datosDir);
    const puerto = await obtenerPuertoDisponible();
    const baseUrl = `http://127.0.0.1:${puerto}`;
    const passwordBrigadista = 'ClaveBrigadistaPrueba2026';
    const passwordAsesora = 'ClaveAsesoraPrueba2026';
    const codigoQr = `SIGEB-QR-V1.${crypto.randomBytes(24).toString('base64url')}`;

    const usuarios = [
        {
            id: 'brig-test', identificador: 'BRIG-TEST', matricula: 'BRIG-TEST',
            nombreCompleto: 'Brigadista de Integración', correo: 'brigadista@test.local',
            rol: 'BRIGADISTA', activo: true, password: await hashPassword(passwordBrigadista)
        },
        {
            id: 'asesora-test', identificador: 'asesora@test.local', correo: 'asesora@test.local',
            nombreCompleto: 'Asesora de Integración', rol: 'ASESORA', activo: true,
            password: await hashPassword(passwordAsesora)
        }
    ];
    fs.writeFileSync(path.join(temporal, 'usuarios.json'), JSON.stringify(usuarios, null, 2));
    fs.writeFileSync(path.join(datosDir, 'usuarios.json'), JSON.stringify(usuarios, null, 2));
    fs.writeFileSync(path.join(datosDir, 'brigadistas.json'), JSON.stringify([
        { matricula: 'BRIG-TEST', nombreCompleto: 'Brigadista de Integración', horasRequeridas: 480, horasAcumuladas: 0, estatus: 'ACTIVO' },
        { matricula: 'BRIG-OTRO', nombreCompleto: 'Otro Brigadista', horasRequeridas: 480, horasAcumuladas: 0, estatus: 'ACTIVO' }
    ], null, 2));
    fs.writeFileSync(path.join(datosDir, 'codigos_qr.json'), JSON.stringify([{
        codigo: codigoQr, estacion: 'Estación de integración', descripcion: 'QR de pruebas', vigente: true,
        latitudReferencia: 25.7904, longitudReferencia: -108.9958, radioPermitidoMetros: 300,
        fechaEmision: new Date().toISOString(), fechaExpiracion: null
    }], null, 2));
    fs.writeFileSync(path.join(datosDir, 'asistencias.json'), '[]');

    let procesoProduccion = null;
    const proceso = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: {
            ...process.env,
            NODE_ENV: 'development',
            PORT: String(puerto),
            MONGO_URI: '',
            RENDER: '',
            SIGEB_REQUIRE_MONGO: 'false',
            SIGEB_DATA_DIR: datosDir,
            SIGEB_USERS_FILE: path.join(temporal, 'usuarios.json'),
            SIGEB_USERS_JSON: ''
        },
        stdio: ['ignore', 'pipe', 'pipe']
    });
    let salida = '';
    proceso.stdout.on('data', chunk => { salida += chunk.toString(); });
    proceso.stderr.on('data', chunk => { salida += chunk.toString(); });

    const verificar = async (descripcion, ejecutarPrueba) => {
        await ejecutarPrueba();
        console.log(`[PASS] ${descripcion}`);
    };

    try {
        await esperarServidor(baseUrl, proceso);
        await verificar('Servidor HTTP inicia y publica health check', async () => {
            const respuesta = await fetch(`${baseUrl}/health`);
            assert.equal(respuesta.status, 200);
        });

        let respuesta = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario: 'BRIG-TEST', password: passwordBrigadista })
        });
        const loginBrigadista = await respuesta.json();
        const cookieBrigadista = respuesta.headers.get('set-cookie');
        await verificar('Inicio de sesión establece cookie HttpOnly sin devolver el token al JavaScript', async () => {
            assert.equal(respuesta.status, 200);
            assert.equal(loginBrigadista.exito, true);
            assert.equal(Object.hasOwn(loginBrigadista, 'token'), false);
            assert.match(cookieBrigadista, /HttpOnly/i);
        });
        const cookieBrig = cookieBrigadista.split(';')[0];
	

        await verificar('Brigadista puede consultar sus propias faltas', async () => {
            const respuestaFaltas = await fetch(`${baseUrl}/api/faltas/me`, {
                headers: { Cookie: cookieBrig }
            });

            const faltas = await respuestaFaltas.json();

            assert.equal(respuestaFaltas.status, 200);
            assert.equal(faltas.length, 0);
        });

        await verificar('Brigadista no puede consultar todas las faltas', async () => {
            const respuestaFaltas = await fetch(`${baseUrl}/api/faltas`, {
                headers: { Cookie: cookieBrig }
            });

            assert.equal(respuestaFaltas.status, 403);
        });

        await verificar('Brigadista no puede registrar faltas', async () => {
            const respuestaFaltas = await fetch(`${baseUrl}/api/faltas`, {
                method: 'POST',
                headers: {
                    Cookie: cookieBrig,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    matricula: 'BRIG-TEST',
                    fecha: '2026-12-01',
                    tipo: 'JUSTIFICADA'
                })
            });

            assert.equal(respuestaFaltas.status, 403);
        });


        await verificar('Perfil autenticado no expone contraseña', async () => {
            const perfil = await fetch(`${baseUrl}/api/auth/perfil`, { headers: { Cookie: cookieBrig } });
            const datos = await perfil.json();
            assert.equal(perfil.status, 200);
            assert.equal(datos.usuario.rol, 'BRIGADISTA');
            assert.equal(Object.hasOwn(datos.usuario, 'password'), false);
        });

        await verificar('Estado de jornada se consulta desde la sesión y no desde una matrícula enviada por URL', async () => {
            const estado = await fetch(`${baseUrl}/api/asistencia/estado/me`, { headers: { Cookie: cookieBrig } });
            const datos = await estado.json();
            assert.equal(estado.status, 200);
            assert.equal(datos.matricula, 'BRIG-TEST');
        });

        respuesta = await fetch(`${baseUrl}/api/asistencia/registro`, {
            method: 'POST', headers: { Cookie: cookieBrig, 'Content-Type': 'application/json' },
            body: JSON.stringify({ matricula: 'BRIG-OTRO', codigoQr: codigoQr, latitud: 25.7904, longitud: -108.9958 })
        });
        const registro = await respuesta.json();
        await verificar('Registro de entrada utiliza la matrícula autenticada e ignora la matrícula del navegador', async () => {
            assert.equal(respuesta.status, 200);
            assert.equal(registro.valido, true);
            assert.equal(registro.tipo, 'ENTRADA');
            assert.equal(registro.registro.matricula, 'BRIG-TEST');
        });

        await verificar('Brigadista consulta únicamente su propio historial', async () => {
            const historial = await fetch(`${baseUrl}/api/asistencia/mi-historial`, { headers: { Cookie: cookieBrig } });
            const registros = await historial.json();
            assert.equal(historial.status, 200);
            assert.equal(registros.length, 1);
            assert.ok(registros.every(item => item.matricula === 'BRIG-TEST'));
        });

        await verificar('Brigadista no puede consultar el historial administrativo', async () => {
            const historial = await fetch(`${baseUrl}/api/asistencia/historial`, { headers: { Cookie: cookieBrig } });
            assert.equal(historial.status, 403);
        });

        await verificar('Brigadista no puede administrar códigos QR', async () => {
            const qr = await fetch(`${baseUrl}/api/qr/oficial`, { headers: { Cookie: cookieBrig } });
            assert.equal(qr.status, 403);
        });

        await verificar('Cierre de sesión invalida la cookie', async () => {
            const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieBrig } });
            assert.equal(logout.status, 200);
            const perfil = await fetch(`${baseUrl}/api/auth/perfil`, { headers: { Cookie: cookieBrig } });
            assert.equal(perfil.status, 401);
        });

        respuesta = await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario: 'asesora@test.local', password: passwordAsesora })
        });
        const cookieAsesora = respuesta.headers.get('set-cookie').split(';')[0];
        await verificar('Asesora puede consultar el historial administrativo', async () => {
            assert.equal(respuesta.status, 200);
            const historial = await fetch(`${baseUrl}/api/asistencia/historial`, { headers: { Cookie: cookieAsesora } });
            const registros = await historial.json();
            assert.equal(historial.status, 200);
            assert.equal(registros.length, 1);
        });

        await verificar('Asesora no puede registrar asistencia como brigadista', async () => {
            const intento = await fetch(`${baseUrl}/api/asistencia/registro`, {
                method: 'POST', headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigoQr, latitud: 25.7904, longitud: -108.9958 })
            });
            assert.equal(intento.status, 403);
        });

        await verificar('Asesora puede renovar el QR y el identificador anterior deja de ser válido', async () => {
            const renovar = await fetch(`${baseUrl}/api/qr/renovar`, {
                method: 'POST', headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({ descripcion: 'Renovación de integración' })
            });
            const datos = await renovar.json();
            assert.equal(renovar.status, 201);
            assert.match(datos.datos.codigo, /^SIGEB-QR-V1\./);
            const validarAnterior = await fetch(`${baseUrl}/api/qr/validar`, {
                method: 'POST', headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigo: codigoQr })
            });
            assert.equal(validarAnterior.status, 400);
        });

        await verificar('ABC Brigadistas: alta, edición, baja y reactivación funcionan correctamente', async () => {
            const alta = await fetch(`${baseUrl}/api/usuarios/brigadistas`, {
                method: 'POST',
                headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nombreCompleto: 'Prueba ABC Brigadista',
                    matricula: '20269999',
                    carrera: 'Ingeniería de Software',
                    password: 'ClavePruebaABC2026!'
                })
            });
            assert.equal(alta.status, 201);

            const editar = await fetch(`${baseUrl}/api/usuarios/brigadistas/20269999`, {
                method: 'PUT',
                headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    matricula: '20268888',
                    nombreCompleto: 'Prueba ABC Editado',
                    carrera: 'Sistemas Computacionales',
                    password: '1234'
                })
            });
            const datosEditar = await editar.json();
            assert.equal(editar.status, 200);
            assert.equal(datosEditar.usuario.nombreCompleto, 'Prueba ABC Editado');
            assert.equal(datosEditar.usuario.matricula, '20268888');

            const loginNuevaClave = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario: '20268888', password: '1234' })
            });
            assert.equal(loginNuevaClave.status, 200);

            const baja = await fetch(`${baseUrl}/api/usuarios/brigadistas/20268888/estado`, {
                method: 'PATCH',
                headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: false })
            });
            assert.equal(baja.status, 200);

            const loginBaja = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario: '20268888', password: '1234' })
            });
            assert.equal(loginBaja.status, 403);

            const reactivar = await fetch(`${baseUrl}/api/usuarios/brigadistas/20268888/estado`, {
                method: 'PATCH',
                headers: { Cookie: cookieAsesora, 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: true })
            });
            assert.equal(reactivar.status, 200);
        });

        await verificar('Discrepancia geográfica (3.5) se registra cuando un brigadista marca fuera de rango', async () => {
            const loginB = await fetch(`${baseUrl}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ usuario: 'BRIG-TEST', password: passwordBrigadista })
            });
            const cookieB = loginB.headers.get('set-cookie').split(';')[0];
            const qrOficial = await fetch(`${baseUrl}/api/qr/oficial`, { headers: { Cookie: cookieAsesora } });
            const qrJson = await qrOficial.json();
            const intentoFuera = await fetch(`${baseUrl}/api/asistencia/registro`, {
                method: 'POST',
                headers: { Cookie: cookieB, 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigoQr: qrJson.datos.codigo, latitud: 25.8500, longitud: -108.9958 })
            });
            assert.equal(intentoFuera.status, 403);

            const discResp = await fetch(`${baseUrl}/api/asistencia/discrepancias`, { headers: { Cookie: cookieAsesora } });
            const discrepancias = await discResp.json();
            assert.equal(discResp.status, 200);
            assert.ok(discrepancias.some(d => d.matricula === 'BRIG-TEST' && d.estado === 'PENDIENTE'));
        });

        const puertoProduccion = await obtenerPuertoDisponible();
        const urlProduccion = `http://127.0.0.1:${puertoProduccion}`;
        procesoProduccion = spawn(process.execPath, ['server.js'], {
            cwd: path.join(__dirname, '..'),
            env: {
                ...process.env,
                NODE_ENV: 'production',
                PORT: String(puertoProduccion),
                MONGO_URI: '',
                RENDER: '',
                SIGEB_REQUIRE_MONGO: 'true',
                SIGEB_DATA_DIR: datosDir,
                SIGEB_USERS_FILE: path.join(temporal, 'usuarios.json'),
            SIGEB_USERS_JSON: ''
            },
            stdio: ['ignore', 'pipe', 'pipe']
        });
        const healthProduccion = await esperarPuerto(urlProduccion, procesoProduccion);
        await verificar('Producción informa servicio degradado cuando MongoDB no está conectado', async () => {
            assert.equal(healthProduccion.status, 503);
            const datos = await healthProduccion.json();
            assert.equal(datos.baseDatos, 'desconectada');
        });
        await verificar('Producción bloquea los endpoints de asistencia si no hay persistencia', async () => {
            const registroBloqueado = await fetch(`${urlProduccion}/api/asistencia/registro`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ codigoQr, latitud: 25.7904, longitud: -108.9958 })
            });
            assert.equal(registroBloqueado.status, 503);
            const datos = await registroBloqueado.json();
            assert.equal(datos.codigoError, 'BASE_DATOS_NO_DISPONIBLE');
        });

        console.log('--- RESULTADO INTEGRACIÓN HTTP: 17/17 PRUEBAS APROBADAS ---');
    } finally {
        if (procesoProduccion) {
            procesoProduccion.kill('SIGTERM');
            await new Promise(resolve => setTimeout(resolve, 150));
            if (procesoProduccion.exitCode === null) procesoProduccion.kill('SIGKILL');
        }
        proceso.kill('SIGTERM');
        await new Promise(resolve => setTimeout(resolve, 200));
        if (proceso.exitCode === null) proceso.kill('SIGKILL');
        fs.rmSync(temporal, { recursive: true, force: true });
    }
}

ejecutar().catch(error => {
    console.error('Error en pruebas HTTP:', error.message);
    process.exitCode = 1;
});
