// ==========================================================================
// SIGEB - Módulo de Asistencia del Brigadista
// ==========================================================================

let html5QrScanner = null;
let escaneoBloqueado = false;
let matriculaActual = '';
let camaraTrasera = true;

document.addEventListener('DOMContentLoaded', async () => {
    iniciarRelojOficial();
    configurarSidebarMovil();
    configurarCierreSesion();
    const puedeRegistrar = await cargarDatosBrigadistaAutenticado();
    if (puedeRegistrar) {
        inicializarCamara();
        configurarControlesCamara();
    } else {
        const estadoCamara = document.getElementById('textoEstadoCamara');
        if (estadoCamara) estadoCamara.textContent = 'El registro está deshabilitado para esta cuenta.';
    }
});

// Reloj Oficial en Tiempo Real (Sinaloa)
function iniciarRelojOficial() {
    const contenedorReloj = document.getElementById('relojServidor');
    function actualizarHora() {
        if (!contenedorReloj) return;
        const ahora = new Date();
        const opciones = {
            timeZone: 'America/Mazatlan',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        };
        contenedorReloj.textContent = ahora.toLocaleTimeString('es-MX', opciones) + ' (Sinaloa)';
    }
    actualizarHora();
    setInterval(actualizarHora, 1000);
}

// Menú Móvil
function configurarSidebarMovil() {
    const btnToggle = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (btnToggle && sidebar) {
        btnToggle.addEventListener('click', () => sidebar.classList.toggle('abierta'));
        document.addEventListener('click', (e) => {
            if (sidebar.classList.contains('abierta') && !sidebar.contains(e.target) && !btnToggle.contains(e.target)) {
                sidebar.classList.remove('abierta');
            }
        });
    }
}

// Cierre de sesión
function configurarCierreSesion() {
    async function cerrar() {
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
        } catch (e) {}
        localStorage.removeItem('sigeb_usuario');
        window.location.href = '/login';
    }

    const btn1 = document.getElementById('btnCerrarSesionSidebar');
    const btn2 = document.getElementById('btnCerrarSesionTopbar');
    if (btn1) btn1.addEventListener('click', (e) => { e.preventDefault(); cerrar(); });
    if (btn2) btn2.addEventListener('click', (e) => { e.preventDefault(); cerrar(); });
}

// Cargar Datos del Brigadista Autenticado (Sin selector manual)
async function cargarDatosBrigadistaAutenticado() {
    try {
        const respuesta = await fetch('/api/auth/perfil');
        if (!respuesta.ok) {
            window.location.href = '/login';
            return false;
        }
        const datos = await respuesta.json();
        const usuario = datos.usuario;

        if (usuario.rol !== 'BRIGADISTA') {
            window.location.href = '/panel-asesora';
            return false;
        }

        matriculaActual = usuario.matricula;
        if (!matriculaActual) { window.location.href = '/login'; return false; }

        // Llenar datos de la ficha personal
        const iniciales = obtenerIniciales(usuario.nombreCompleto);
        document.getElementById('lblNombreCompleto').textContent = usuario.nombreCompleto;
        document.getElementById('lblMatriculaTexto').textContent = matriculaActual;
        document.getElementById('avatarPrincipal').textContent = iniciales;
        document.getElementById('sidebarAvatar').textContent = iniciales;
        document.getElementById('sidebarUserName').textContent = usuario.nombreCompleto;
        document.getElementById('lblEstatusBrigadista').textContent = 'Consultando estado';

        if (usuario.carrera) {
            document.getElementById('lblCarreraBrigadista').textContent = usuario.carrera;
        }

        // Consultar estado de jornada de este brigadista
        return await actualizarEstadoJornadaServidor();
    } catch (e) {
        console.error('Error al cargar perfil:', e);
        return false;
    }
}

