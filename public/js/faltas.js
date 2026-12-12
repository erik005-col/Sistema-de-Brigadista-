/* SIGEB - Módulo de Faltas (Asesora y Brigadista) */
'use strict';

let faltasCompletas = [];
let esAsesoraFaltas = false;

function mostrarToast(mensaje, tipo = 'exito') {
    const colores = { exito: '#059669', error: '#dc2626', info: '#2563eb' };
    const div = document.createElement('div');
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
    document.getElementById('toastContenedor').appendChild(div);
    setTimeout(() => div.remove(), 5000);
}

function badgeTipo(f) {
    if (f.estadoJustificacion === 'EN_REVISION') {
        return '<span class="badge-tipo badge-revision">En revisión</span>';
    }
    const mapa = {
        JUSTIFICADA:    '<span class="badge-tipo badge-justificada">Justificada</span>',
        NO_JUSTIFICADA: '<span class="badge-tipo badge-no-justificada">No justificada</span>',
        PERMISO:        '<span class="badge-tipo badge-permiso">Permiso</span>',
        RETARDO:        '<span class="badge-tipo badge-revision">Retardo</span>'
    };
    return mapa[f.tipo] || `<span class="badge-tipo badge-no-justificada">${f.tipo || '—'}</span>`;
}

function renderTablaFaltas(lista) {
    const tbody = document.getElementById('cuerpoTablaFaltas');
    const cols = esAsesoraFaltas ? 5 : 4;
    if (!lista.length) {
        tbody.innerHTML = `<tr><td colspan="${cols}" class="text-center text-muted py-4">No hay faltas registradas.</td></tr>`;
        return;
    }

    const fragment = document.createDocumentFragment();
    lista.forEach(f => {
        const idFalta = f.id || f._id;
        const tr = document.createElement('tr');

        if (esAsesoraFaltas) {
            const tdMat = document.createElement('td');
            const strong = document.createElement('strong');
            strong.textContent = f.matricula || '—';
            tdMat.appendChild(strong);
            tr.appendChild(tdMat);
        }

        const tdFecha = document.createElement('td');
        tdFecha.textContent = f.fecha
            ? new Date(f.fecha + 'T12:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
            : '—';

        const tdEstado = document.createElement('td');
        tdEstado.innerHTML = badgeTipo(f);

        const tdObs = document.createElement('td');
        if (f.motivo) {
            const pMot = document.createElement('div');
            pMot.textContent = f.motivo;
            tdObs.appendChild(pMot);
        }
        if (f.justificacion) {
            const pJust = document.createElement('div');
            pJust.className = 'small text-primary mt-1';
            pJust.textContent = `Justificación del brigadista: ${f.justificacion}`;
            tdObs.appendChild(pJust);
        }
        if (f.evidenciaUrl) {
            const linkEv = document.createElement('a');
            linkEv.href = f.evidenciaUrl;
            linkEv.target = '_blank';
            linkEv.rel = 'noopener';
            linkEv.className = 'small d-inline-block mt-1 fw-semibold';
            linkEv.textContent = `Ver comprobante (${f.evidenciaNombre || 'archivo'})`;
            tdObs.appendChild(linkEv);
        }
        if (f.observacionRevision) {
            const pRev = document.createElement('div');
            pRev.className = f.estadoJustificacion === 'RECHAZADA' ? 'small text-danger mt-1' : 'small text-muted mt-1';
            pRev.textContent = `Respuesta asesora: ${f.observacionRevision}`;
            tdObs.appendChild(pRev);
        }
        if (!f.motivo && !f.justificacion && !f.observacionRevision) {
            tdObs.innerHTML = '<span class="text-muted">Sin observaciones</span>';
        }

        const tdAcc = document.createElement('td');
        tdAcc.className = 'text-end text-nowrap';

        if (esAsesoraFaltas) {
            if (f.estadoJustificacion === 'EN_REVISION') {
                const btnOk = document.createElement('button');
                btnOk.type = 'button';
                btnOk.className = 'btn btn-sm btn-success me-1';
                btnOk.textContent = 'Aprobar';
                btnOk.addEventListener('click', () => revisarJustificacion(idFalta, true));

                const btnNo = document.createElement('button');
                btnNo.type = 'button';
                btnNo.className = 'btn btn-sm btn-outline-danger';
                btnNo.textContent = 'Rechazar';
                btnNo.addEventListener('click', () => abrirModalRechazoFalta(f));

                tdAcc.append(btnOk, btnNo);
            } else {
                const span = document.createElement('span');
                span.className = 'text-muted small';
                span.textContent = f.registradoPor || '—';
                tdAcc.appendChild(span);
            }
        } else {
            if (f.tipo === 'NO_JUSTIFICADA' && f.estadoJustificacion !== 'EN_REVISION') {
                const btnJust = document.createElement('button');
                btnJust.type = 'button';
                btnJust.className = 'btn btn-sm btn-sigeb-primario';
                btnJust.textContent = f.estadoJustificacion === 'RECHAZADA' ? 'Reenviar justificación' : 'Justificar falta';
                btnJust.addEventListener('click', () => abrirModalJustificar(f));
                tdAcc.appendChild(btnJust);
            } else if (f.estadoJustificacion === 'EN_REVISION') {
                tdAcc.innerHTML = '<span class="text-muted small">En espera de revisión</span>';
            } else {
                tdAcc.innerHTML = '<span class="text-muted small">—</span>';
            }
        }

        tr.append(tdFecha, tdEstado, tdObs, tdAcc);
        fragment.appendChild(tr);
    });
    tbody.replaceChildren(fragment);
}

function aplicarFiltroFaltas() {
    const texto = (document.getElementById('filtroFaltas')?.value || '').toLowerCase().trim();
    if (!texto) { renderTablaFaltas(faltasCompletas); return; }
    renderTablaFaltas(faltasCompletas.filter(f => (f.matricula || '').toLowerCase().includes(texto)));
}

async function cargarFaltas() {
    const endpoint = esAsesoraFaltas ? '/api/faltas' : '/api/faltas/me';
    try {
        const resp = await fetch(endpoint, { credentials: 'same-origin', cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        faltasCompletas = await resp.json();
        aplicarFiltroFaltas();
    } catch (err) {
        document.getElementById('cuerpoTablaFaltas').innerHTML =
            `<tr><td colspan="5" class="text-center text-danger py-4">No se pudieron cargar las faltas: ${err.message}</td></tr>`;
    }
}

function abrirFormFalta() {
    document.getElementById('contenedorFormFalta').classList.add('visible');
    document.getElementById('faltaFecha').value = new Date().toISOString().slice(0, 10);
    document.getElementById('faltaMatricula').focus();
}

function cerrarFormFalta() {
    document.getElementById('contenedorFormFalta').classList.remove('visible');
    document.getElementById('formNuevaFalta').reset();
    document.getElementById('formNuevaFalta').classList.remove('was-validated');
}

async function guardarFalta(e) {
    e.preventDefault();
    const form = document.getElementById('formNuevaFalta');
    form.classList.add('was-validated');
    if (!form.checkValidity()) return;

    const btn = document.getElementById('btnGuardarFalta');
    btn.disabled = true;
    btn.textContent = 'Guardando…';

    try {
        let resp;
        if (esAsesoraFaltas) {
            const datos = {
                matricula: document.getElementById('faltaMatricula').value.trim().toUpperCase(),
                fecha:     document.getElementById('faltaFecha').value,
                tipo:      document.getElementById('faltaTipo').value,
                motivo:    document.getElementById('faltaMotivo').value.trim() || null
            };
            resp = await fetch('/api/faltas', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datos)
            });
        } else {
            const formData = new FormData();
            formData.append('fecha', document.getElementById('faltaFecha').value);
            formData.append('justificacion', document.getElementById('faltaMotivo').value.trim());
            const archivo = document.getElementById('faltaEvidencia')?.files?.[0];
            if (archivo) formData.append('evidencia', archivo);
            resp = await fetch('/api/faltas/me', {
                method: 'POST',
                credentials: 'same-origin',
                body: formData
            });
        }
        const json = await resp.json();
        if (!resp.ok) throw new Error(json.mensaje || json.error || `HTTP ${resp.status}`);
        mostrarToast(esAsesoraFaltas ? 'Falta registrada correctamente.' : 'Falta y justificación enviadas a revisión.', 'exito');
        document.getElementById('formNuevaFalta').reset();
        document.getElementById('faltaFecha').value = new Date().toISOString().slice(0, 10);
        await cargarFaltas();
    } catch (err) {
        mostrarToast(`Error al guardar: ${err.message}`, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Guardar falta';
    }
}

function abrirModalJustificar(f) {
    document.getElementById('justificarFaltaId').value = f.id || f._id;
    document.getElementById('justificarFaltaFecha').textContent = `Fecha de la falta: ${f.fecha}`;
    document.getElementById('justificarTexto').value = '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalJustificarFalta')).show();
}

