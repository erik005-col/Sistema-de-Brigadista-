/* SIGEB - Panel de Administración: Padrón de Brigadistas */
'use strict';

let padronCompleto = [];

function iniciales(nombre) {
    if (!nombre) return '--';
    const partes = nombre.trim().split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[1][0]).toUpperCase();
}

function badgeEstatus(estatus) {
    const mapa = {
        ACTIVO:    '<span class="badge-estatus badge-estatus-activo">Activo</span>',
        INACTIVO:  '<span class="badge-estatus badge-estatus-inactivo">Inactivo</span>',
        CONCLUIDO: '<span class="badge-estatus badge-estatus-concluido">Concluido</span>'
    };
    return mapa[estatus] || `<span class="badge-estatus badge-estatus-inactivo">${estatus || 'Desconocido'}</span>`;
}

function renderFila(b) {
    const horas = Number(b.horasAcumuladas) || 0;
    const requeridas = Number(b.horasRequeridas) || 480;
    const horasMes = Number(b.horasMesActual) || 0;
    const baseMes = Number(b.horasBaseMes) || 60;
    const pct = Math.min(100, Math.round((horas / requeridas) * 100));
    const claseRelleno = pct >= 100 ? 'completo' : '';
    const detalleMes = `Base ${baseMes} + extras ${(Number(b.horasExtraMes) || 0).toFixed(1)} − descuentos ${(Number(b.descuentosMes) || 0).toFixed(1)}`;
    return `
        <tr data-busqueda="${(b.nombreCompleto + ' ' + b.matricula).toLowerCase()}">
            <td>
                <div class="d-flex align-items-center gap-2">
                    <div class="avatar-mini">${iniciales(b.nombreCompleto)}</div>
                    <div>
                        <div class="nombre-brigadista">${b.nombreCompleto || '—'}</div>
                        <div class="matricula-txt">${b.matricula || '—'}</div>
                    </div>
                </div>
            </td>
            <td><span class="carrera-txt">${b.carrera || 'No especificada'}</span></td>
            <td>${badgeEstatus(b.estatus)}</td>
            <td class="col-horas-wrap">
                <div class="progreso-horas mb-1">
                    <div class="progreso-horas-relleno ${claseRelleno}" style="width:${pct}%"></div>
                </div>
                <div class="pct-label" title="${detalleMes}">Mes: <strong>${horasMes.toFixed(1)} hrs</strong> <span class="text-muted">(${detalleMes})</span></div>
                <div class="pct-label">Total: ${horas.toFixed(1)} / ${requeridas} hrs (${pct}%)</div>
            </td>
            <td class="text-end">
                <a href="/historial?matricula=${encodeURIComponent(b.matricula)}" class="btn btn-sm btn-sigeb-secundario btn-ver-historial">Ver historial</a>
            </td>
        </tr>`;
}

function actualizarKpis(lista) {
    document.getElementById('kpiTotal').textContent = lista.length;
    document.getElementById('kpiActivos').textContent = lista.filter(b => b.estatus === 'ACTIVO').length;
    document.getElementById('kpiConcluidos').textContent = lista.filter(b => b.estatus === 'CONCLUIDO').length;
    const promedio = lista.length
        ? (lista.reduce((s, b) => s + (Number(b.horasAcumuladas) || 0), 0) / lista.length).toFixed(1)
        : '0';
    document.getElementById('kpiPromHoras').textContent = promedio;
}

function renderTabla(lista) {
    const tbody = document.getElementById('cuerpoPadron');
    if (!lista.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No se encontraron brigadistas registrados.</td></tr>';
        return;
    }
    tbody.innerHTML = lista.map(renderFila).join('');
}