function obtenerIniciales(nombre) {
    if (!nombre) return 'BG';
    const partes = nombre.trim().split(' ');
    if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

async function actualizarEstadoJornadaServidor() {
    try {
        const res = await fetch('/api/asistencia/estado/me');
        if (!res.ok) throw new Error('Error al consultar estado');
        const datos = await res.json();
        const etiquetaEstatus = document.getElementById('lblEstatusBrigadista');
        if (etiquetaEstatus) etiquetaEstatus.textContent = datos.estatus || 'Sin estado';
        if (datos.estatus !== 'ACTIVO') {
            const estadoCamara = document.getElementById('textoEstadoCamara');
            if (estadoCamara) estadoCamara.textContent = 'Cuenta inactiva: el registro de asistencia está deshabilitado.';
            return false;
        }

        const lblFecha = document.getElementById('lblFechaActual');
        if (lblFecha) lblFecha.textContent = datos.fecha;

        actualizarProgresoHoras(datos.horasAcumuladas || 0, datos.horasRequeridas || 480);

        const badgeEstado = document.getElementById('badgeEstadoJornada');
        const bannerAccion = document.getElementById('bannerProximoMarcaje');
        const tituloAccion = document.getElementById('lblTituloAccion');
        const detalleAccion = document.getElementById('lblDetalleAccion');
        if (!badgeEstado || !bannerAccion || !tituloAccion || !detalleAccion) return true;

        if (datos.estadoJornada === 'JORNADA_EN_CURSO') {
            badgeEstado.className = 'badge-jornada-estado estado-en-curso';
            badgeEstado.textContent = 'Jornada en curso';

            bannerAccion.className = 'banner-accion-actual banner-salida-pendiente';
            tituloAccion.textContent = 'Próximo marcaje: SALIDA';
            detalleAccion.textContent = `Entrada registrada hoy a las ${datos.jornadaAbierta.horaEntrada}. Al escanear el QR se registrará su salida y se sumarán sus horas de servicio.`;
        } else if (datos.estadoJornada === 'JORNADA_CONCLUIDA') {
            badgeEstado.className = 'badge-jornada-estado estado-concluida';
            badgeEstado.textContent = 'Jornada del día concluida';

            bannerAccion.className = 'banner-accion-actual banner-jornada-cerrada';
            tituloAccion.textContent = 'Jornada completada';
            detalleAccion.textContent = `Entrada: ${datos.ultimaJornadaCompletada.horaEntrada} | Salida: ${datos.ultimaJornadaCompletada.horaSalida} (${datos.ultimaJornadaCompletada.horasJornada} hrs trabajadas hoy).`;
        } else {
            badgeEstado.className = 'badge-jornada-estado estado-sin-jornada';
            badgeEstado.textContent = 'Sin jornada abierta hoy';

            bannerAccion.className = 'banner-accion-actual banner-entrada-pendiente';
            tituloAccion.textContent = 'Próximo marcaje: ENTRADA';
            detalleAccion.textContent = 'Alinee el código QR oficial de la estación frente a la cámara para iniciar su turno.';
        }
        return true;
    } catch (e) {
        console.error('Error al actualizar estado:', e);
        return false;
    }
}

function actualizarProgresoHoras(acumuladas, requeridas) {
    const porcentaje = Math.min(100, Math.round((acumuladas / requeridas) * 100));
    const restantes = Math.max(0, Math.round((requeridas - acumuladas) * 100) / 100);

    const lblTexto = document.getElementById('lblProgresoHorasTexto');
    const barra = document.getElementById('barraRellenoHoras');
    const lblPorc = document.getElementById('lblPorcentajeHoras');
    const lblRest = document.getElementById('lblHorasRestantes');

    if (lblTexto) lblTexto.textContent = `${acumuladas} / ${requeridas} horas`;
    if (barra) barra.style.width = `${porcentaje}%`;
    if (lblPorc) lblPorc.textContent = `${porcentaje}%`;
    if (lblRest) lblRest.textContent = `${restantes} horas`;
}

// Configuración de la Cámara
function configurarControlesCamara() {
    const btnReiniciar = document.getElementById('btnReiniciarCamara');
    if (btnReiniciar) {
        btnReiniciar.addEventListener('click', () => inicializarCamara());
    }

    const btnCambiar = document.getElementById('btnCambiarCamara');
    if (btnCambiar) {
        btnCambiar.addEventListener('click', () => {
            camaraTrasera = !camaraTrasera;
            inicializarCamara();
        });
    }
}

function inicializarCamara() {
    const contenedor = document.getElementById('lector-camara');
    const textoEstado = document.getElementById('textoEstadoCamara');
    if (!contenedor) return;

    if (html5QrScanner) {
        try { html5QrScanner.stop().catch(() => {}); } catch (e) {}
    }

    html5QrScanner = new Html5Qrcode('lector-camara');
    const modo = camaraTrasera ? { facingMode: 'environment' } : { facingMode: 'user' };
    const configuracion = { fps: 10, qrbox: { width: 220, height: 220 } };

    if (textoEstado) textoEstado.textContent = 'Iniciando cámara institucional...';

    html5QrScanner.start(
        modo,
        configuracion,
        alDetectarQR
    ).then(() => {
        if (textoEstado) textoEstado.textContent = 'Cámara activa y lista';
    }).catch(() => {
        html5QrScanner.start(
            { facingMode: camaraTrasera ? 'user' : 'environment' },
            configuracion,
            alDetectarQR
        ).then(() => {
            if (textoEstado) textoEstado.textContent = 'Cámara activa y lista';
        }).catch(() => {
            if (textoEstado) textoEstado.textContent = 'Cámara no accesible. Verifique permisos HTTPS.';
        });
    });
}

// Detección de Código QR
function alDetectarQR(codigoQRLeido) {
    if (escaneoBloqueado) return;
    escaneoBloqueado = true;

    const textoEstado = document.getElementById('textoEstadoCamara');
    if (textoEstado) textoEstado.textContent = 'Código detectado. Verificando satélites GPS...';

    const contRes = document.getElementById('contenedorResultado');
    if (contRes) {
        contRes.innerHTML = `
            <div class="recibo-marcaje-oficial recibo-exitoso">
                <div class="recibo-titulo">Validando marcaje institucional...</div>
                <div class="small">Verificando Código QR de estación y señal de satélites GPS.</div>
            </div>
        `;
    }

    if (!('geolocation' in navigator)) {
        mostrarResultadoUI({
            exito: false,
            mensaje: 'El navegador no soporta geolocalización GPS obligatoria.'
        });
        desbloquearCamara(3000);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (posicion) => {
            enviarMarcajeServidor(codigoQRLeido, posicion.coords.latitude, posicion.coords.longitude);
        },
        (errorGps) => {
            let mensaje = 'Permiso de ubicación denegado. Es obligatorio permitir la ubicación para validar la presencia en el Ejido.';
            if (errorGps.code === errorGps.POSITION_UNAVAILABLE) {
                mensaje = 'Señal GPS no disponible. Asegúrese de activar la ubicación precisa en su teléfono.';
            } else if (errorGps.code === errorGps.TIMEOUT) {
                mensaje = 'Tiempo de espera agotado al consultar satélites GPS.';
            }
            mostrarResultadoUI({ exito: false, mensaje });
            desbloquearCamara(4000);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
}

// Envío al Servidor
async function enviarMarcajeServidor(codigoQr, latitud, longitud) {
    try {
        const respuesta = await fetch('/api/asistencia/registro', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                codigoQr: codigoQr,
                latitud: latitud,
                longitud: longitud
            })
        });

        const datos = await respuesta.json();

        if (datos.valido) {
            mostrarResultadoUI({
                exito: true,
                tipo: datos.tipo,
                mensaje: datos.mensaje,
                registro: datos.registro
            });
            actualizarEstadoJornadaServidor();
        } else {
            mostrarResultadoUI({
                exito: false,
                mensaje: datos.error || 'No fue posible registrar la asistencia.',
                distancia: datos.distancia,
                radioPermitido: datos.radioPermitido
            });
        }
    } catch (err) {
        mostrarResultadoUI({
            exito: false,
            mensaje: 'Error de conexión con el servidor SIGEB.'
        });
    } finally {
        desbloquearCamara(4000);
    }
}

