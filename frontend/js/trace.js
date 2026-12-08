import { api } from "./api.js";

import {
    MAGNITUDES,
    crear,
    formatearFecha,
    formatearNumero,
    formatearValor,
    icono,
    mostrarMensaje
} from "./monitoreo.js";

const campo = id => document.getElementById(id);
const token = new URLSearchParams(location.search).get("token");

const ESQUEMAS = {
    organic: "Agricultura orgánica",
    fairtrade: "Comercio justo",
    globalgap: "GlobalG.A.P.",
    "rainforest alliance": "Rainforest Alliance"
};

const CATEGORIAS = {
    fruit: "Fruta",
    vegetable: "Hortaliza",
    grain: "Grano",
    tuber: "Tubérculo",
    legume: "Leguminosa"
};

const dato = (etiqueta, valor) =>
    crear("div", { className: "trace-dato" },
        crear("span", { textContent: etiqueta }),
        crear("span", { textContent: valor ?? "—" })
    );

function valorAtributo({ value, unit }) {
    let valor = value;

    if (typeof value === "number") {
        valor = new Intl.NumberFormat("es-CR", { maximumFractionDigits: 2 }).format(value);
    } else if (typeof value === "boolean") {
        valor = value ? "Sí" : "No";
    }

    const unidad = unit === "percent" ? "%" : unit;

    return unidad ? `${valor} ${unidad}` : String(valor);
}

function detectarDispositivo() {
    const agente = navigator.userAgent;
    const ipadComoMac = /Macintosh/.test(agente) && navigator.maxTouchPoints > 1;

    if (/iPad|Tablet/i.test(agente) || ipadComoMac ||
        (/Android/i.test(agente) && !/Mobile/i.test(agente))) {
        return "tablet";
    }

    if (navigator.userAgentData?.mobile || /Mobi|iPhone|iPod|Android/i.test(agente)) {
        return "mobile";
    }

    return "desktop";
}

function mostrarError(texto) {
    campo("cargando").classList.add("d-none");
    campo("error").classList.remove("d-none");
    campo("textoError").textContent = texto;
}

function mostrarTotal(total) {
    campo("totalEscaneos").textContent =
        `Este código se ha escaneado ${total} ${total === 1 ? "vez" : "veces"}.`;
}

function mostrarCertificaciones(certificaciones) {
    campo("certificaciones").replaceChildren(...(certificaciones.length
        ? certificaciones.map(c => crear("div", { className: "trace-dato" },
            crear("span", {},
                crear("strong", { className: "text-body", textContent: ESQUEMAS[c.scheme.toLowerCase()] ?? c.scheme }),
                crear("div", {
                    className: "small",
                    textContent: `N.º ${c.certificateNumber} · vence ${formatearFecha(c.expiresAt, false)}`
                })
            ),
            crear("span", {},
                crear("span", {
                    className: `status-badge ${c.vigente ? "status-active" : "status-danger"}`,
                    textContent: c.vigente ? "Vigente" : "No vigente"
                })
            )
        ))
        : [crear("p", { className: "text-muted mb-0", textContent: "El lote no tiene certificaciones asociadas." })]));
}

function mostrarCondiciones(sensores) {
    const orden = Object.keys(MAGNITUDES);
    const conLectura = sensores
        .filter(s => s.lastReading)
        .sort((a, b) => orden.indexOf(a.kind) - orden.indexOf(b.kind));

    campo("condiciones").replaceChildren(...(conLectura.length
        ? conLectura.map(s => crear("div", { className: "condicion" },
            crear("div", { className: "stat-icon stat-green" }, icono(MAGNITUDES[s.kind].icono)),
            crear("div", {},
                crear("span", { className: "small text-muted", textContent: MAGNITUDES[s.kind].nombre }),
                crear("strong", { textContent: formatearValor(s.lastReading.value, s.unit) }),
                crear("span", {
                    className: "small text-muted",
                    textContent: `Medido el ${formatearFecha(s.lastReading.recordedAt)}`
                })
            )
        ))
        : [crear("p", { className: "text-muted mb-0", textContent: "La finca no tiene sensores con lecturas." })]));
}

function mostrarMapa(finca) {
    if (!finca?.location) {
        campo("mapa").classList.add("d-none");
        campo("coordenadas").textContent = "Sin coordenadas registradas.";
        return;
    }

    const [longitud, latitud] = finca.location.coordinates;
    const caja = [longitud - 0.02, latitud - 0.015, longitud + 0.02, latitud + 0.015].join(",");

    campo("coordenadas").textContent = `${latitud.toFixed(4)}, ${longitud.toFixed(4)}`;
    campo("mapa").src =
        `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(caja)}` +
        `&layer=mapnik&marker=${latitud}%2C${longitud}`;
}

