import { api } from "./api.js";

import {
    MAGNITUDES,
    RANGOS_POR_UNIDAD,
    UNIDADES,
    aFechaLocal,
    crear,
    filaVacia,
    formatearFecha,
    formatearNumero,
    formatearValor,
    llenarSelect,
    mostrarMensaje,
    nombreUbicacion
} from "./monitoreo.js";

const campo = id => document.getElementById(id);

let sensores = [];
let sensor = null;
let idEdicion = null;
let grafico = null;

const fechaISO = id => campo(id).value
    ? new Date(campo(id).value).toISOString()
    : undefined;

function limpiarFormulario() {
    campo("formulario").reset();
    campo("recordedAt").value = aFechaLocal();
    idEdicion = null;
    campo("tituloFormulario").textContent = "Registrar lectura";
    campo("btnGuardar").textContent = "Guardar lectura";
}

function mostrarSensor() {
    const { min, max } = RANGOS_POR_UNIDAD[sensor.unit];

    campo("simboloUnidad").textContent = UNIDADES[sensor.unit].simbolo;
    campo("value").min = min;
    campo("value").max = max;
    campo("rangoValor").textContent =
        `Rango aceptado: ${formatearValor(min, sensor.unit)} a ${formatearValor(max, sensor.unit)}`;

    history.replaceState(null, "", `?sensorId=${sensor._id}`);
}