function mostrarResultadoUI(resultado) {
    const contenedor = document.getElementById('contenedorResultado');
    if (!contenedor) return;

    const recibo = document.createElement('div');
    recibo.className = `recibo-marcaje-oficial ${resultado.exito ? 'recibo-exitoso' : 'recibo-error'}`;

    const titulo = document.createElement('div');
    titulo.className = 'recibo-titulo';
    titulo.textContent = resultado.exito
        ? (resultado.tipo === 'ENTRADA' ? 'Registro de entrada confirmado' : 'Registro de salida confirmado')
        : 'Registro rechazado';
    recibo.appendChild(titulo);

    const mensaje = document.createElement('div');
    mensaje.className = 'small mb-2';
    mensaje.textContent = resultado.mensaje || 'No fue posible completar la operación.';
    recibo.appendChild(mensaje);

    if (resultado.exito && resultado.registro) {
        const registro = resultado.registro;
        const esEntrada = resultado.tipo === 'ENTRADA';
        agregarLineaRecibo(recibo, 'Brigadista:', registro.nombreCompleto);
        agregarLineaRecibo(recibo, 'Hora oficial registrada:', esEntrada ? registro.horaEntrada : registro.horaSalida);
        agregarLineaRecibo(recibo, 'Distancia a la estación:', `${registro.distanciaMetros} metros`);
        if (!esEntrada) {
            agregarLineaRecibo(recibo, 'Horas de la jornada:', `${Number(registro.horasJornada).toFixed(2)} h`);
            agregarLineaRecibo(recibo, 'Total acumulado:', `${Number(registro.horasAcumuladasTotales).toFixed(2)} / 480 h`);
        }
    } else if (resultado.distancia !== undefined && resultado.distancia !== null) {
        agregarLineaRecibo(recibo, 'Distancia detectada:', `${resultado.distancia} m (máximo ${resultado.radioPermitido} m)`);
    }

    contenedor.replaceChildren(recibo);
}

function agregarLineaRecibo(contenedor, etiqueta, valor) {
    const linea = document.createElement('div');
    linea.className = 'recibo-linea';
    const nombre = document.createElement('span');
    nombre.textContent = etiqueta;
    const contenido = document.createElement('strong');
    contenido.textContent = valor === undefined || valor === null ? '—' : String(valor);
    linea.append(nombre, contenido);
    contenedor.appendChild(linea);
}

function desbloquearCamara(ms) {
    setTimeout(() => {
        escaneoBloqueado = false;
        const textoEstado = document.getElementById('textoEstadoCamara');
        if (textoEstado) textoEstado.textContent = 'Cámara activa y lista';
    }, ms);
}
