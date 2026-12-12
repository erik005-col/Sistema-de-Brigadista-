let endpointHistorial = '/api/asistencia/historial';

document.addEventListener('DOMContentLoaded', async () => {
    configurarMenuMovil();
    const perfilValido = await cargarPerfil();
    if (!perfilValido) return;
    cargarHistorial();

    const btnRefrescar = document.getElementById('btnRefrescarHistorial');
    if (btnRefrescar) btnRefrescar.addEventListener('click', cargarHistorial);

    const inputFiltro = document.getElementById('inputFiltro');
    if (inputFiltro) inputFiltro.addEventListener('input', event => filtrarTabla(event.target.value.toLowerCase()));
});

function configurarMenuMovil() {
    const boton = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (boton && sidebar) boton.addEventListener('click', () => sidebar.classList.toggle('abierta'));
}

async function cargarPerfil() {
    try {
        const respuesta = await fetch('/api/auth/perfil');
        if (!respuesta.ok) { window.location.href = '/login'; return false; }
        const { usuario } = await respuesta.json();
        const esAsesora = usuario.rol === 'ASESORA';
        const esBrigadista = usuario.rol === 'BRIGADISTA';
        if (!esAsesora && !esBrigadista) { window.location.href = '/login'; return false; }
        endpointHistorial = esAsesora ? '/api/asistencia/historial' : '/api/asistencia/mi-historial';
        const seccionMes = document.getElementById('seccionResumenMes');
        if (seccionMes && esBrigadista) {
            seccionMes.hidden = false;
            cargarResumenMes();
        }
        const titulo = document.getElementById('tituloHistorial');
        if (titulo) titulo.textContent = esAsesora ? 'Auditoría de registros' : 'Mi historial de asistencia';
        document.body.classList.add(esAsesora ? 'portal-asesora' : 'portal-brigadista');
        const visibles = esAsesora
            ? ['tituloNavAsesora', 'navConfiguracionQR', 'navHistorialAdmin', 'navPadronAdmin', 'navFaltasAdmin', 'navDocumentosAdmin']
            : ['tituloNavBrigadista', 'navAsistencia', 'navMisRegistros', 'navMisFaltas', 'navDocumentosBrig'];
        visibles.forEach(id => { const el = document.getElementById(id); if (el) el.hidden = false; });
        const activo = document.querySelector(esAsesora ? '#navHistorialAdmin a' : '#navMisRegistros a');
        if (activo) activo.classList.add('active');
        const marca = document.getElementById('subtituloMarca');
        if (marca) marca.textContent = esAsesora ? 'Servicio Social UAS' : 'Portal del Brigadista';
        const filtro = document.getElementById('inputFiltro');
        if (filtro) filtro.hidden = !esAsesora;
        const btnEscaner = document.getElementById('btnIrEscaner');
        if (btnEscaner) btnEscaner.hidden = esAsesora;
        const btnAltas = document.getElementById('btnAltasUsuarios');
        if (btnAltas) btnAltas.hidden = !esAsesora;
        const nombre = document.getElementById('nombreUsuario');
        const rol = document.getElementById('rolUsuario');
        const avatar = document.getElementById('avatarUsuario');
        if (nombre) nombre.textContent = usuario.nombreCompleto;
        if (rol) rol.textContent = usuario.cargo || (esAsesora ? 'Asesora' : 'Brigadista');
        if (avatar) avatar.textContent = usuario.nombreCompleto.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
        return true;
    } catch {
        window.location.href = '/login';
        return false;
    }
}

