import { api } from "./api.js";

import {
    MAGNITUDES,
    UNIDADES,
    UNIDADES_POR_TIPO,
    crear,
    icono,
    filaVacia,
    formatearFecha,
    formatearValor,
    llenarSelect,
    mostrarMensaje,
    nombreUbicacion
} from "./monitoreo.js";

const campo = id => document.getElementById(id);

let sensores = [];
let idEdicion = null;

const ubicacion = () =>
    document.querySelector("input[name=ubicacion]:checked").value;

function mostrarUnidades(unidadActual) {
    const unidades = UNIDADES_POR_TIPO[campo("kind").value] ?? [];

    llenarSelect(
        campo("unit"),
        unidades.map(u => [u, `${UNIDADES[u].nombre} (${UNIDADES[u].simbolo})`])
    );

    if (unidades.includes(unidadActual)) {
        campo("unit").value = unidadActual;
    }
}

function mostrarUbicacion() {
    const enFinca = ubicacion() === "farm";

    campo("grupoFinca").classList.toggle("d-none", !enFinca);
    campo("grupoTransporte").classList.toggle("d-none", enFinca);
    campo("farmId").required = enFinca;
    campo("carrierId").required = !enFinca;
}

function bloquearMedicion(bloquear) {
    campo("kind").disabled = bloquear;
    campo("unit").disabled = bloquear;
    campo("avisoLecturas").classList.toggle("d-none", !bloquear);
}

function limpiarFormulario() {
    campo("formulario").reset();
    idEdicion = null;
    campo("tituloFormulario").textContent = "Registrar sensor";
    campo("btnGuardar").textContent = "Guardar sensor";
    bloquearMedicion(false);
    mostrarUnidades();
    mostrarUbicacion();
}

