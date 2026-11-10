// ==========================================================================
// SIGEB - Módulo de Registro de Asistencia y Geolocalización
// Lógica de Interfaz y Control de Marcaje Institucional
// ==========================================================================

let html5QrScanner = null;
let escaneoBloqueado = false;
let matriculaActual = '';
let camaraTrasera = true;
let catalogoBrigadistas = [];

document.addEventListener('DOMContentLoaded', () => {
    iniciarRelojOficial();
    configurarSidebarMovil();
    cargarCatalogoBrigadistas();
    inicializarCamara();
    configurarControlesCamara();
    obtenerUbicacionPreliminar();
});

// Reloj Oficial en Tiempo Real (Zona Sinaloa)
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

// Menú Lateral Móvil
function configurarSidebarMovil() {
    const btnToggle = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (btnToggle && sidebar) {
        btnToggle.addEventListener('click', () => {
            sidebar.classList.toggle('abierta');
        });
        document.addEventListener('click', (e) => {
            if (sidebar.classList.contains('abierta') && !sidebar.contains(e.target) && !btnToggle.contains(e.target)) {
                sidebar.classList.remove('abierta');
            }
        });
    }
}

// Cargar Padrón de Brigadistas
async function cargarCatalogoBrigadistas() {
    try {
        const respuesta = await fetch('/api/asistencia/brigadistas');
        if (!respuesta.ok) throw new Error('Error al consultar lista de brigadistas');
        catalogoBrigadistas = await respuesta.json();
        
        const select = document.getElementById('selectBrigadista');
        if (!select) return;

        select.innerHTML = '';
        catalogoBrigadistas.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.matricula;
            opt.textContent = `${b.matricula} - ${b.nombreCompleto}`;
            select.appendChild(opt);
        });

        // Configurar evento de cambio
        select.addEventListener('change', (e) => {
            seleccionarBrigadista(e.target.value);
        });

        // Seleccionar por defecto el primer brigadista (Erik Ortiz Leal)
        if (catalogoBrigadistas.length > 0) {
            seleccionarBrigadista(catalogoBrigadistas[0].matricula);
        }
    } catch (err) {
        console.error('Error cargando brigadistas:', err);
    }
}

function seleccionarBrigadista(matricula) {
    matriculaActual = matricula;
    const select = document.getElementById('selectBrigadista');
    if (select) select.value = matricula;

    const brigadista = catalogoBrigadistas.find(b => b.matricula === matricula);
    if (!brigadista) return;

    // Actualizar ficha visual de identidad
    const iniciales = obtenerIniciales(brigadista.nombreCompleto);
    document.getElementById('lblNombreCompleto').textContent = brigadista.nombreCompleto;
    document.getElementById('lblMatriculaTexto').textContent = brigadista.matricula;
    document.getElementById('avatarPrincipal').textContent = iniciales;
    document.getElementById('sidebarAvatar').textContent = iniciales;
    document.getElementById('sidebarUserName').textContent = brigadista.nombreCompleto;
    document.getElementById('lblEstatusBrigadista').textContent = brigadista.estatus;

    // Consultar estado de jornada en el servidor
    actualizarEstadoJornadaServidor(matricula);
}