async function cargarResumenMes() {
    const cuerpo = document.getElementById('jornadasMes');
    try {
        const respuesta = await fetch('/api/asistencia/mi-mes', { cache: 'no-store' });
        const datos = await respuesta.json();
        if (!respuesta.ok) throw new Error(datos.error || 'No se pudo cargar el mes.');
        const mesFecha = new Date(`${datos.mes}-02T12:00:00`);
        const titulo = document.getElementById('tituloResumenMes');
        if (titulo) titulo.textContent = `Mis horas de ${mesFecha.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}`;
        const total = document.getElementById('totalHorasMes');
        if (total) total.textContent = `${Number(datos.horasMesActual || 0).toFixed(2)} h`;
        const desglose = document.getElementById('desgloseHorasMes');
        if (desglose) desglose.textContent = `Base ${Number(datos.horasBaseMes || 0).toFixed(2)} h + extras entre semana ${Number(datos.horasExtraMes || 0).toFixed(2)} h − descuentos ${Number(datos.descuentosMes || 0).toFixed(2)} h (${datos.faltasMes || 0} faltas, ${datos.retardosMes || 0} retardos).`;
        if (!cuerpo) return;
        if (!datos.jornadas?.length) {
            const fila = document.createElement('tr');
            const celda = document.createElement('td'); celda.colSpan = 5; celda.className = 'text-center text-muted'; celda.textContent = 'Todavía no hay jornadas registradas este mes.'; fila.appendChild(celda); cuerpo.replaceChildren(fila); return;
        }
        const fragmento = document.createDocumentFragment();
        datos.jornadas.forEach(jornada => {
            const fila = document.createElement('tr');
            [jornada.fecha || '—', jornada.horaEntrada || '—', jornada.horaSalida || 'Pendiente', `${Number(jornada.horasJornada || 0).toFixed(2)} h`, jornada.estadoJornada === 'COMPLETADA' ? 'Completada' : 'En curso'].forEach(valor => {
                const celda = document.createElement('td'); celda.textContent = valor; fila.appendChild(celda);
            });
            fragmento.appendChild(fila);
        });
        cuerpo.replaceChildren(fragmento);
    } catch (error) {
        if (cuerpo) { const fila = document.createElement('tr'); const celda = document.createElement('td'); celda.colSpan = 5; celda.className = 'text-center text-danger'; celda.textContent = error.message; fila.appendChild(celda); cuerpo.replaceChildren(fila); }
    }
}

async function cargarHistorial() {
    const tbody = document.getElementById('cuerpoTablaHistorial');
    if (!tbody) return;
    mostrarMensajeTabla(tbody, 'Cargando registros institucionales...', 'text-muted');

    try {
        const respuesta = await fetch(endpointHistorial);
        if (!respuesta.ok) throw new Error('No fue posible consultar el historial.');
        const registros = await respuesta.json();
        if (!Array.isArray(registros) || registros.length === 0) {
            mostrarMensajeTabla(tbody, 'No existen registros de asistencia guardados.', 'text-muted');
            return;
        }

        const fragmento = document.createDocumentFragment();
        registros.forEach(registro => {
            const fila = document.createElement('tr');
            fila.className = 'fila-registro';
            const horas = Number(registro.horasJornada) || 0;
            const distancia = registro.ubicacionEntrada && Number.isFinite(Number(registro.ubicacionEntrada.distanciaMetros))
                ? `${registro.ubicacionEntrada.distanciaMetros} m` : '—';
            const valores = [
                registro.matricula || '—',
                registro.nombreCompleto || 'Brigadista registrado',
                registro.fecha || '—',
                registro.horaEntrada || '—',
                registro.horaSalida || 'Pendiente',
                horas > 0 ? `${horas.toFixed(2)} h` : (registro.horaSalida ? '0.00 h' : 'En curso')
            ];
            valores.forEach((valor, indice) => {
                const celda = document.createElement('td');
                celda.textContent = valor;
                if (indice === 0) { const strong = document.createElement('strong'); strong.textContent = valor; celda.replaceChildren(strong); }
                fila.appendChild(celda);
            });

            const estado = document.createElement('td');
            const etiqueta = document.createElement('span');
            const completada = registro.estadoJornada === 'COMPLETADA';
            etiqueta.className = completada ? 'badge-jornada-completada' : 'badge-jornada-abierta';
            etiqueta.textContent = completada ? 'Completada' : 'Jornada abierta';
            const detalle = document.createElement('span');
            detalle.className = 'text-muted small d-block';
            detalle.textContent = `Distancia de entrada: ${distancia}`;
            estado.append(etiqueta, detalle);
            fila.appendChild(estado);
            fragmento.appendChild(fila);
        });
        tbody.replaceChildren(fragmento);
    } catch (error) {
        mostrarMensajeTabla(tbody, error.message || 'Ocurrió un error al obtener los registros.', 'text-danger');
    }
}

function mostrarMensajeTabla(tbody, mensaje, clase) {
    const fila = document.createElement('tr');
    const celda = document.createElement('td');
    celda.colSpan = 7;
    celda.className = `text-center py-4 ${clase}`;
    celda.textContent = mensaje;
    fila.appendChild(celda);
    tbody.replaceChildren(fila);
}

function filtrarTabla(termino) {
    document.querySelectorAll('.fila-registro').forEach(fila => {
        fila.classList.toggle('fila-oculta', !fila.textContent.toLowerCase().includes(termino));
    });
}
