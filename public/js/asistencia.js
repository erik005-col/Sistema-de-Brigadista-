// SIGEB - Lógica del Módulo de Registro de Asistencia
let html5QrScanner = null;
let escaneoBloqueado = false;
let matriculaActual = '';

document.addEventListener('DOMContentLoaded', () => {
    cargarBrigadistasDisponibles();
    inicializarCamara();
    configurarEventos();
});

function configurarEventos() {
    const selectBrigadista = document.getElementById('selectBrigadista');
    if (selectBrigadista) {
        selectBrigadista.addEventListener('change', (e) => {
            matriculaActual = e.target.value;
            if (matriculaActual) {
                actualizarEstadoJornadaBrigadista(matriculaActual);
            } else {
                reiniciarPanelEstado();
            }
        });
    }

    const btnReintentar = document.getElementById('btnReintentarCamara');
    if (btnReintentar) {
        btnReintentar.addEventListener('click', () => {
            inicializarCamara();
        });
    }
}

async function cargarBrigadistasDisponibles() {
    try {
        const respuesta = await fetch('/api/asistencia/brigadistas');
        if (!respuesta.ok) throw new Error('Error al consultar lista de brigadistas');
        const brigadistas = await respuesta.json();
        
        const select = document.getElementById('selectBrigadista');
        if (!select) return;

        select.innerHTML = '<option value="">-- Seleccione brigadista para registrar asistencia --</option>';
        brigadistas.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.matricula;
            opt.textContent = `${b.matricula} - ${b.nombreCompleto} (${b.estatus})`;
            select.appendChild(opt);
        });

        // Seleccionar el primer brigadista por defecto si existe (p. ej. Erik Ortiz Leal)
        if (brigadistas.length > 0) {
            select.value = brigadistas[0].matricula;
            matriculaActual = brigadistas[0].matricula;
            actualizarEstadoJornadaBrigadista(matriculaActual);
        }
    } catch (err) {
        console.error('Error cargando brigadistas:', err);
    }
}

async function actualizarEstadoJornadaBrigadista(matricula) {
    const contenedorEstado = document.getElementById('seccionEstadoJornada');
    if (!contenedorEstado) return;

    try {
        const res = await fetch(`/api/asistencia/estado/${encodeURIComponent(matricula)}`);
        if (!res.ok) throw new Error('No fue posible consultar el estado.');
        const datos = await res.json();

        const badgeEstado = document.getElementById('badgeEstadoJornada');
        const bannerAccion = document.getElementById('bannerProximaAccion');
        const lblHorasAcumuladas = document.getElementById('lblHorasAcumuladas');
        const lblFechaHoy = document.getElementById('lblFechaHoy');

        if (lblFechaHoy) lblFechaHoy.textContent = datos.fecha;
        if (lblHorasAcumuladas) lblHorasAcumuladas.textContent = `${datos.horasAcumuladas} / ${datos.horasRequeridas} horas`;

        if (datos.estadoJornada === 'JORNADA_EN_CURSO') {
            badgeEstado.className = 'indicador-estado-badge badge-estado-en-curso';
            badgeEstado.textContent = 'Jornada en curso';

            bannerAccion.className = 'banner-proximo-marcaje banner-proximo-salida';
            bannerAccion.innerHTML = `<strong>Próximo marcaje: SALIDA</strong><br><span class="small">Entrada registrada a las: ${datos.jornadaAbierta.horaEntrada}</span>`;
        } else if (datos.estadoJornada === 'JORNADA_CONCLUIDA') {
            badgeEstado.className = 'indicador-estado-badge badge-estado-concluida';
            badgeEstado.textContent = 'Jornada del día concluida';

            bannerAccion.className = 'banner-proximo-marcaje banner-proximo-concluida';
            bannerAccion.innerHTML = `<strong>Jornada completada</strong><br><span class="small">Entrada: ${datos.ultimaJornadaCompletada.horaEntrada} | Salida: ${datos.ultimaJornadaCompletada.horaSalida} (${datos.ultimaJornadaCompletada.horasJornada} hrs)</span>`;
        } else {
            badgeEstado.className = 'indicador-estado-badge badge-estado-sin-jornada';
            badgeEstado.textContent = 'Sin jornada abierta hoy';

            bannerAccion.className = 'banner-proximo-marcaje banner-proximo-entrada';
            bannerAccion.innerHTML = `<strong>Próximo marcaje: ENTRADA</strong><br><span class="small">Presente el código QR de la estación ante la cámara</span>`;
        }
    } catch (error) {
        console.error('Error al actualizar estado:', error);
    }
}

function reiniciarPanelEstado() {
    const badgeEstado = document.getElementById('badgeEstadoJornada');
    const bannerAccion = document.getElementById('bannerProximaAccion');
    if (badgeEstado) {
        badgeEstado.className = 'indicador-estado-badge badge-estado-sin-jornada';
        badgeEstado.textContent = 'Seleccione brigadista';
    }
    if (bannerAccion) {
        bannerAccion.className = 'banner-proximo-marcaje banner-proximo-concluida';
        bannerAccion.textContent = 'Seleccione un brigadista para consultar su jornada.';
    }
}

function inicializarCamara() {
    const contenedor = document.getElementById('lector-camara');
    if (!contenedor) return;

    if (html5QrScanner) {
        try {
            html5QrScanner.stop();
        } catch (e) {
            // Ignorar errores al detener instancia previa
        }
    }

    html5QrScanner = new Html5Qrcode('lector-camara');
    const configuracion = {
        fps: 10,
        qrbox: { width: 230, height: 230 }
    };

    html5QrScanner.start(
        { facingMode: 'environment' },
        configuracion,
        alDetectarCodigoQR
    ).catch(error => {
        console.warn('Acceso a cámara trasera no disponible, reintentando con cámara frontal:', error);
        html5QrScanner.start(
            { facingMode: 'user' },
            configuracion,
            alDetectarCodigoQR
        ).catch(errFrontal => {
            mostrarMensajeCamara('No fue posible acceder a la cámara. Asegúrese de otorgar permisos en su navegador o utilizar HTTPS en Render.');
        });
    });
}

