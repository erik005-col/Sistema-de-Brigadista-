// SIGEB - Lógica para Generación y Administración del Código QR de Estación
let codigoActual = '';

document.addEventListener('DOMContentLoaded', () => {
    configurarMenuMovil();
    cargarPerfilAdministrativo();
    cargarCodigoQrOficial();
    configurarBotones();
});

function configurarBotones() {
    const btnImprimir = document.getElementById('btnImprimir');
    if (btnImprimir) {
        btnImprimir.addEventListener('click', () => {
            window.print();
        });
    }

    const btnDescargar = document.getElementById('btnDescargar');
    if (btnDescargar) {
        btnDescargar.addEventListener('click', () => {
            descargarCodigoQRPng();
        });
    }

    const btnUsar = document.getElementById('btnUsarMiUbicacion');
    if (btnUsar) btnUsar.addEventListener('click', usarMiUbicacionActual);
    const btnGuardarUbic = document.getElementById('btnGuardarUbicacion');
    if (btnGuardarUbic) btnGuardarUbic.addEventListener('click', guardarUbicacionEstacion);
    ['inpLatitud', 'inpLongitud'].forEach(id => {
        const campo = document.getElementById(id);
        if (campo) campo.addEventListener('input', actualizarEnlaceMapa);
    });

    const btnDesactivar = document.getElementById('btnDesactivarQR');
    if (btnDesactivar) btnDesactivar.addEventListener('click', desactivarCodigoQr);

    const btnRenovar = document.getElementById('btnRenovarQR');
    if (btnRenovar) {
        btnRenovar.addEventListener('click', () => {
            solicitarRenovacionQr();
        });
    }
}

async function cargarCodigoQrOficial() {
    try {
        const respuesta = await fetch('/api/qr/oficial', { cache: 'no-store' });
        const json = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) {
            if (respuesta.status === 404) return mostrarQrDesactivado();
            throw new Error(json.mensaje || `No se pudo cargar el QR (HTTP ${respuesta.status}).`);
        }
        if (json.exito && json.datos) {
            codigoActual = json.datos.codigo;
            actualizarVistaCartel(json.datos);
            renderizarQr(json.datos.codigo);
        } else mostrarQrDesactivado();
    } catch (err) {
        mostrarQrError(err.message || 'No fue posible conectar con el servidor para cargar el QR.');
    }
}

async function cargarPerfilAdministrativo() {
    try {
        const respuesta = await fetch('/api/auth/perfil');
        if (!respuesta.ok) { window.location.href = '/login'; return; }
        const { usuario } = await respuesta.json();
        if (usuario.rol !== 'ASESORA') { window.location.href = '/asistencia'; return; }
        const nombre = document.getElementById('nombreUsuario');
        const rol = document.getElementById('rolUsuario');
        const avatar = document.getElementById('avatarUsuario');
        if (nombre) nombre.textContent = usuario.nombreCompleto;
        if (rol) rol.textContent = usuario.cargo || 'Asesora';
        if (avatar) avatar.textContent = usuario.nombreCompleto.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    } catch { window.location.href = '/login'; }
}

function configurarMenuMovil() {
    const boton = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (boton && sidebar) boton.addEventListener('click', () => sidebar.classList.toggle('abierta'));
}

function mostrarQrDesactivado() {
    codigoActual = '';
    const contenedor = document.getElementById('contenedorQrVisual');
    if (contenedor) contenedor.textContent = 'No hay un QR activo. Pulsa Generar QR oficial para crear uno.';
    const codigo = document.getElementById('lblCodigoEstacion');
    if (codigo) codigo.textContent = 'Sin codigo activo';
    const renovar = document.getElementById('btnRenovarQR');
    if (renovar) renovar.textContent = 'Generar QR oficial';
    const descargar = document.getElementById('btnDescargar');
    if (descargar) descargar.disabled = true;
}

function mostrarQrError(mensaje) {
    const contenedor = document.getElementById('contenedorQrVisual');
    if (contenedor) { contenedor.textContent = mensaje; contenedor.classList.add('text-danger', 'small', 'p-3'); }
    const codigo = document.getElementById('lblCodigoEstacion');
    if (codigo) codigo.textContent = 'No se pudo cargar';
    const descargar = document.getElementById('btnDescargar');
    if (descargar) descargar.disabled = true;
}

