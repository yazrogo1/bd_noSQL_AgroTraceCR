import qrcode from "https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.mjs";

import { api } from "./api.js";

import {
    DISPOSITIVOS,
    aFechaLocal,
    crear,
    icono,
    filaVacia,
    formatearFecha,
    llenarSelect,
    mostrarMensaje
} from "./monitoreo.js";

const campo = id => document.getElementById(id);
const modalQr = new bootstrap.Modal(campo("modalQr"));

let lotes = [];
let idEdicion = null;
let graficoDias = null;
let graficoDispositivos = null;

const codigoLote = lotId =>
    lotes.find(l => l._id === lotId)?.lotCode ?? "Lote eliminado";

function urlTrazabilidad(lote) {
    return new URL(
        `trace.html?token=${encodeURIComponent(lote.qrToken)}`,
        location.href
    ).href;
}

function mostrarQr(lote) {
    const url = urlTrazabilidad(lote);
    const qr = qrcode(0, "M");

    qr.addData(url);
    qr.make();

    const imagen = qr.createDataURL(6, 2);

    campo("tituloQr").textContent = `Código QR · ${lote.lotCode}`;
    campo("imagenQr").src = imagen;
    campo("enlaceQr").textContent = url;
    campo("descargarQr").href = imagen;
    campo("descargarQr").download = `QR-${lote.lotCode}.gif`;
    campo("abrirQr").href = url;

    modalQr.show();
}

function mostrarIndicadores(estadisticas) {
    const { totalEscaneos, conUbicacion } = estadisticas;

    campo("totalEscaneos").textContent = totalEscaneos;
    campo("lotesEscaneados").textContent = estadisticas.porLote.length;
    campo("conUbicacion").textContent = conUbicacion;
    campo("porcentajeUbicacion").textContent = totalEscaneos
        ? `${Math.round((conUbicacion / totalEscaneos) * 100)} % de los escaneos`
        : "Sin escaneos";
    campo("ultimoEscaneo").textContent = formatearFecha(estadisticas.ultimoEscaneo);
}