async function enviarJustificacion(e) {
    e.preventDefault();
    const id = document.getElementById('justificarFaltaId').value;
    const justificacion = document.getElementById('justificarTexto').value.trim();
    const btn = document.getElementById('btnEnviarJustificacion');
    btn.disabled = true;
    btn.textContent = 'Enviando…';
    try {
        const resp = await fetch(`/api/faltas/${encodeURIComponent(id)}/justificar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ justificacion })
        });
        const json = await resp.json();
        if (!resp.ok || !json.exito) throw new Error(json.mensaje || 'No fue posible enviar la justificación.');
        bootstrap.Modal.getInstance(document.getElementById('modalJustificarFalta'))?.hide();
        mostrarToast('Justificación enviada a revisión de la asesora.', 'exito');
        await cargarFaltas();
    } catch (err) {
        mostrarToast(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Enviar justificación';
    }
}

function abrirModalRechazoFalta(f) {
    document.getElementById('rechazarFaltaId').value = f.id || f._id;
    document.getElementById('rechazarFaltaInfo').textContent = `Brigadista: ${f.matricula} · Fecha: ${f.fecha}`;
    document.getElementById('rechazarFaltaMotivo').value = '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalRechazarFalta')).show();
}

async function confirmarRechazoFalta(e) {
    e.preventDefault();
    const id = document.getElementById('rechazarFaltaId').value;
    const motivo = document.getElementById('rechazarFaltaMotivo').value.trim();
    if (!motivo) {
        mostrarToast('Escribe el motivo del rechazo.', 'error');
        return;
    }
    const btn = document.getElementById('btnConfirmarRechazoFalta');
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    try {
        await revisarJustificacion(id, false, motivo);
        bootstrap.Modal.getInstance(document.getElementById('modalRechazarFalta'))?.hide();
    } finally {
        btn.disabled = false;
        btn.textContent = 'Confirmar rechazo';
    }
}

async function revisarJustificacion(id, aprobada, observacionRevision = '') {
    try {
        const resp = await fetch(`/api/faltas/${encodeURIComponent(id)}/revision`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ aprobada, observacionRevision })
        });
        const json = await resp.json();
        if (!resp.ok || !json.exito) throw new Error(json.mensaje || 'No fue posible actualizar la falta.');
        mostrarToast(aprobada ? 'Justificación aprobada.' : 'Justificación rechazada.', aprobada ? 'exito' : 'info');
        await cargarFaltas();
    } catch (err) {
        mostrarToast(err.message, 'error');
    }
}

async function inicializarPerfilFaltas() {
    try {
        const resp = await fetch('/api/auth/perfil', { cache: 'no-store' });
        if (!resp.ok) { window.location.href = '/login'; return false; }
        const { usuario } = await resp.json();
        esAsesoraFaltas = usuario.rol === 'ASESORA';
        document.body.classList.add(esAsesoraFaltas ? 'portal-asesora' : 'portal-brigadista');

        const visibles = esAsesoraFaltas
            ? ['tituloNavAsesora', 'navHistorialAdmin', 'navPadronAdmin', 'navFaltasAdmin', 'navDocumentosAdmin', 'navConfiguracionQR', 'navUsuariosAdmin']
            : ['tituloNavBrigadista', 'navAsistencia', 'navMisRegistros', 'navMisFaltas', 'navMisDocumentos'];
        visibles.forEach(id => { const el = document.getElementById(id); if (el) el.hidden = false; });

        if (esAsesoraFaltas) {
            document.getElementById('filtroFaltas').hidden = false;
            document.getElementById('colMatriculaFalta').hidden = false;
            document.getElementById('grupoEvidenciaFalta').hidden = true;
            document.getElementById('descTablaFaltas').textContent = 'Revisa las faltas enviadas por los brigadistas para aceptar o rechazar';
        } else {
            document.getElementById('tituloFaltas').textContent = 'Mis Faltas';
            document.getElementById('descTablaFaltas').textContent = '';
            document.getElementById('grupoMatriculaFalta').hidden = true;
            document.getElementById('grupoTipoFalta').hidden = true;
            document.getElementById('faltaMotivo').required = true;
        }
        const vista = new URLSearchParams(window.location.search).get('vista') || 'consultar';
        if (vista === 'registrar') {
            abrirFormFalta();
            document.getElementById('seccionListaFaltas').hidden = true;
        } else {
            document.getElementById('contenedorFormFalta').classList.remove('visible');
            document.getElementById('seccionListaFaltas').hidden = false;
        }
        document.getElementById('nombreUsuario').textContent = usuario.nombreCompleto;
        document.getElementById('rolUsuario').textContent = esAsesoraFaltas ? 'Asesora' : 'Brigadista';
        document.getElementById('avatarUsuario').textContent = usuario.nombreCompleto.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
        return true;
    } catch {
        window.location.href = '/login';
        return false;
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const btnToggle = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (btnToggle && sidebar) {
        btnToggle.addEventListener('click', () => sidebar.classList.toggle('abierta'));
        document.addEventListener('click', e => {
            if (sidebar.classList.contains('abierta') && !sidebar.contains(e.target) && e.target !== btnToggle)
                sidebar.classList.remove('abierta');
        });
    }

    const ok = await inicializarPerfilFaltas();
    if (!ok) return;

    await cargarFaltas();
    document.getElementById('btnMostrarFormFalta')?.addEventListener('click', abrirFormFalta);
    document.getElementById('btnCancelarFalta')?.addEventListener('click', cerrarFormFalta);
    document.getElementById('btnCancelarFalta2')?.addEventListener('click', cerrarFormFalta);
    document.getElementById('formNuevaFalta')?.addEventListener('submit', guardarFalta);
    document.getElementById('formJustificarFalta')?.addEventListener('submit', enviarJustificacion);
    document.getElementById('formRechazarFalta')?.addEventListener('submit', confirmarRechazoFalta);
    document.getElementById('btnRefrescarFaltas').addEventListener('click', cargarFaltas);
    document.getElementById('filtroFaltas')?.addEventListener('input', aplicarFiltroFaltas);
});