function mostrarLote(lote) {
    const { farm: finca, crop: cultivo } = lote;
    const direccion = finca?.address;

    document.title = `${cultivo?.commonName ?? "Producto"} · ${lote.lotCode} | AgroTrace CR`;

    campo("codigoLote").textContent = `Lote ${lote.lotCode}`;
    campo("producto").replaceChildren(
        cultivo?.commonName ?? "Producto agrícola",
        lote.variety ? crear("span", { textContent: ` ${lote.variety}` }) : ""
    );
    campo("resumen").textContent =
        `Cosechado el ${formatearFecha(lote.harvestDate, false)} en ` +
        `${finca?.name ?? "una finca registrada"}` +
        `${direccion ? `, ${direccion.canton}, ${direccion.province}` : ""}.`;

    campo("datosOrigen").replaceChildren(
        dato("Finca", finca?.name),
        dato("Distrito y cantón", direccion && `${direccion.district}, ${direccion.canton}`),
        dato("Provincia", direccion?.province),
        dato("Altitud", finca?.altitudeMeters !== undefined
            ? `${formatearNumero(finca.altitudeMeters, 0)} m s. n. m.`
            : null),
        dato("Área", finca?.areaHectares !== undefined
            ? `${formatearNumero(finca.areaHectares, 1)} ha`
            : null),
        dato("Productor(a)", finca?.producer &&
            `${finca.producer.firstName} ${finca.producer.firstSurname}`)
    );

    campo("datosCosecha").replaceChildren(
        dato("Producto", cultivo?.commonName),
        dato("Nombre científico", cultivo?.scientificName),
        dato("Categoría", CATEGORIAS[cultivo?.category] ?? cultivo?.category),
        dato("Variedad", lote.variety),
        dato("Fecha de cosecha", formatearFecha(lote.harvestDate, false)),
        ...(lote.cropAttributes ?? []).map(a =>
            dato(a.name, valorAtributo(a)))
    );

    mostrarCertificaciones(lote.certifications ?? []);
    mostrarCondiciones(lote.farmSensors ?? []);
    mostrarMapa(finca);
    mostrarTotal(lote.totalEscaneos);

    campo("cargando").classList.add("d-none");
    campo("contenido").classList.remove("d-none");
}

// Ubicación opcional y redondeada a 2 decimales (~1 km): sirve para las
// estadísticas sin identificar a la persona.
function compartirUbicacion(id) {
    const redondear = valor => Math.round(valor * 100) / 100;

    campo("btnUbicacion").disabled = true;

    navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
            try {
                await api.actualizar("qrScans", id, {
                    location: {
                        type: "Point",
                        coordinates: [redondear(coords.longitude), redondear(coords.latitude)]
                    }
                });

                mostrarMensaje("Gracias. Guardamos solo una ubicación aproximada, de alrededor de 1 km.");
            } catch (error) {
                campo("btnUbicacion").disabled = false;
                mostrarMensaje(error.message, "danger");
            }
        },
        () => {
            campo("btnUbicacion").disabled = false;
            mostrarMensaje("No se compartió la ubicación.", "secondary");
        },
        { enableHighAccuracy: false, timeout: 10000 }
    );
}

// Un escaneo por pestaña: recargar la página no lo vuelve a contar.
async function registrarEscaneo(lote) {
    const clave = `agrotrace_escaneo_${token}`;
    let id = sessionStorage.getItem(clave);

    if (!id) {
        ({ id } = await api.crear("qrScans", {
            qrToken: token,
            deviceType: detectarDispositivo()
        }));

        sessionStorage.setItem(clave, id);
        mostrarTotal(lote.totalEscaneos + 1);
    }

    if ("geolocation" in navigator) {
        campo("btnUbicacion").disabled = false;
        campo("btnUbicacion").addEventListener("click", () => compartirUbicacion(id));
    }
}

if (!token) {
    mostrarError("Escanea el código QR de la etiqueta del producto para ver su origen.");
} else {
    try {
        const lote = await api.consultar(`qrScans/trace/${encodeURIComponent(token)}`);

        mostrarLote(lote);

        registrarEscaneo(lote).catch(error => console.error(error));
    } catch (error) {
        mostrarError(error.message);
    }
}