function actualizarVistaCartel(datos) {
    const lblCodigo = document.getElementById('lblCodigoEstacion');
    const lblEstacion = document.getElementById('lblNombreEstacion');
    const lblRadio = document.getElementById('lblRadioPermitido');

    if (lblCodigo) lblCodigo.textContent = datos.codigo;
    if (lblEstacion) lblEstacion.textContent = datos.estacion;
    if (lblRadio) lblRadio.textContent = `${datos.radioPermitidoMetros || 300} Metros`;

    const inpLat = document.getElementById('inpLatitud');
    const inpLon = document.getElementById('inpLongitud');
    const inpRadio = document.getElementById('inpRadio');
    if (inpLat && datos.latitudReferencia !== undefined) inpLat.value = datos.latitudReferencia;
    if (inpLon && datos.longitudReferencia !== undefined) inpLon.value = datos.longitudReferencia;
    if (inpRadio) inpRadio.value = datos.radioPermitidoMetros || 300;
    actualizarEnlaceMapa();
}

// ----- Ubicación de la estación (actividad 3.3 / 3.12) -----
function mostrarEstadoUbicacion(texto, esError) {
    const el = document.getElementById('estadoUbicacionEstacion');
    if (!el) return;
    el.textContent = texto;
    el.className = `small mt-2 ${esError ? 'text-danger' : 'text-success'}`;
}

function actualizarEnlaceMapa() {
    const enlace = document.getElementById('enlaceMapa');
    const lat = document.getElementById('inpLatitud');
    const lon = document.getElementById('inpLongitud');
    if (!enlace || !lat || !lon) return;
    const la = Number(lat.value);
    const lo = Number(lon.value);
    if (lat.value !== '' && lon.value !== '' && Number.isFinite(la) && Number.isFinite(lo)) {
        enlace.href = `https://www.google.com/maps?q=${la},${lo}`;
        enlace.hidden = false;
    } else {
        enlace.hidden = true;
    }
}

function usarMiUbicacionActual() {
    if (!window.isSecureContext || !('geolocation' in navigator)) {
        mostrarEstadoUbicacion('Este navegador no permite obtener la ubicación (se requiere HTTPS).', true);
        return;
    }
    mostrarEstadoUbicacion('Obteniendo ubicación...', false);
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            document.getElementById('inpLatitud').value = pos.coords.latitude.toFixed(6);
            document.getElementById('inpLongitud').value = pos.coords.longitude.toFixed(6);
            actualizarEnlaceMapa();
            const precision = Math.round(pos.coords.accuracy);
            mostrarEstadoUbicacion(
                precision > 50
                    ? `Ubicación tomada (±${precision} m). Para mayor exactitud salga a un lugar abierto y repita.`
                    : `Ubicación tomada (±${precision} m). Pulse "Guardar ubicación" para aplicarla.`,
                false
            );
        },
        (err) => {
            const mensajes = { 1: 'Permiso de ubicación denegado.', 2: 'Ubicación no disponible.', 3: 'Tiempo de espera agotado.' };
            mostrarEstadoUbicacion(mensajes[err.code] || 'No fue posible obtener la ubicación.', true);
        },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
}

async function guardarUbicacionEstacion() {
    const latitud = document.getElementById('inpLatitud').value;
    const longitud = document.getElementById('inpLongitud').value;
    const radioMetros = document.getElementById('inpRadio').value;
    try {
        const res = await fetch('/api/qr/ubicacion', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ latitud, longitud, radioMetros })
        });
        const datos = await res.json();
        if (!res.ok || !datos.exito) throw new Error(datos.mensaje || 'No fue posible guardar la ubicación.');
        actualizarVistaCartel(datos.datos);
        mostrarEstadoUbicacion('Ubicación de la estación guardada correctamente.', false);
    } catch (e) {
        mostrarEstadoUbicacion(e.message || 'Error de conexión al guardar la ubicación.', true);
    }
}

