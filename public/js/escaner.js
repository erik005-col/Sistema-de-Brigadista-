let qrProcesado = false;

function ejecutarValidacionGeografica(matriculaLeida) {
    const statusDiv = document.getElementById('mensajeStatus');
    const qrStatusDiv = document.getElementById('qr-status');
    
    qrStatusDiv.className = "alert alert-info mt-2 py-2 small text-center";
    qrStatusDiv.innerText = "Código QR detectado: " + matriculaLeida;
    
    statusDiv.innerHTML = '<div class="alert alert-info text-center py-2 small">Obteniendo posición GPS y verificando coordenadas del Ejido...</div>';

    if (!("geolocation" in navigator)) {
        statusDiv.innerHTML = '<div class="alert alert-danger text-center small">El dispositivo no soporta geolocalización.</div>';
        return;
    }

    navigator.geolocation.getCurrentPosition(function(position) {
        const payload = {
            matricula: matriculaLeida,
            tipo: document.getElementById('tipo').value,
            latitud: position.coords.latitude,
            longitud: position.coords.longitude
        };

        fetch('/api/asistencia/registro', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
        .then(res => res.json())
        .then(data => {
            if (!data.valido) {
                statusDiv.innerHTML = '<div class="alert alert-danger text-center small mb-0"><strong>Registro Rechazado:</strong> ' + data.error + '</div>';
            } else {
                statusDiv.innerHTML = '<div class="alert alert-success text-center small mb-0"><strong>Validación Exitosa:</strong> ' + data.mensaje + '</div>';
                document.getElementById('matricula').value = '';
            }
            setTimeout(() => { qrProcesado = false; }, 4000);
        })
        .catch(() => {
            statusDiv.innerHTML = '<div class="alert alert-danger text-center small">Error de comunicación con el servidor.</div>';
            setTimeout(() => { qrProcesado = false; }, 4000);
        });
    }, function() {
        statusDiv.innerHTML = '<div class="alert alert-warning text-center small">Acceso GPS denegado. Debe permitir la ubicación en su navegador para validar la asistencia en el Ejido.</div>';
        setTimeout(() => { qrProcesado = false; }, 4000);
    }, { enableHighAccuracy: true });
}

function onScanSuccess(decodedText) {
    if (qrProcesado) return;
    qrProcesado = true;
    document.getElementById('matricula').value = decodedText;
    ejecutarValidacionGeografica(decodedText);
}

document.addEventListener("DOMContentLoaded", function() {
    const html5QrCode = new Html5Qrcode("reader");
    html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        onScanSuccess
    ).catch(err => {
        console.log("Cámara lista o esperando interacción:", err);
    });

    document.getElementById('formAsistencia').addEventListener('submit', function(e) {
        e.preventDefault();
        const mat = document.getElementById('matricula').value;
        if (!mat) {
            document.getElementById('mensajeStatus').innerHTML = '<div class="alert alert-warning text-center small">Escanee un código QR para obtener la matrícula.</div>';
            return;
        }
        ejecutarValidacionGeografica(mat);
    });
});
