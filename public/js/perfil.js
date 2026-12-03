/* SIGEB - Mi Perfil (Asesora y Brigadista) */
'use strict';

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const resp = await fetch('/api/auth/perfil', { cache: 'no-store' });
        if (!resp.ok) { window.location.href = '/login'; return; }
        const { usuario } = await resp.json();
        const esAsesora = usuario.rol === 'ASESORA';

        const visibles = esAsesora
            ? ['navPerfilAdmin', 'navHistorialAdmin', 'navPadronAdmin', 'navFaltasAdmin', 'navDocumentosAdmin', 'navConfiguracionQR', 'navUsuariosAdmin']
            : ['navPerfilBrig', 'navAsistencia', 'navMisRegistros', 'navMisFaltas', 'navMisDocumentos'];
        visibles.forEach(id => { const el = document.getElementById(id); if (el) el.hidden = false; });

        document.getElementById('perfilRolTitulo').textContent = esAsesora ? 'Perfil de la Asesora' : 'Perfil del Brigadista';
        document.getElementById('lblIdentificador').textContent = esAsesora ? 'Correo / Usuario' : 'Matrícula';
        document.getElementById('perfilIdentificador').value = usuario.matricula || usuario.correo || usuario.identificador || '';
        document.getElementById('perfilNombre').value = usuario.nombreCompleto || '';

        if (esAsesora) {
            document.getElementById('grupoCargo').hidden = false;
            document.getElementById('perfilCargo').value = usuario.cargo || '';
        } else {
            document.getElementById('grupoCarrera').hidden = false;
            document.getElementById('perfilCarrera').value = usuario.carrera || '';
            const estResp = await fetch('/api/asistencia/estado/me', { cache: 'no-store' });
            if (estResp.ok) {
                const est = await estResp.json();
                document.getElementById('grupoHorasBrig').hidden = false;
                document.getElementById('perfilHoras').value = `${est.horasAcumuladas || 0} / ${est.horasRequeridas || 480} hrs`;
            }
        }

        document.getElementById('formPerfil').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnGuardarPerfil');
            const msg = document.getElementById('mensajePerfil');
            btn.disabled = true;
            btn.textContent = 'Guardando…';
            msg.textContent = '';

            const body = {
                nombreCompleto: document.getElementById('perfilNombre').value.trim(),
                ...(esAsesora ? { cargo: document.getElementById('perfilCargo').value.trim() } : { carrera: document.getElementById('perfilCarrera').value.trim() }),
                ...(document.getElementById('perfilPassword').value ? { password: document.getElementById('perfilPassword').value } : {})
            };

            try {
                const r = await fetch('/api/auth/perfil', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const j = await r.json();
                if (!r.ok || !j.exito) throw new Error(j.mensaje || 'No se pudo actualizar.');
                msg.textContent = 'Perfil actualizado correctamente.';
                msg.className = 'small fw-semibold mb-2 text-success';
                document.getElementById('perfilPassword').value = '';
                const barra = document.getElementById('uasUsuarioBarra');
                if (barra) {
                    barra.textContent = esAsesora
                        ? `ASESORA: ${j.usuario.nombreCompleto.toUpperCase()}`
                        : `ALUMNO: ${j.usuario.nombreCompleto.toUpperCase()}   CUENTA: ${j.usuario.matricula || ''}`;
                }
            } catch (err) {
                msg.textContent = err.message;
                msg.className = 'small fw-semibold mb-2 text-danger';
            } finally {
                btn.disabled = false;
                btn.textContent = 'Guardar cambios';
            }
        });
    } catch {
        window.location.href = '/login';
    }
});
