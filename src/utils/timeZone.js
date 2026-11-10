const TIMEZONE_SINALOA = 'America/Mazatlan';

function obtenerPartesSinaloa(fecha = new Date()) {
    const partes = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE_SINALOA,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(fecha);
    return Object.fromEntries(partes.filter(parte => parte.type !== 'literal').map(parte => [parte.type, parte.value]));
}

function obtenerFechaActualSinaloa(fecha = new Date()) {
    const p = obtenerPartesSinaloa(fecha);
    return `${p.year}-${p.month}-${p.day}`;
}

function obtenerHoraActualSinaloa(fecha = new Date()) {
    const p = obtenerPartesSinaloa(fecha);
    return `${p.hour}:${p.minute}:${p.second}`;
}

function obtenerFechaHoraISO(fecha = new Date()) {
    return fecha.toISOString();
}

function calcularDiferenciaHoras(horaInicio, horaFin) {
    if (!horaInicio || !horaFin) return 0;
    const convertir = valor => {
        const coincidencia = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(valor);
        if (!coincidencia) return null;
        const [, h, m, s = '0'] = coincidencia;
        if (+h > 23 || +m > 59 || +s > 59) return null;
        return (+h * 3600) + (+m * 60) + (+s);
    };
    const inicio = convertir(horaInicio);
    const fin = convertir(horaFin);
    if (inicio === null || fin === null) return 0;
    let segundos = fin - inicio;
    if (segundos < 0) segundos += 24 * 60 * 60;
    return Math.round((segundos / 3600) * 100) / 100;
}

module.exports = {
    TIMEZONE_SINALOA,
    obtenerFechaActualSinaloa,
    obtenerHoraActualSinaloa,
    obtenerFechaHoraISO,
    calcularDiferenciaHoras
};
