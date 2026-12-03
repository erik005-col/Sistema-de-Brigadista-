/* SIGEB - Módulo de Documentos y Evidencias */
'use strict';

let esAsesoraDoc = false;
let docsCompletos = [];

function mostrarToastDoc(mensaje, tipo = 'exito') {
    const colores = { exito: '#059669', error: '#dc2626', info: '#2563eb' };
    const id = 'toast-doc-' + Date.now();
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
    document.getElementById('toastContenedorDocs').appendChild(div);
    setTimeout(() => div.remove(), 5000);
}

function etiquetaTipoDoc(tipo) {
    const mapa = {
        EVIDENCIA: 'Evidencia',
        JUSTIFICANTE: 'Justificante',
        REPORTE_MENSUAL: 'Reporte mensual',
        CONSTANCIA: 'Constancia',
        OTRO: 'Otro'
    };
    return mapa[tipo] || tipo;
}

function badgeEstadoDoc(estado) {
    const mapa = {
        PENDIENTE: '<span class="badge-doc badge-doc-pendiente">Pendiente</span>',
        APROBADO:  '<span class="badge-doc badge-doc-aprobado">Aprobado</span>',
        RECHAZADO: '<span class="badge-doc badge-doc-rechazado">Rechazado</span>'
    };
    return mapa[estado] || `<span class="badge-doc badge-doc-pendiente">${estado}</span>`;
}

function renderTablaDocs(lista) {
    const tbody = document.getElementById('cuerpoTablaDocs');
    const sub = document.getElementById('subtituloListaDocs');
    sub.textContent = `${lista.length} documento${lista.length === 1 ? '' : 's'}`;
    if (!lista.length) {
        tbody.innerHTML = `<tr><td colspan="${esAsesoraDoc ? 5 : 4}" class="text-center text-muted py-4">No hay documentos cargados todavía.</td></tr>`;
        return;
    }

    const fragment = document.createDocumentFragment();
    lista.forEach(doc => {
        const tr = document.createElement('tr');
        if (esAsesoraDoc) {
            const tdMat = document.createElement('td');
            const strong = document.createElement('strong');
            strong.textContent = doc.matricula;
            tdMat.appendChild(strong);
            tr.appendChild(tdMat);
        }

        const tdArchivo = document.createElement('td');
        const link = document.createElement('a');
        link.href = doc.url;
        link.target = '_blank';
        link.rel = 'noopener';
        link.className = 'fw-semibold text-decoration-none';
        link.textContent = doc.nombreOriginal;
        tdArchivo.appendChild(link);
        if (doc.descripcion) {
            const desc = document.createElement('div');
            desc.className = 'text-muted small';
            desc.textContent = doc.descripcion;
            tdArchivo.appendChild(desc);
        }

        const tdTipo = document.createElement('td');
        tdTipo.textContent = etiquetaTipoDoc(doc.tipo);

        const tdEstado = document.createElement('td');
        tdEstado.innerHTML = badgeEstadoDoc(doc.estado);
        if (doc.observacionRevision) {
            const obs = document.createElement('div');
            obs.className = doc.estado === 'RECHAZADO' ? 'text-danger small mt-1' : 'text-muted small mt-1';
            obs.textContent = `Motivo: ${doc.observacionRevision}`;
            tdEstado.appendChild(obs);
        }

        const tdAcciones = document.createElement('td');
        tdAcciones.className = 'text-end text-nowrap';
        const verBtn = document.createElement('a');
        verBtn.href = doc.url;
        verBtn.target = '_blank';
        verBtn.rel = 'noopener';
        verBtn.className = 'btn btn-sm btn-sigeb-secundario me-1';
        verBtn.textContent = 'Ver';
        tdAcciones.appendChild(verBtn);

        if (esAsesoraDoc && doc.estado === 'PENDIENTE') {
            const btnOk = document.createElement('button');
            btnOk.type = 'button';
            btnOk.className = 'btn btn-sm btn-success me-1';
            btnOk.textContent = 'Aprobar';
            btnOk.addEventListener('click', () => revisarDocumento(doc.id, 'APROBADO'));

            const btnNo = document.createElement('button');
            btnNo.type = 'button';
            btnNo.className = 'btn btn-sm btn-outline-danger';
            btnNo.textContent = 'Rechazar';
            btnNo.addEventListener('click', () => abrirModalRechazo(doc));

            tdAcciones.append(btnOk, btnNo);
        }

        tr.append(tdArchivo, tdTipo, tdEstado, tdAcciones);
        fragment.appendChild(tr);
    });
    tbody.replaceChildren(fragment);
}

function abrirModalRechazo(doc) {
    document.getElementById('rechazarDocId').value = doc.id;
    document.getElementById('rechazarDocNombre').textContent = `Archivo: ${doc.nombreOriginal} (${doc.matricula})`;
    document.getElementById('rechazarDocMotivo').value = '';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalRechazarDoc')).show();
}

