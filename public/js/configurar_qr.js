// SIGEB - Lógica para Generación y Administración del Código QR de Estación
let codigoActual = '';

document.addEventListener('DOMContentLoaded', () => {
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
        if (!respuesta.ok) throw new Error('Error al obtener código oficial.');
        const json = await respuesta.json();
        
        if (json.exito && json.datos) {
            codigoActual = json.datos.codigo;
            actualizarVistaCartel(json.datos);
            renderizarQr(json.datos.codigo);
        }
    } catch (err) {
        console.error('Error cargando QR oficial:', err);
    }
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