function renderizarQr(textoCodigo) {
    const contenedor = document.getElementById('contenedorQrVisual');
    if (!contenedor) return;
    if (typeof QRCode === 'undefined') return mostrarQrError('No se pudo cargar el generador del QR. Recarga la pagina o revisa tu conexion.');
    contenedor.innerHTML = '';
    contenedor.classList.remove('text-danger', 'small', 'p-3');
    new QRCode(contenedor, { text: textoCodigo, width: 200, height: 200, colorDark: '#0f2a4a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.H });
    const descargar = document.getElementById('btnDescargar');
    if (descargar) descargar.disabled = false;
}

function descargarCodigoQRPng() {
    const img = document.querySelector('#contenedorQrVisual img');
    const canvas = document.querySelector('#contenedorQrVisual canvas');
    const imagen = img?.src || (canvas ? canvas.toDataURL('image/png') : '');
    if (!imagen) return mostrarToastQR('Todavia no hay un QR disponible para descargar.', 'error');
    const enlace = document.createElement('a');
    enlace.href = imagen;
    enlace.download = `SIGEB_Estacion_${codigoActual || 'Oficial'}.png`;
    enlace.click();
}

function mostrarToastQR(mensaje, tipo = 'exito') {
    const contenedor = document.getElementById('toastContenedorQR');
    if (!contenedor) return;
    const colores = { exito: '#059669', error: '#dc2626', info: '#2563eb' };
    const id = 'toast-qr-' + Date.now();
    const div = document.createElement('div');
    div.id = id;
    div.style.cssText = `background:#fff;border:1px solid #e3e8ef;border-left:4px solid ${colores[tipo] || colores.info};border-radius:10px;padding:.75rem 1rem;margin-bottom:.5rem;box-shadow:0 4px 16px rgba(11,26,48,.1);font-size:.82rem;display:flex;align-items:center;gap:.6rem;`;
    const span = document.createElement('span');
    span.style.flex = '1';
    span.textContent = mensaje;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '✕';
    btn.style.cssText = 'background:none;border:none;color:#9db0cb;cursor:pointer;font-size:1rem;padding:0;';
    btn.addEventListener('click', () => div.remove());
    div.append(span, btn);
    contenedor.appendChild(div);
    setTimeout(() => div.remove(), 5000);
}

function confirmarAccionModal(titulo, mensaje, esPeligro = false) {
    return new Promise((resolve) => {
        const modalEl = document.getElementById('modalConfirmacionQR');
        const tituloEl = document.getElementById('modalConfirmacionQRTitulo');
        const msgEl = document.getElementById('modalConfirmacionQRMensaje');
        const btnConfirmar = document.getElementById('btnConfirmarAccionQR');
        if (!modalEl || typeof bootstrap === 'undefined') {
            resolve(true);
            return;
        }
        tituloEl.textContent = titulo;
        msgEl.textContent = mensaje;
        btnConfirmar.className = esPeligro ? 'btn btn-sm btn-danger' : 'btn btn-sm btn-sigeb-primario';
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        let resuelto = false;
        const onConfirmar = () => {
            resuelto = true;
            btnConfirmar.removeEventListener('click', onConfirmar);
            modal.hide();
            resolve(true);
        };
        const onOcultar = () => {
            modalEl.removeEventListener('hidden.bs.modal', onOcultar);
            btnConfirmar.removeEventListener('click', onConfirmar);
            if (!resuelto) resolve(false);
        };
        btnConfirmar.addEventListener('click', onConfirmar);
        modalEl.addEventListener('hidden.bs.modal', onOcultar);
        modal.show();
    });
}

async function solicitarRenovacionQr() {
    const confirmacion = await confirmarAccionModal(
        'Renovar código QR',
        '¿Desea renovar el código QR oficial de la estación? Los códigos anteriores dejarán de ser válidos.'
    );
    if (!confirmacion) return;

    try {
        const res = await fetch('/api/qr/renovar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ descripcion: 'Renovación de código oficial por administración' })
        });
        const datos = await res.json();
        if (datos.exito && datos.datos) {
            codigoActual = datos.datos.codigo;
            actualizarVistaCartel(datos.datos);
            renderizarQr(datos.datos.codigo);
            const renovar = document.getElementById('btnRenovarQR');
            if (renovar) renovar.textContent = 'Renovar identificador';
            mostrarToastQR('Código QR oficial renovado exitosamente.', 'exito');
        } else {
            mostrarToastQR('No fue posible renovar el código: ' + (datos.mensaje || 'Error interno'), 'error');
        }
    } catch (e) {
        mostrarToastQR('Error de conexión al renovar código QR.', 'error');
    }
}

async function desactivarCodigoQr() {
    const confirmar = await confirmarAccionModal(
        'Desactivar código QR',
        '¿Desea desactivar el código QR actual? Ningún brigadista podrá registrar asistencia hasta generar uno nuevo.',
        true
    );
    if (!confirmar) return;
    try {
        const respuesta = await fetch('/api/qr/desactivar', { method: 'POST' });
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.exito) throw new Error(resultado.mensaje || 'No fue posible desactivar el QR.');
        mostrarQrDesactivado();
        mostrarToastQR('El código QR fue desactivado. Genere uno nuevo cuando esté listo para habilitar los registros.', 'info');
    } catch (error) {
        mostrarToastQR(error.message || 'Error de conexión al desactivar el código QR.', 'error');
    }
}