function mostrarMensajeCamara(mensaje) {
    const contenedor = document.getElementById('mensajeCamara');
    if (contenedor) {
        contenedor.className = 'alert alert-warning py-2 small text-center mt-2';
        contenedor.textContent = mensaje;
    }
}

function alDetectarCodigoQR(codigoDecodificado) {
    if (escaneoBloqueado) return;

    if (!matriculaActual) {
        mostrarResultado({
            exito: false,
            mensaje: 'Por favor seleccione la matrícula del brigadista antes de escanear el código QR.'
        });
        return;
    }

    escaneoBloqueado = true;
    mostrarMensajeCamara(`Código detectado: ${codigoDecodificado}. Verificando geolocalización GPS...`);

    obtenerUbicacionYRegistrar(codigoDecodificado);
}

function obtenerUbicacionYRegistrar(codigoQR) {
    if (!('geolocation' in navigator)) {
        mostrarResultado({
            exito: false,
            mensaje: 'El navegador o dispositivo no soporta geolocalización GPS.'
        });
        desbloquearEscaneo(3000);
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (posicion) => {
            enviarRegistroServidor(codigoQR, posicion.coords.latitude, posicion.coords.longitude);
        },
        (errorGeo) => {
            let mensajeError = 'Permiso de ubicación denegado. Es obligatorio permitir el acceso al GPS para validar la presencia en el Ejido.';
            if (errorGeo.code === errorGeo.POSITION_UNAVAILABLE) {
                mensajeError = 'Señal GPS no disponible en este momento. Verifique su conexión.';
            } else if (errorGeo.code === errorGeo.TIMEOUT) {
                mensajeError = 'Tiempo de espera agotado al consultar la señal GPS.';
            }
            mostrarResultado({
                exito: false,
                mensaje: mensajeError
            });
            desbloquearEscaneo(4000);
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

async function enviarRegistroServidor(codigoQr, latitud, longitud) {
    const statusDiv = document.getElementById('contenedorResultado');
    if (statusDiv) {
        statusDiv.innerHTML = '<div class="recuadro-resultado resultado-aviso text-center">Procesando marcaje en el servidor institucional...</div>';
    }

    try {
        const respuesta = await fetch('/api/asistencia/registro', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                matricula: matriculaActual,
                codigoQr: codigoQr,
                latitud: latitud,
                longitud: longitud
            })
        });

        const resultado = await respuesta.json();

        if (resultado.valido) {
            mostrarResultado({
                exito: true,
                tipo: resultado.tipo,
                mensaje: resultado.mensaje,
                registro: resultado.registro
            });
            actualizarEstadoJornadaBrigadista(matriculaActual);
        } else {
            mostrarResultado({
                exito: false,
                mensaje: resultado.error || 'No fue posible completar el registro.',
                distancia: resultado.distancia,
                radioPermitido: resultado.radioPermitido
            });
        }
    } catch (err) {
        mostrarResultado({
            exito: false,
            mensaje: 'Error de comunicación con el servidor. Verifique la conexión a internet.'
        });
    } finally {
        desbloquearEscaneo(4000);
    }
}

function mostrarResultado(datos) {
    const contenedor = document.getElementById('contenedorResultado');
    if (!contenedor) return;

    if (datos.exito) {
        const esEntrada = datos.tipo === 'ENTRADA';
        contenedor.innerHTML = `
            <div class="recuadro-resultado resultado-exito">
                <div class="fw-bold mb-1">${esEntrada ? 'Marcaje de Entrada Confirmado' : 'Marcaje de Salida Confirmado'}</div>
                <div class="small mb-2">${datos.mensaje}</div>
                <div class="dato-resumen">
                    <span>Brigadista:</span>
                    <strong>${datos.registro.nombreCompleto}</strong>
                </div>
                <div class="dato-resumen">
                    <span>Hora oficial registrada:</span>
                    <strong>${esEntrada ? datos.registro.horaEntrada : datos.registro.horaSalida}</strong>
                </div>
                <div class="dato-resumen">
                    <span>Distancia al punto de control:</span>
                    <strong>${datos.registro.distanciaMetros} metros</strong>
                </div>
                ${!esEntrada ? `
                <div class="dato-resumen">
                    <span>Horas de esta jornada:</span>
                    <strong>${datos.registro.horasJornada} hrs</strong>
                </div>
                <div class="dato-resumen">
                    <span>Total acumulado:</span>
                    <strong>${datos.registro.horasAcumuladasTotales} / 480 hrs</strong>
                </div>
                ` : ''}
            </div>
        `;
    } else {
        contenedor.innerHTML = `
            <div class="recuadro-resultado resultado-error">
                <div class="fw-bold mb-1">Registro no completado</div>
                <div class="small">${datos.mensaje}</div>
                ${datos.distancia ? `
                <div class="small mt-2 pt-1 border-top border-danger-subtle">
                    Distancia detectada: ${datos.distancia}m (Máximo permitido: ${datos.radioPermitido}m)
                </div>
                ` : ''}
            </div>
        `;
    }
}

function desbloquearEscaneo(tiempoMs) {
    setTimeout(() => {
        escaneoBloqueado = false;
        mostrarMensajeCamara('Cámara lista para escanear código QR de estación.');
    }, tiempoMs);
}