async function confirmarRechazo(e) {
    e.preventDefault();
    const id = document.getElementById('rechazarDocId').value;
    const motivo = document.getElementById('rechazarDocMotivo').value.trim();
    if (!motivo) {
        mostrarToastDoc('Escribe el motivo por el cual se rechaza el documento.', 'error');
        return;
    }
    const btn = document.getElementById('btnConfirmarRechazoDoc');
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    try {
        await revisarDocumento(id, 'RECHAZADO', motivo);
        bootstrap.Modal.getInstance(document.getElementById('modalRechazarDoc'))?.hide();
    } finally {
        btn.disabled = false;
        btn.textContent = 'Confirmar rechazo';
    }
}

async function cargarDocumentos() {
    try {
        const resp = await fetch('/api/documentos', { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        docsCompletos = await resp.json();
        aplicarFiltroDocs();
    } catch (err) {
        document.getElementById('cuerpoTablaDocs').innerHTML =
            `<tr><td colspan="5" class="text-center text-danger py-4">No se pudieron cargar los documentos: ${err.message}</td></tr>`;
    }
}

function aplicarFiltroDocs() {
    const texto = (document.getElementById('filtroDocs')?.value || '').toLowerCase().trim();
    if (!texto) { renderTablaDocs(docsCompletos); return; }
    renderTablaDocs(docsCompletos.filter(d =>
        `${d.matricula} ${d.nombreOriginal} ${d.tipo} ${d.descripcion || ''}`.toLowerCase().includes(texto)
    ));
}

async function revisarDocumento(id, estado, observacionRevision = '') {
    try {
        const resp = await fetch(`/api/documentos/${encodeURIComponent(id)}/estado`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ estado, observacionRevision })
        });
        const json = await resp.json();
        if (!resp.ok || !json.exito) throw new Error(json.mensaje || 'No fue posible actualizar.');
        mostrarToastDoc(`Documento marcado como ${estado.toLowerCase()}.`, 'exito');
        await cargarDocumentos();
    } catch (err) {
        mostrarToastDoc(err.message, 'error');
    }
}

async function subirDocumento(e) {
    e.preventDefault();
    const archivoInput = document.getElementById('docArchivo');
    if (!archivoInput.files || !archivoInput.files.length) {
        mostrarToastDoc('Selecciona un archivo PDF, JPG o PNG.', 'error');
        return;
    }
    const btn = document.getElementById('btnSubirDoc');
    btn.disabled = true;
    btn.textContent = 'Subiendo…';

    const formData = new FormData();
    formData.append('archivo', archivoInput.files[0]);
    formData.append('tipo', document.getElementById('docTipo').value);
    formData.append('descripcion', document.getElementById('docDescripcion').value.trim());

    try {
        const resp = await fetch('/api/documentos', { method: 'POST', body: formData });
        const json = await resp.json();
        if (!resp.ok || !json.exito) throw new Error(json.mensaje || 'No se pudo subir el archivo.');
        mostrarToastDoc('Documento subido correctamente.', 'exito');
        document.getElementById('formSubirDoc').reset();
        await cargarDocumentos();
    } catch (err) {
        mostrarToastDoc(err.message, 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Subir documento';
    }
}

async function inicializarPerfilDocs() {
    try {
        const resp = await fetch('/api/auth/perfil', { cache: 'no-store' });
        if (!resp.ok) { window.location.href = '/login'; return false; }
        const { usuario } = await resp.json();
        esAsesoraDoc = usuario.rol === 'ASESORA';
        document.body.classList.add(esAsesoraDoc ? 'portal-asesora' : 'portal-brigadista');

        const visibles = esAsesoraDoc
            ? ['tituloNavAsesora', 'navHistorialAdmin', 'navPadronAdmin', 'navFaltasAdmin', 'navDocumentosAdmin', 'navConfiguracionQR', 'navUsuariosAdmin']
            : ['tituloNavBrigadista', 'navAsistencia', 'navMisRegistros', 'navMisFaltas', 'navMisDocumentos'];
        visibles.forEach(id => { const el = document.getElementById(id); if (el) el.hidden = false; });

        if (esAsesoraDoc) {
            document.getElementById('docLayout')?.classList.add('solo-revision');
            document.getElementById('colMatriculaDoc').hidden = false;
            document.getElementById('filtroDocs').hidden = false;
        } else {
            document.getElementById('tarjetaSubirDoc').hidden = false;
        }
        document.getElementById('nombreUsuario').textContent = usuario.nombreCompleto;
        document.getElementById('rolUsuario').textContent = esAsesoraDoc ? 'Asesora' : 'Brigadista';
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
    if (btnToggle && sidebar) btnToggle.addEventListener('click', () => sidebar.classList.toggle('abierta'));

    const ok = await inicializarPerfilDocs();
    if (!ok) return;

    await cargarDocumentos();
    document.getElementById('formSubirDoc')?.addEventListener('submit', subirDocumento);
    document.getElementById('formRechazarDoc')?.addEventListener('submit', confirmarRechazo);
    document.getElementById('btnRefrescarDocs').addEventListener('click', cargarDocumentos);
    document.getElementById('filtroDocs')?.addEventListener('input', aplicarFiltroDocs);
});