async function cargarPadron() {
    try {
        const resp = await fetch('/api/asistencia/brigadistas', { credentials: 'same-origin' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        padronCompleto = await resp.json();
        actualizarKpis(padronCompleto);
        renderTabla(padronCompleto);
    } catch (err) {
        document.getElementById('cuerpoPadron').innerHTML =
            `<tr><td colspan="5" class="text-center text-danger py-4">No se pudo cargar el padrón: ${err.message}</td></tr>`;
    }
}

function aplicarFiltro() {
    const texto = document.getElementById('filtroAdmin').value.toLowerCase().trim();
    if (!texto) { renderTabla(padronCompleto); return; }
    renderTabla(padronCompleto.filter(b =>
        (b.nombreCompleto + ' ' + b.matricula).toLowerCase().includes(texto)
    ));
}

async function cargarDiscrepancias() {
    const tbody = document.getElementById('cuerpoDiscrepancias');
    if (!tbody) return;
    try {
        const resp = await fetch('/api/asistencia/discrepancias', { credentials: 'same-origin' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const lista = await resp.json();
        if (!lista.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">No hay discrepancias geográficas registradas.</td></tr>';
            return;
        }
        const fragment = document.createDocumentFragment();
        lista.forEach(d => {
            const tr = document.createElement('tr');
            const tdBrig = document.createElement('td');
            tdBrig.innerHTML = `<div class="nombre-brigadista"></div><div class="matricula-txt"></div>`;
            tdBrig.querySelector('.nombre-brigadista').textContent = d.nombreCompleto || '—';
            tdBrig.querySelector('.matricula-txt').textContent = d.matricula || '—';

            const tdFecha = document.createElement('td');
            tdFecha.textContent = `${d.fecha || '—'} · ${d.hora || '—'}`;

            const tdDist = document.createElement('td');
            tdDist.textContent = `${d.distanciaMetros} m / ${d.radioPermitidoMetros} m`;

            const tdEst = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = d.estado === 'REVISADA' ? 'badge-estatus badge-estatus-activo' : 'badge-estatus badge-estatus-inactivo';
            badge.textContent = d.estado === 'REVISADA' ? 'Revisada' : 'Pendiente';
            tdEst.appendChild(badge);

            const tdAcc = document.createElement('td');
            tdAcc.className = 'text-end';
            if (d.estado !== 'REVISADA') {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-sm btn-sigeb-secundario btn-ver-historial';
                btn.textContent = 'Marcar revisada';
                btn.addEventListener('click', async () => {
                    btn.disabled = true;
                    const r = await fetch(`/api/asistencia/discrepancias/${encodeURIComponent(d.id)}/revisar`, { method: 'PUT', credentials: 'same-origin' });
                    if (r.ok) await cargarDiscrepancias();
                    else btn.disabled = false;
                });
                tdAcc.appendChild(btn);
            } else {
                tdAcc.innerHTML = '<span class="text-muted small">Completado</span>';
            }
            tr.append(tdBrig, tdFecha, tdDist, tdEst, tdAcc);
            fragment.appendChild(tr);
        });
        tbody.replaceChildren(fragment);
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-4">No se pudieron cargar las discrepancias: ${err.message}</td></tr>`;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    cargarPadron();
    cargarDiscrepancias();
    fetch('/api/asistencia/config-horas', { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then(cfg => { if (cfg && document.getElementById('inputHorasMes')) document.getElementById('inputHorasMes').value = cfg.horasBaseMes; })
        .catch(() => {});

    document.getElementById('formConfigHoras')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const horasBaseMes = Number(document.getElementById('inputHorasMes').value);
        const msg = document.getElementById('msgConfigHoras');
        try {
            const resp = await fetch('/api/asistencia/config-horas', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ horasBaseMes })
            });
            const json = await resp.json();
            if (!resp.ok || !json.exito) throw new Error(json.mensaje || 'Error al guardar.');
            msg.textContent = 'Guardado';
            msg.className = 'small fw-semibold text-success';
            await cargarPadron();
            setTimeout(() => { msg.textContent = ''; }, 2500);
        } catch (err) {
            msg.textContent = err.message;
            msg.className = 'small fw-semibold text-danger';
        }
    });

    document.getElementById('btnRefrescar').addEventListener('click', cargarPadron);
    document.getElementById('btnRefrescarDiscrepancias')?.addEventListener('click', cargarDiscrepancias);
    document.getElementById('filtroAdmin').addEventListener('input', aplicarFiltro);

    // Toggle sidebar móvil
    const btnToggle = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (btnToggle && sidebar) {
        btnToggle.addEventListener('click', () => sidebar.classList.toggle('abierta'));
        document.addEventListener('click', e => {
            if (sidebar.classList.contains('abierta') && !sidebar.contains(e.target) && e.target !== btnToggle)
                sidebar.classList.remove('abierta');
        });
    }
});
