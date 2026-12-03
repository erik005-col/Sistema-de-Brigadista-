// SIGEB - Encabezado institucional UAS, perfil y barra lateral ocultable
document.addEventListener('DOMContentLoaded', async () => {
    const layout = document.querySelector('.app-layout');
    if (layout && !document.querySelector('.uas-header')) {
        const header = document.createElement('div');
        header.className = 'uas-header';
        header.innerHTML = `
            <div class="uas-header-top">
                <div class="uas-header-titulo">Universidad Autónoma de Sinaloa</div>
            </div>
            <div class="uas-header-gold">Dirección General de Servicio Social</div>
            <div class="uas-header-userbar">
                <div class="uas-userbar-izq">
                    <button type="button" id="btnUasToggleMenu" class="uas-btn-menu" aria-label="Mostrar u ocultar menú">☰ Menú</button>
                    <span class="uas-user-dato" id="uasUsuarioBarra">Cargando…</span>
                </div>
            </div>
        `;
        layout.parentNode.insertBefore(header, layout);

        if (window.innerWidth < 992) layout.classList.add('sidebar-oculta');

        document.getElementById('btnUasToggleMenu').addEventListener('click', () => {
            layout.classList.toggle('sidebar-oculta');
        });
    }

    // Agregar "Mi Perfil" arriba y "Cerrar Sesión" justo debajo de los apartados en la barra lateral
    const nav = document.querySelector('.sidebar-nav');
    if (nav) {
        if (!nav.querySelector('a[href="/perfil"]')) {
            const liPerfil = document.createElement('li');
            liPerfil.innerHTML = `<a href="/perfil" class="sidebar-nav-link">Mi Perfil</a>`;
            nav.insertBefore(liPerfil, nav.firstChild);
        }
        if (!nav.querySelector('#btnUasCerrarSesionNav')) {
            const liSalir = document.createElement('li');
            liSalir.innerHTML = `<a href="#" id="btnUasCerrarSesionNav" class="sidebar-nav-link sidebar-nav-salir">Cerrar Sesión</a>`;
            nav.appendChild(liSalir);
            document.getElementById('btnUasCerrarSesionNav').addEventListener('click', async (e) => {
                e.preventDefault();
                try { await fetch('/api/auth/logout', { method: 'POST' }); } catch {}
                localStorage.removeItem('sigeb_usuario');
                window.location.href = '/login';
            });
        }
    }

    // Cargar datos reales del usuario en la barra superior y armar submenú de Faltas
    try {
        const resp = await fetch('/api/auth/perfil', { cache: 'no-store' });
        if (resp.ok) {
            const { usuario } = await resp.json();
            const barra = document.getElementById('uasUsuarioBarra');
            if (barra && usuario) {
                if (usuario.rol === 'ASESORA') {
                    barra.textContent = `ASESORA: ${usuario.nombreCompleto.toUpperCase()}`;
                } else {
                    barra.textContent = `ALUMNO: ${usuario.nombreCompleto.toUpperCase()}   CUENTA: ${usuario.matricula || usuario.identificador || ''}`;
                }
            }

            if (nav && usuario) {
                const linksFaltas = nav.querySelectorAll('a[href="/faltas"]');
                const vistaActual = new URLSearchParams(window.location.search).get('vista') || 'consultar';
                const enFaltas = window.location.pathname === '/faltas';
                linksFaltas.forEach(link => {
                    const li = link.closest('li');
                    if (!li || li.querySelector('.sidebar-submenu')) return;
                    const sub = document.createElement('ul');
                    sub.className = 'sidebar-submenu';
                    sub.hidden = !enFaltas;

                    const opciones = usuario.rol === 'ASESORA'
                        ? [
                            { href: '/faltas?vista=consultar', texto: 'Consultar faltas', vista: 'consultar' }
                        ]
                        : [
                            { href: '/faltas?vista=registrar', texto: 'Registrar falta', vista: 'registrar' },
                            { href: '/faltas?vista=consultar', texto: 'Consultar falta', vista: 'consultar' }
                        ];

                    opciones.forEach(op => {
                        const subLi = document.createElement('li');
                        const activo = enFaltas && vistaActual === op.vista ? ' active' : '';
                        subLi.innerHTML = `<a href="${op.href}" class="sidebar-nav-link${activo}">${op.texto}</a>`;
                        sub.appendChild(subLi);
                    });

                    li.appendChild(sub);
                    link.addEventListener('click', (e) => {
                        e.preventDefault();
                        sub.hidden = !sub.hidden;
                    });
                });
            }
        }
    } catch {}
});