function obtenerIniciales(nombre) {
    if (!nombre) return 'BG';
    const partes = nombre.trim().split(' ');
    if (partes.length === 1) return partes[0].substring(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

async function actualizarEstadoJornadaServidor(matricula) {
    try {
        const res = await fetch(`/api/asistencia/estado/${encodeURIComponent(matricula)}`);
        if (!res.ok) throw new Error('No fue posible consultar estado de jornada');
        const datos = await res.json();

        // Actualizar fecha
        const lblFecha = document.getElementById('lblFechaActual');
        if (lblFecha) lblFecha.textContent = datos.fecha;

        // Actualizar barra de progreso de horas (Meta: 480 horas)
        actualizarProgresoHoras(datos.horasAcumuladas || 0, datos.horasRequeridas || 480);

        // Actualizar insignias de estado de jornada
        const badgeEstado = document.getElementById('badgeEstadoJornada');
        const bannerAccion = document.getElementById('bannerProximoMarcaje');
        const tituloAccion = document.getElementById('lblTituloAccion');
        const detalleAccion = document.getElementById('lblDetalleAccion');

        if (datos.estadoJornada === 'JORNADA_EN_CURSO') {
            badgeEstado.className = 'badge-jornada-estado estado-en-curso';
            badgeEstado.textContent = 'Jornada en curso';

            bannerAccion.className = 'banner-accion-actual banner-salida-pendiente';
            tituloAccion.textContent = 'Próximo marcaje: SALIDA';
            detalleAccion.textContent = `Entrada registrada hoy a las ${datos.jornadaAbierta.horaEntrada}. Al escanear el QR se registrará su salida y se sumarán sus horas.`;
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
    } catch (e) {
        console.error('Error al actualizar estado:', e);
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
        btnReiniciar.addEventListener('click', () => {
            inicializarCamara();
        });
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
        try {
            html5QrScanner.stop().catch(() => {});
        } catch (e) {}
    }

    html5QrScanner = new Html5Qrcode('lector-camara');
    const modo = camaraTrasera ? { facingMode: 'environment' } : { facingMode: 'user' };
    const configuracion = {
        fps: 10,
        qrbox: { width: 220, height: 220 }
    };

    if (textoEstado) textoEstado.textContent = 'Iniciando cámara institucional...';

    html5QrScanner.start(
        modo,
        configuracion,
        alDetectarQR
    ).then(() => {
        if (textoEstado) textoEstado.textContent = 'Cámara activa · Enfoque el código QR oficial';
    }).catch(err => {
        console.warn('Error al iniciar cámara primaria:', err);
        // Fallback al otro lente
        html5QrScanner.start(
            { facingMode: camaraTrasera ? 'user' : 'environment' },
            configuracion,
            alDetectarQR
        ).then(() => {
            if (textoEstado) textoEstado.textContent = 'Cámara activa (Lente secundario)';
        }).catch(errFinal => {
            if (textoEstado) textoEstado.textContent = 'Cámara no accesible. Verifique permisos HTTPS.';
        });
    });
}

function obtenerUbicacionPreliminar() {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition((pos) => {
        const distanciaEstimada = calcularDistanciaAproximada(pos.coords.latitude, pos.coords.longitude, 25.7904, -108.9958);
        const lblDist = document.getElementById('lblDistanciaCalculada');
        const badgeGps = document.getElementById('badgeEstadoGps');
        if (lblDist) lblDist.textContent = `Distancia: ${distanciaEstimada}m de la sede`;
        if (badgeGps) {
            if (distanciaEstimada <= 300) {
                badgeGps.className = 'badge-geocerca geocerca-valida';
                badgeGps.textContent = 'En perímetro permitido (300m)';
            } else {
                badgeGps.className = 'badge-geocerca geocerca-invalida';
                badgeGps.textContent = `Fuera de rango (${distanciaEstimada}m)`;
            }
        }
    }, () => {}, { enableHighAccuracy: true });
}

function calcularDistanciaAproximada(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
}

// Detección de Código QR
function alDetectarQR(codigoQRLeido) {
    if (escaneoBloqueado) return;
    escaneoBloqueado = true;

    const textoEstado = document.getElementById('textoEstadoCamara');
    if (textoEstado) textoEstado.textContent = 'Código QR detectado. Obteniendo coordenadas GPS...';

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

// Envío seguro al Servidor
async function enviarMarcajeServidor(codigoQr, latitud, longitud) {
    try {
        const respuesta = await fetch('/api/asistencia/registro', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                matricula: matriculaActual,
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
            // Refrescar estado y horas
            actualizarEstadoJornadaServidor(matriculaActual);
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

    if (resultado.exito) {
        const esEntrada = resultado.tipo === 'ENTRADA';
        contenedor.innerHTML = `
            <div class="recibo-marcaje-oficial recibo-exitoso">
                <div class="recibo-titulo">${esEntrada ? 'Marcaje de Entrada Confirmado' : 'Marcaje de Salida Confirmado'}</div>
                <div class="small mb-2">${resultado.mensaje}</div>
                <div class="recibo-linea">
                    <span>Brigadista:</span>
                    <strong>${resultado.registro.nombreCompleto}</strong>
                </div>
                <div class="recibo-linea">
                    <span>Hora oficial registrada:</span>
                    <strong>${esEntrada ? resultado.registro.horaEntrada : resultado.registro.horaSalida}</strong>
                </div>
                <div class="recibo-linea">
                    <span>Distancia a la estación:</span>
                    <strong>${resultado.registro.distanciaMetros} metros</strong>
                </div>
                ${!esEntrada ? `
                <div class="recibo-linea">
                    <span>Horas laboradas hoy:</span>
                    <strong>${resultado.registro.horasJornada} hrs</strong>
                </div>
                <div class="recibo-linea">
                    <span>Total acumulado:</span>
                    <strong>${resultado.registro.horasAcumuladasTotales} / 480 hrs</strong>
                </div>
                ` : ''}
            </div>
        `;
    } else {
        contenedor.innerHTML = `
            <div class="recibo-marcaje-oficial recibo-error">
                <div class="recibo-titulo">Registro Rechazado</div>
                <div class="small">${resultado.mensaje}</div>
                ${resultado.distancia ? `
                <div class="small mt-2 pt-1 border-top border-danger-subtle">
                    Distancia detectada: ${resultado.distancia}m (Máximo permitido: ${resultado.radioPermitido}m)
                </div>
                ` : ''}
            </div>
        `;
    }
}

function desbloquearCamara(ms) {
    setTimeout(() => {
        escaneoBloqueado = false;
        const textoEstado = document.getElementById('textoEstadoCamara');
        if (textoEstado) textoEstado.textContent = 'Cámara lista · Alinee el código QR oficial';
    }, ms);
}