async function editar(id) {
    try {
        const sensor = await api.buscar("sensors", id);

        limpiarFormulario();

        idEdicion = id;
        campo("serialNumber").value = sensor.serialNumber;
        campo("kind").value = sensor.kind;
        mostrarUnidades(sensor.unit);

        campo(sensor.farmId ? "ubicacionFinca" : "ubicacionTransporte").checked = true;
        campo("farmId").value = sensor.farmId ?? "";
        campo("carrierId").value = sensor.carrierId ?? "";
        mostrarUbicacion();

        bloquearMedicion(Boolean(sensor.lastReading));

        campo("tituloFormulario").textContent = `Editar sensor ${sensor.serialNumber}`;
        campo("btnGuardar").textContent = "Actualizar sensor";
        campo("formulario").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

async function eliminar(sensor) {
    if (!confirm(`¿Eliminar el sensor ${sensor.serialNumber}?`)) return;

    try {
        await api.eliminar("sensors", sensor._id);

        if (idEdicion === sensor._id) limpiarFormulario();

        await cargarSensores();
        mostrarMensaje("Sensor eliminado correctamente");
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

function filaSensor(sensor) {
    const magnitud = MAGNITUDES[sensor.kind];
    const enFinca = Boolean(sensor.farmId);

    return crear("tr", {},
        crear("td", { textContent: sensor.serialNumber }),
        crear("td", {},
            crear("span", { className: "status-badge status-active" },
                icono(magnitud.icono), magnitud.nombre),
            crear("div", {
                className: "small text-muted mt-1",
                textContent: `${UNIDADES[sensor.unit].nombre} (${UNIDADES[sensor.unit].simbolo})`
            })
        ),
        crear("td", {},
            icono(enFinca ? "bi-geo-alt" : "bi-truck"),
            ` ${nombreUbicacion(sensor)}`,
            crear("div", {
                className: "small text-muted",
                textContent: enFinca ? "Finca" : "Vehículo de transporte"
            })
        ),
        crear("td", {}, sensor.lastReading
            ? [
                crear("strong", {
                    textContent: formatearValor(sensor.lastReading.value, sensor.unit)
                }),
                crear("div", {
                    className: "small text-muted",
                    textContent: formatearFecha(sensor.lastReading.recordedAt)
                })
            ]
            : crear("span", { className: "status-badge status-neutral", textContent: "Sin lecturas" })
        ),
        crear("td", {},
            crear("div", { className: "acciones-crud" },
                crear("a", {
                    className: "btn btn-outline-success btn-sm",
                    href: `sensor-readings.html?sensorId=${sensor._id}`
                }, icono("bi-activity"), " Lecturas"),
                crear("button", {
                    type: "button",
                    className: "btn btn-warning btn-sm",
                    textContent: "Editar",
                    onclick: () => editar(sensor._id)
                }),
                crear("button", {
                    type: "button",
                    className: "btn btn-danger btn-sm",
                    textContent: "Eliminar",
                    onclick: () => eliminar(sensor)
                })
            )
        )
    );
}

function mostrarTabla() {
    const texto = campo("buscador").value.trim().toLowerCase();
    const magnitud = campo("filtroMagnitud").value;

    const visibles = sensores.filter(s =>
        (!magnitud || s.kind === magnitud) &&
        `${s.serialNumber} ${nombreUbicacion(s)}`.toLowerCase().includes(texto)
    );

    campo("tablaSensores").replaceChildren(...(visibles.length
        ? visibles.map(filaSensor)
        : [filaVacia(5, "No hay sensores que coincidan con la búsqueda")]));
}

function mostrarEstadisticas() {
    campo("totalSensores").textContent = sensores.length;
    campo("totalFincas").textContent = sensores.filter(s => s.farmId).length;
    campo("totalTransporte").textContent = sensores.filter(s => s.carrierId).length;
    campo("totalConLecturas").textContent = sensores.filter(s => s.lastReading).length;
}

async function cargarSensores() {
    sensores = await api.listar("sensors");
    mostrarEstadisticas();
    mostrarTabla();
}

async function cargarCatalogos() {
    const [fincas, organizaciones] = await Promise.all([
        api.listar("farms"),
        api.listar("organizations")
    ]);

    llenarSelect(
        campo("farmId"),
        fincas.map(f => [f._id, f.name]),
        "Seleccione una finca"
    );

    llenarSelect(
        campo("carrierId"),
        organizaciones.map(o => [o._id, o.tradeName || o.legalName]),
        "Seleccione una organización"
    );

    const magnitudes = Object.entries(MAGNITUDES).map(([valor, m]) => [valor, m.nombre]);

    llenarSelect(campo("kind"), magnitudes);
    llenarSelect(campo("filtroMagnitud"), magnitudes, "Todas las magnitudes");
}

campo("formulario").addEventListener("submit", async evento => {
    evento.preventDefault();

    const enFinca = ubicacion() === "farm";

    const datos = {
        serialNumber: campo("serialNumber").value.trim(),
        kind: campo("kind").value,
        unit: campo("unit").value,
        farmId: enFinca ? campo("farmId").value : "",
        carrierId: enFinca ? "" : campo("carrierId").value
    };

    campo("btnGuardar").disabled = true;

    try {
        if (idEdicion) {
            await api.actualizar("sensors", idEdicion, datos);
        } else {
            await api.crear("sensors", datos);
        }

        const texto = idEdicion
            ? "Sensor actualizado correctamente"
            : "Sensor registrado correctamente";

        limpiarFormulario();
        await cargarSensores();
        mostrarMensaje(texto);
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    } finally {
        campo("btnGuardar").disabled = false;
    }
});

campo("kind").addEventListener("change", () => mostrarUnidades());

document.querySelectorAll("input[name=ubicacion]")
    .forEach(opcion => opcion.addEventListener("change", mostrarUbicacion));

campo("btnLimpiar").addEventListener("click", limpiarFormulario);
campo("buscador").addEventListener("input", mostrarTabla);
campo("filtroMagnitud").addEventListener("change", mostrarTabla);

try {
    await cargarCatalogos();
    limpiarFormulario();
    await cargarSensores();
} catch (error) {
    mostrarMensaje(error.message, "danger");
}