function etiquetaPeriodo(periodo, intervalo) {
    return new Date(periodo).toLocaleString("es-CR", intervalo === "day"
        ? { day: "numeric", month: "short" }
        : { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function dibujarGrafico({ puntos, intervalo }) {
    grafico?.destroy();
    grafico = null;

    campo("graficoVacio").classList.toggle("d-none", puntos.length > 0);
    campo("grafico").classList.toggle("d-none", puntos.length === 0);

    if (!puntos.length) return;

    const simbolo = UNIDADES[sensor.unit].simbolo;
    const linea = (label, datos, color, extra = {}) => ({
        label,
        data: datos,
        borderColor: color,
        backgroundColor: color,
        borderWidth: 2,
        pointRadius: puntos.length > 60 ? 0 : 3,
        tension: 0.3,
        ...extra
    });

    const conjuntos = [
        linea("Promedio", puntos.map(p => p.promedio), "#287747", {
            fill: false
        })
    ];

    // Por hora hay una lectura por punto: mínimo y máximo repetirían el promedio.
    if (intervalo === "day") {
        conjuntos.push(
            linea("Máximo", puntos.map(p => p.maximo), "#c34b42", { borderDash: [6, 4] }),
            linea("Mínimo", puntos.map(p => p.minimo), "#2d6a9f", { borderDash: [6, 4] })
        );
    }

    grafico = new Chart(campo("grafico"), {
        type: "line",
        data: {
            labels: puntos.map(p => etiquetaPeriodo(p.periodo, intervalo)),
            datasets: conjuntos
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
                legend: { position: "bottom" },
                tooltip: {
                    callbacks: {
                        label: c => `${c.dataset.label}: ${formatearNumero(c.parsed.y, 1)} ${simbolo}`
                    }
                }
            },
            scales: {
                y: { title: { display: true, text: `${MAGNITUDES[sensor.kind].nombre} (${simbolo})` } },
                x: { ticks: { maxTicksLimit: 12 } }
            }
        }
    });
}

function mostrarIndicadores(general, periodo) {
    campo("ultimoValor").textContent = formatearValor(general?.ultimoValor, sensor.unit);
    campo("ultimaFecha").textContent = general ? formatearFecha(general.ultimaLectura) : "Sin lecturas";
    campo("promedio").textContent = formatearValor(periodo?.promedio, sensor.unit);
    campo("minimo").textContent = formatearValor(periodo?.minimo, sensor.unit);
    campo("maximo").textContent = formatearValor(periodo?.maximo, sensor.unit);
    campo("totalLecturas").textContent = `${periodo?.totalLecturas ?? 0} lecturas en el período`;
}

async function editar(id) {
    try {
        const lectura = await api.buscar("sensorReadings", id);

        idEdicion = id;
        campo("value").value = lectura.value;
        campo("recordedAt").value = aFechaLocal(lectura.recordedAt);
        campo("tituloFormulario").textContent = "Corregir lectura";
        campo("btnGuardar").textContent = "Actualizar lectura";
        campo("formulario").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

async function eliminar(lectura) {
    if (!confirm(`¿Eliminar la lectura del ${formatearFecha(lectura.recordedAt)}?`)) return;

    try {
        await api.eliminar("sensorReadings", lectura._id);

        if (idEdicion === lectura._id) limpiarFormulario();

        await consultar();
        mostrarMensaje("Lectura eliminada correctamente");
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

function mostrarLecturas(lecturas) {
    campo("tablaLecturas").replaceChildren(...(lecturas.length
        ? lecturas.map(lectura => crear("tr", {},
            crear("td", { textContent: formatearFecha(lectura.recordedAt) }),
            crear("td", {}, crear("strong", {
                textContent: formatearValor(lectura.value, sensor.unit)
            })),
            crear("td", {},
                crear("div", { className: "acciones-crud" },
                    crear("button", {
                        type: "button",
                        className: "btn btn-warning btn-sm",
                        textContent: "Editar",
                        onclick: () => editar(lectura._id)
                    }),
                    crear("button", {
                        type: "button",
                        className: "btn btn-danger btn-sm",
                        textContent: "Eliminar",
                        onclick: () => eliminar(lectura)
                    })
                )
            )
        ))
        : [filaVacia(3, "No hay lecturas en el período seleccionado")]));
}

async function consultar() {
    if (!sensor) return;

    const filtros = new URLSearchParams({
        sensorId: sensor._id,
        interval: campo("intervalo").value
    });

    if (fechaISO("desde")) filtros.set("from", fechaISO("desde"));
    if (fechaISO("hasta")) filtros.set("to", fechaISO("hasta"));

    const serie = await api.consultar(`sensorReadings/series?${filtros}`);

    const rango = new URLSearchParams({
        sensorId: sensor._id,
        from: serie.desde,
        to: serie.hasta
    });

    const [[general], [periodo], lecturas] = await Promise.all([
        api.consultar(`sensorReadings/stats?sensorId=${sensor._id}`),
        api.consultar(`sensorReadings/stats?${rango}`),
        api.consultar(`sensorReadings?${rango}&limit=200`)
    ]);

    campo("descripcionPeriodo").textContent =
        `${MAGNITUDES[sensor.kind].nombre} en ${nombreUbicacion(sensor)}, ` +
        `del ${formatearFecha(serie.desde)} al ${formatearFecha(serie.hasta)} ` +
        `(${serie.intervalo === "day" ? "promedio por día" : "por hora"}).`;

    mostrarIndicadores(general, periodo);
    dibujarGrafico(serie);
    mostrarLecturas(lecturas);
}

async function seleccionarSensor() {
    sensor = sensores.find(s => s._id === campo("sensorId").value) ?? null;

    if (!sensor) return;

    limpiarFormulario();
    mostrarSensor();

    try {
        await consultar();
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

campo("formulario").addEventListener("submit", async evento => {
    evento.preventDefault();

    const datos = {
        value: Number(campo("value").value),
        recordedAt: fechaISO("recordedAt")
    };

    campo("btnGuardar").disabled = true;

    try {
        if (idEdicion) {
            await api.actualizar("sensorReadings", idEdicion, datos);
        } else {
            await api.crear("sensorReadings", { sensorId: sensor._id, ...datos });
        }

        const texto = idEdicion
            ? "Lectura actualizada correctamente"
            : "Lectura registrada correctamente";

        limpiarFormulario();
        await consultar();
        mostrarMensaje(texto);
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    } finally {
        campo("btnGuardar").disabled = false;
    }
});

campo("sensorId").addEventListener("change", seleccionarSensor);
campo("btnLimpiar").addEventListener("click", limpiarFormulario);

campo("btnConsultar").addEventListener("click", () =>
    consultar().catch(error => mostrarMensaje(error.message, "danger")));

campo("btnRestablecer").addEventListener("click", () => {
    campo("desde").value = "";
    campo("hasta").value = "";
    campo("intervalo").value = "hour";
    consultar().catch(error => mostrarMensaje(error.message, "danger"));
});

try {
    sensores = await api.listar("sensors");

    if (!sensores.length) {
        mostrarMensaje("Todavía no hay sensores registrados.", "warning");
    } else {
        llenarSelect(campo("sensorId"), sensores.map(s => [
            s._id,
            `${s.serialNumber} · ${MAGNITUDES[s.kind].nombre} · ${nombreUbicacion(s)}`
        ]));

        const solicitado = new URLSearchParams(location.search).get("sensorId");

        if (sensores.some(s => s._id === solicitado)) {
            campo("sensorId").value = solicitado;
        }

        await seleccionarSensor();
    }
} catch (error) {
    mostrarMensaje(error.message, "danger");
}
