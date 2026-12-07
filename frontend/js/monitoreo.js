// Utilidades de las pantallas de sensores, lecturas y escaneos QR.

export const MAGNITUDES = {
    temperature: { nombre: "Temperatura", icono: "bi-thermometer-half" },
    relative_humidity: { nombre: "Humedad relativa", icono: "bi-droplet-half" },
    soil_moisture: { nombre: "Humedad del suelo", icono: "bi-moisture" },
    light_intensity: { nombre: "Intensidad de luz", icono: "bi-brightness-high" }
};

export const UNIDADES = {
    celsius: { nombre: "Grados Celsius", simbolo: "°C" },
    fahrenheit: { nombre: "Grados Fahrenheit", simbolo: "°F" },
    percent: { nombre: "Porcentaje", simbolo: "%" },
    lux: { nombre: "Lux", simbolo: "lx" }
};

// Mismos catálogos que backend/src/config/monitoreo.js (la API es quien valida).
export const UNIDADES_POR_TIPO = {
    temperature: ["celsius", "fahrenheit"],
    relative_humidity: ["percent"],
    soil_moisture: ["percent"],
    light_intensity: ["lux"]
};

export const RANGOS_POR_UNIDAD = {
    celsius: { min: -40, max: 85 },
    fahrenheit: { min: -40, max: 185 },
    percent: { min: 0, max: 100 },
    lux: { min: 0, max: 200000 }
};

export const DISPOSITIVOS = {
    mobile: { nombre: "Celular", icono: "bi-phone" },
    tablet: { nombre: "Tableta", icono: "bi-tablet" },
    desktop: { nombre: "Computadora", icono: "bi-laptop" },
    unknown: { nombre: "Desconocido", icono: "bi-question-circle" }
};

// Crea elementos sin innerHTML para que ningún dato se interprete como HTML.
export function crear(etiqueta, propiedades = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);

    for (const [clave, valor] of Object.entries(propiedades)) {
        if (valor === undefined || valor === null || valor === false) continue;

        if (clave.startsWith("on")) {
            nodo.addEventListener(clave.slice(2), valor);
        } else if (clave in nodo) {
            nodo[clave] = valor;
        } else {
            nodo.setAttribute(clave, valor);
        }
    }

    nodo.append(...hijos.flat().filter(h => h !== null && h !== undefined && h !== false));

    return nodo;
}

export const icono = clase => crear("i", { className: `bi ${clase}` });

export function mostrarMensaje(texto, tipo = "success") {
    const mensaje = document.getElementById("mensaje");

    mensaje.className = `alert alert-${tipo}`;
    mensaje.textContent = texto;
    mensaje.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Las fechas sin hora (cosecha, vencimiento) se guardan a medianoche UTC,
// así que se muestran en UTC para no correr el día (igual que certifications.js).
export function formatearFecha(fecha, conHora = true) {
    if (!fecha) return "—";

    return new Date(fecha).toLocaleString("es-CR", conHora
        ? { dateStyle: "medium", timeStyle: "short" }
        : { dateStyle: "medium", timeZone: "UTC" });
}

export function formatearNumero(valor, decimales = 1) {
    return new Intl.NumberFormat("es-CR", {
        minimumFractionDigits: decimales,
        maximumFractionDigits: decimales
    }).format(valor);
}

export function formatearValor(valor, unidad) {
    if (valor === null || valor === undefined) return "—";

    const decimales = unidad === "lux" ? 0 : 1;

    return `${formatearNumero(valor, decimales)} ${UNIDADES[unidad]?.simbolo ?? ""}`.trim();
}

// Valor de un <input type="datetime-local"> en la hora del navegador.
export function aFechaLocal(fecha = new Date()) {
    const momento = new Date(fecha);

    return new Date(momento.getTime() - momento.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
}

export function nombreUbicacion(sensor) {
    if (sensor.farmId) {
        return sensor.farm?.name ?? "Finca eliminada";
    }

    return sensor.carrier?.tradeName ?? sensor.carrier?.legalName ?? "Organización eliminada";
}

export function llenarSelect(select, opciones, textoVacio) {
    select.replaceChildren(
        ...(textoVacio ? [crear("option", { value: "", textContent: textoVacio })] : []),
        ...opciones.map(([valor, texto]) => crear("option", { value: valor, textContent: texto }))
    );
}

// Fila con un mensaje cuando la tabla no tiene datos.
export function filaVacia(columnas, texto) {
    return crear("tr", {}, crear("td", {
        colSpan: columnas,
        className: "text-center text-muted py-4",
        textContent: texto
    }));
}
