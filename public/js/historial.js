// SIGEB - Lógica para Visualización del Historial de Asistencia
document.addEventListener('DOMContentLoaded', () => {
    cargarHistorial();

    const btnRefrescar = document.getElementById('btnRefrescarHistorial');
    if (btnRefrescar) {
        btnRefrescar.addEventListener('click', () => {
            cargarHistorial();
        });
    }

    const inputFiltro = document.getElementById('inputFiltro');
    if (inputFiltro) {
        inputFiltro.addEventListener('input', (e) => {
            filtrarTabla(e.target.value.toLowerCase());
        });
    }
});

async function cargarHistorial() {
    const tbody = document.getElementById('cuerpoTablaHistorial');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Cargando registros institucionales...</td></tr>';

    try {
        const respuesta = await fetch('/api/asistencia/historial');
        if (!respuesta.ok) throw new Error('Error al consultar historial.');
        const registros = await respuesta.json();

        if (!Array.isArray(registros) || registros.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No existen registros de asistencia guardados en el sistema.</td></tr>';
            return;
        }

        tbody.innerHTML = registros.map(reg => {
            const esSalidaRegistrada = !!reg.horaSalida;
            const horasTexto = reg.horasJornada > 0 ? `${reg.horasJornada} hrs` : (esSalidaRegistrada ? '0 hrs' : 'En curso');
            const distanciaEntrada = reg.ubicacionEntrada ? `${reg.ubicacionEntrada.distanciaMetros}m` : '-';

            return `
                <tr class="fila-registro">
                    <td><strong>${reg.matricula}</strong></td>
                    <td>${reg.nombreCompleto || 'Brigadista Registrado'}</td>
                    <td>${reg.fecha}</td>
                    <td><span class="badge-tipo-entrada">${reg.horaEntrada}</span></td>
                    <td>
                        ${esSalidaRegistrada 
                            ? `<span class="badge-tipo-salida">${reg.horaSalida}</span>` 
                            : '<span class="text-muted small">Pendiente</span>'}
                    </td>
                    <td><strong>${horasTexto}</strong></td>
                    <td>
                        <span class="${reg.estadoJornada === 'COMPLETADA' ? 'badge-jornada-completada' : 'badge-jornada-abierta'}">
                            ${reg.estadoJornada === 'COMPLETADA' ? 'Completada' : 'Jornada Abierta'}
                        </span>
                        <span class="text-muted small d-block">Dist: ${distanciaEntrada}</span>
                    </td>
                </tr>
            `;
        }).join('');
    } catch (error) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-4">Ocurrió un error al obtener los registros del servidor.</td></tr>';
    }
}

function filtrarTabla(termino) {
    const filas = document.querySelectorAll('.fila-registro');
    filas.forEach(fila => {
        const texto = fila.textContent.toLowerCase();
        fila.style.display = texto.includes(termino) ? '' : 'none';
    });
}
