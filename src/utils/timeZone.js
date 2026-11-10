// Utilidad para manejo de fechas y zona horaria de Sinaloa (America/Mazatlan)
const TIMEZONE_SINALOA = 'America/Mazatlan';

function obtenerFechaActualSinaloa() {
    const ahora = new Date();
    const formateador = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE_SINALOA,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formateador.format(ahora); // Retorna YYYY-MM-DD
}

function obtenerHoraActualSinaloa() {
    const ahora = new Date();
    const formateador = new Intl.DateTimeFormat('es-MX', {
        timeZone: TIMEZONE_SINALOA,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
    return formateador.format(ahora); // Retorna HH:MM:SS
}

function obtenerFechaHoraISO() {
    return new Date().toISOString();
}

function calcularDiferenciaHoras(horaInicio, horaFin) {
    if (!horaInicio || !horaFin) return 0;
    const [h1, m1, s1 = 0] = horaInicio.split(':').map(Number);
    const [h2, m2, s2 = 0] = horaFin.split(':').map(Number);
    
    const segundos1 = (h1 * 3600) + (m1 * 60) + s1;
    const segundos2 = (h2 * 3600) + (m2 * 60) + s2;
    
    let diferenciaSegundos = segundos2 - segundos1;
    if (diferenciaSegundos < 0) {
        diferenciaSegundos = 0;
    }
    
    const horas = diferenciaSegundos / 3600;
    return Math.round(horas * 100) / 100;
}

module.exports = {
    TIMEZONE_SINALOA,
    obtenerFechaActualSinaloa,
    obtenerHoraActualSinaloa,
    obtenerFechaHoraISO,
    calcularDiferenciaHoras
};