function dibujarGraficos(estadisticas) {
    graficoDias?.destroy();
    graficoDispositivos?.destroy();

    graficoDias = new Chart(campo("graficoDias"), {
        type: "bar",
        data: {
            labels: estadisticas.porDia.map(d => new Date(d.dia).toLocaleDateString("es-CR", {
                day: "numeric",
                month: "short",
                timeZone: "America/Costa_Rica"
            })),
            datasets: [{
                label: "Escaneos",
                data: estadisticas.porDia.map(d => d.totalEscaneos),
                backgroundColor: "#287747",
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });

    graficoDispositivos = new Chart(campo("graficoDispositivos"), {
        type: "doughnut",
        data: {
            labels: estadisticas.porDispositivo.map(d => DISPOSITIVOS[d.deviceType].nombre),
            datasets: [{
                data: estadisticas.porDispositivo.map(d => d.totalEscaneos),
                backgroundColor: ["#287747", "#2d6a9f", "#e0a325", "#9aa59d"]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "bottom" } }
        }
    });
}

function mostrarLotes(estadisticas) {
    const porLote = new Map(estadisticas.porLote.map(l => [l.lotId, l]));

    campo("tablaLotes").replaceChildren(...(lotes.length
        ? lotes.map(lote => {
            const datos = porLote.get(lote._id);

            return crear("tr", {},
                crear("td", { textContent: lote.lotCode }),
                crear("td", { textContent: datos?.totalEscaneos ?? 0 }),
                crear("td", { textContent: formatearFecha(datos?.ultimoEscaneo) }),
                crear("td", {},
                    crear("div", { className: "acciones-crud" },
                        crear("button", {
                            type: "button",
                            className: "btn btn-outline-success btn-sm",
                            disabled: !lote.qrToken,
                            onclick: () => mostrarQr(lote)
                        }, icono("bi-qr-code"), " Ver QR"),
                        lote.qrToken && crear("a", {
                            className: "btn btn-success btn-sm",
                            href: urlTrazabilidad(lote),
                            target: "_blank",
                            rel: "noopener"
                        }, icono("bi-box-arrow-up-right"), " Página pública")
                    )
                )
            );
        })
        : [filaVacia(4, "No hay lotes registrados")]));
}

function textoUbicacion(escaneo) {
    if (!escaneo.location) {
        return crear("span", { className: "text-muted", textContent: "Sin ubicación" });
    }

    const [longitud, latitud] = escaneo.location.coordinates;

    return crear("a", {
        href: `https://www.openstreetmap.org/?mlat=${latitud}&mlon=${longitud}#map=14/${latitud}/${longitud}`,
        target: "_blank",
        rel: "noopener",
        textContent: `${latitud.toFixed(4)}, ${longitud.toFixed(4)}`
    });
}

function limpiarFormulario() {
    campo("formulario").reset();
    campo("scannedAt").value = aFechaLocal();
    idEdicion = null;
    campo("tituloFormulario").textContent = "Registrar escaneo";
    campo("btnGuardar").textContent = "Guardar escaneo";
}

async function editar(id) {
    try {
        const escaneo = await api.buscar("qrScans", id);

        idEdicion = id;
        campo("lotId").value = escaneo.lotId;
        campo("deviceType").value = escaneo.deviceType;
        campo("scannedAt").value = aFechaLocal(escaneo.scannedAt);
        campo("latitud").value = escaneo.location?.coordinates[1] ?? "";
        campo("longitud").value = escaneo.location?.coordinates[0] ?? "";
        campo("tituloFormulario").textContent = "Editar escaneo";
        campo("btnGuardar").textContent = "Actualizar escaneo";
        campo("formulario").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

async function eliminar(escaneo) {
    if (!confirm(`¿Eliminar el escaneo del ${formatearFecha(escaneo.scannedAt)}?`)) return;

    try {
        await api.eliminar("qrScans", escaneo._id);

        if (idEdicion === escaneo._id) limpiarFormulario();

        await refrescar();
        mostrarMensaje("Escaneo eliminado correctamente");
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    }
}

async function cargarEscaneos() {
    const filtros = new URLSearchParams({ limit: 100 });

    if (campo("filtroLote").value) filtros.set("lotId", campo("filtroLote").value);
    if (campo("filtroDispositivo").value) filtros.set("deviceType", campo("filtroDispositivo").value);

    const escaneos = await api.consultar(`qrScans?${filtros}`);

    campo("tablaEscaneos").replaceChildren(...(escaneos.length
        ? escaneos.map(escaneo => {
            const dispositivo = DISPOSITIVOS[escaneo.deviceType];

            return crear("tr", {},
                crear("td", { textContent: formatearFecha(escaneo.scannedAt) }),
                crear("td", { textContent: escaneo.lot?.lotCode ?? codigoLote(escaneo.lotId) }),
                crear("td", {},
                    crear("span", { className: "status-badge status-info" },
                        icono(dispositivo.icono), dispositivo.nombre)
                ),
                crear("td", {}, textoUbicacion(escaneo)),
                crear("td", {},
                    crear("div", { className: "acciones-crud" },
                        crear("button", {
                            type: "button",
                            className: "btn btn-warning btn-sm",
                            textContent: "Editar",
                            onclick: () => editar(escaneo._id)
                        }),
                        crear("button", {
                            type: "button",
                            className: "btn btn-danger btn-sm",
                            textContent: "Eliminar",
                            onclick: () => eliminar(escaneo)
                        })
                    )
                )
            );
        })
        : [filaVacia(5, "No hay escaneos que coincidan con el filtro")]));
}

async function refrescar() {
    const estadisticas = await api.consultar("qrScans/stats");

    mostrarIndicadores(estadisticas);
    dibujarGraficos(estadisticas);
    mostrarLotes(estadisticas);
    await cargarEscaneos();
}

campo("formulario").addEventListener("submit", async evento => {
    evento.preventDefault();

    const latitud = campo("latitud").value;
    const longitud = campo("longitud").value;

    if ((latitud === "") !== (longitud === "")) {
        mostrarMensaje("Indique latitud y longitud, o deje ambas vacías", "warning");
        return;
    }

    const datos = {
        lotId: campo("lotId").value,
        deviceType: campo("deviceType").value,
        scannedAt: new Date(campo("scannedAt").value).toISOString(),
        location: latitud === ""
            ? null
            : { type: "Point", coordinates: [Number(longitud), Number(latitud)] }
    };

    campo("btnGuardar").disabled = true;

    try {
        if (idEdicion) {
            await api.actualizar("qrScans", idEdicion, datos);
        } else {
            await api.crear("qrScans", datos);
        }

        const texto = idEdicion
            ? "Escaneo actualizado correctamente"
            : "Escaneo registrado correctamente";

        limpiarFormulario();
        await refrescar();
        mostrarMensaje(texto);
    } catch (error) {
        mostrarMensaje(error.message, "danger");
    } finally {
        campo("btnGuardar").disabled = false;
    }
});

campo("btnLimpiar").addEventListener("click", limpiarFormulario);

for (const filtro of ["filtroLote", "filtroDispositivo"]) {
    campo(filtro).addEventListener("change", () =>
        cargarEscaneos().catch(error => mostrarMensaje(error.message, "danger")));
}

try {
    lotes = await api.listar("lots");

    const opcionesLote = lotes.map(l => [l._id, l.lotCode]);
    const opcionesDispositivo = Object.entries(DISPOSITIVOS).map(([valor, d]) => [valor, d.nombre]);

    llenarSelect(campo("lotId"), opcionesLote, "Seleccione un lote");
    llenarSelect(campo("filtroLote"), opcionesLote, "Todos los lotes");
    llenarSelect(campo("deviceType"), opcionesDispositivo);
    llenarSelect(campo("filtroDispositivo"), opcionesDispositivo, "Todos los dispositivos");

    limpiarFormulario();
    await refrescar();
} catch (error) {
    mostrarMensaje(error.message, "danger");
}
