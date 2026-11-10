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
        const respuesta = await fetch('/api/qr/oficial');
        if (!respuesta.ok) throw new Error(respuesta.status === 404 ? '404: No existe QR activo.' : 'Error al obtener código oficial.');
        const json = await respuesta.json();
        
        if (json.exito && json.datos) {
            codigoActual = json.datos.codigo;
            actualizarVistaCartel(json.datos);
            renderizarQr(json.datos.codigo);
        } else {
            mostrarQrDesactivado();
        }
    } catch (err) {
        if (err.message.includes('404')) mostrarQrDesactivado();
        else console.error('Error cargando QR oficial:', err);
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
    if (contenedor) contenedor.textContent = 'No hay un código QR activo.';
    const codigo = document.getElementById('lblCodigoEstacion');
    if (codigo) codigo.textContent = 'Sin código activo';
}

function actualizarVistaCartel(datos) {
    const lblCodigo = document.getElementById('lblCodigoEstacion');
    const lblEstacion = document.getElementById('lblNombreEstacion');
    const lblRadio = document.getElementById('lblRadioPermitido');

    if (lblCodigo) lblCodigo.textContent = datos.codigo;
    if (lblEstacion) lblEstacion.textContent = datos.estacion;
    if (lblRadio) lblRadio.textContent = `${datos.radioPermitidoMetros || 300} Metros`;
}

function renderizarQr(textoCodigo) {
    const contenedor = document.getElementById('contenedorQrVisual');
    if (!contenedor) return;

    contenedor.innerHTML = '';
    new QRCode(contenedor, {
        text: textoCodigo,
        width: 200,
        height: 200,
        colorDark: '#0f2a4a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
    });
}

function descargarCodigoQRPng() {
    const img = document.querySelector('#contenedorQrVisual img');
    if (img && img.src) {
        const enlace = document.createElement('a');
        enlace.href = img.src;
        enlace.download = `SIGEB_Estacion_${codigoActual || 'Oficial'}.png`;
        enlace.click();
        return;
    }

    const canvas = document.querySelector('#contenedorQrVisual canvas');
    if (canvas) {
        const enlace = document.createElement('a');
        enlace.href = canvas.toDataURL('image/png');
        enlace.download = `SIGEB_Estacion_${codigoActual || 'Oficial'}.png`;
        enlace.click();
    }
}

async function solicitarRenovacionQr() {
    const confirmacion = confirm('¿Desea renovar el código QR oficial de la estación? Los códigos anteriores dejarán de ser válidos.');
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
            alert('Código QR oficial renovado exitosamente.');
        } else {
            alert('No fue posible renovar el código: ' + (datos.mensaje || 'Error interno'));
        }
    } catch (e) {
        alert('Error de conexión al renovar código QR.');
    }
}

async function desactivarCodigoQr() {
    const confirmar = confirm('¿Desea desactivar el código QR actual? Después de esta acción ningún brigadista podrá registrar asistencia hasta generar uno nuevo.');
    if (!confirmar) return;
    try {
        const respuesta = await fetch('/api/qr/desactivar', { method: 'POST' });
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.exito) throw new Error(resultado.mensaje || 'No fue posible desactivar el QR.');
        mostrarQrDesactivado();
        alert('El código QR fue desactivado. Genere uno nuevo cuando esté listo para habilitar los registros.');
    } catch (error) {
        alert(error.message || 'Error de conexión al desactivar el código QR.');
    }
}
