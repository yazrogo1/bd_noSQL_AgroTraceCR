import { api } from "./api.js";

const campo = id => document.getElementById(id);

const estados = {
    pending: "Pendiente",
    in_transit: "En tránsito",
    delivered: "Entregado",
    cancelled: "Cancelado"
};

const etapas = [
    {
        estado: "pending",
        nombre: "Registrado",
        icono: "bi-box-seam"
    },
    {
        estado: "in_transit",
        nombre: "En tránsito",
        icono: "bi-truck"
    },
    {
        estado: "delivered",
        nombre: "Entregado",
        icono: "bi-check-lg"
    }
];

function escapar(texto) {

    const elemento = document.createElement("div");

    elemento.textContent = String(texto ?? "");

    return elemento.innerHTML;
}

function formatoFecha(fecha) {

    if (!fecha) {
        return "No especificada";
    }

    return new Date(fecha).toLocaleString("es-CR", {
        timeZone: "America/Costa_Rica"
    });
}

function mostrarMensaje(mensaje, tipo) {

    campo("mensaje").className = `alert alert-${tipo}`;

    campo("mensaje").textContent = mensaje;
}

function ocultarMensaje() {

    campo("mensaje").className = "alert d-none";

    campo("mensaje").textContent = "";
}

// Consultar el transportista

async function obtenerTransportista(carrierId) {

    try {

        const usuario = await api.buscar(
            "users",
            carrierId
        );

        return usuario.fullName ??
               usuario.name ??
               [usuario.firstName, usuario.lastName]
                   .filter(Boolean).join(" ") ??
               carrierId;

    } catch (error) {

        return "Transportista ID: " + carrierId;
    }
}

// Buscar mediante número de seguimiento

async function buscarPorTracking(numero) {

    await cargarEnvio(
        `shipments/tracking/${encodeURIComponent(numero)}`
    );
}

// Buscar mediante identificador del pedido

async function buscarPorPedido(orderId) {

    await cargarEnvio(
        `shipments/order/${encodeURIComponent(orderId)}`
    );
}

// Consultar el envío mediante la API

async function cargarEnvio(ruta) {

    campo("btnBuscar").disabled = true;

    campo("resultadoEnvio").classList.add("d-none");

    campo("sinEnvio").classList.add("d-none");

    ocultarMensaje();

    try {

        const envio = await api.consultar(ruta);

        await mostrarEnvio(envio);

    } catch (error) {

        mostrarMensaje(
            "No fue posible consultar el envío: " +
            error.message,
            "danger"
        );

        campo("sinEnvio").classList.remove("d-none");

    } finally {

        campo("btnBuscar").disabled = false;
    }
}

// Mostrar información general

async function mostrarEnvio(envio) {

    const transportista =
        await obtenerTransportista(envio.carrierId);

    campo("numeroSeguimiento").value =
        envio.trackingNumber;

    campo("trackingNumber").textContent =
        envio.trackingNumber;

    campo("numeroPedido").textContent =
        "Pedido #" +
        envio.orderId.slice(-8).toUpperCase();

    campo("estadoEnvio").className =
        `order-status order-${envio.status}`;

    campo("estadoEnvio").textContent =
        estados[envio.status] ?? envio.status;

    mostrarProgreso(envio.status);

    mostrarInformacion(envio, transportista);

    mostrarHistorial(envio.trackingHistory);

    campo("resultadoEnvio").classList.remove("d-none");

    campo("sinEnvio").classList.add("d-none");
}

// Generar barra de progreso

function mostrarProgreso(estado) {

    const contenedor = campo("progresoEnvio");

    if (estado === "cancelled") {

        contenedor.innerHTML = `

            <div class="alert alert-danger w-100">

                <i class="bi bi-x-circle"></i>

                Este envío fue cancelado.

            </div>
        `;

        return;
    }

    const indiceActual = etapas.findIndex(
        etapa => etapa.estado === estado
    );

    contenedor.innerHTML = etapas.map((etapa, indice) => {

        let clase = "";

        if (indice < indiceActual) {

            clase = "completed";

        } else if (indice === indiceActual) {

            clase = "current";
        }

        return `

            <div class="shipment-step ${clase}">

                <div class="shipment-step-icon">

                    <i class="bi ${etapa.icono}"></i>

                </div>

                <span>${etapa.nombre}</span>

            </div>
        `;

    }).join("");
}

// Crear elementos de información

function crearInformacion(titulo, contenido) {

    return `

        <div class="shipment-info-item">

            <span>${escapar(titulo)}</span>

            <strong>${escapar(contenido)}</strong>

        </div>
    `;
}

// Mostrar dirección, transportista y fechas

function mostrarInformacion(envio, transportista) {

    const destino = envio.destination;

    const direccion = [

        destino.province,

        destino.canton,

        destino.district,

        destino.addressLine

    ].filter(Boolean).join(", ");

    campo("informacionEnvio").innerHTML = `

        ${crearInformacion(
            "Transportista",
            transportista || envio.carrierId
        )}

        ${crearInformacion(
            "Dirección de entrega",
            direccion
        )}

        ${crearInformacion(
            "Fecha de registro",
            formatoFecha(envio.createdAt)
        )}

        ${crearInformacion(
            "Fecha estimada de entrega",
            formatoFecha(envio.estimatedDelivery)
        )}

        ${crearInformacion(
            "Fecha de entrega",
            envio.deliveredAt
                ? formatoFecha(envio.deliveredAt)
                : "Pendiente de entrega"
        )}

        ${crearInformacion(
            "Última actualización",
            formatoFecha(envio.updatedAt)
        )}
    `;
}

// Mostrar historial de movimientos

function mostrarHistorial(historial) {

    const contenedor = campo("historialEnvio");

    if (!historial || historial.length === 0) {

        contenedor.innerHTML = `

            <p class="text-muted">

                No hay movimientos registrados.

            </p>
        `;

        return;
    }

    const movimientos = [...historial].sort(
        (a, b) => new Date(b.date) - new Date(a.date)
    );

    contenedor.innerHTML = movimientos.map(movimiento => `

        <div class="shipment-timeline-item">

            <div class="shipment-timeline-dot"></div>

            <h6>

                ${escapar(
                    estados[movimiento.status] ??
                    movimiento.status
                )}

            </h6>

            <div class="shipment-timeline-date">

                <i class="bi bi-calendar-event"></i>

                ${escapar(formatoFecha(movimiento.date))}

            </div>

            ${movimiento.location ? `

                <div class="shipment-timeline-location">

                    <i class="bi bi-geo-alt"></i>

                    ${escapar(movimiento.location)}

                </div>

            ` : ""}

            <p class="mb-0">

                ${escapar(
                    movimiento.description ??
                    "Sin descripción"
                )}

            </p>

        </div>

    `).join("");
}

// Evento del formulario de búsqueda

campo("formSeguimiento").addEventListener(
    "submit",
    async evento => {

        evento.preventDefault();

        const numero = campo("numeroSeguimiento")
            .value.trim().toUpperCase();

        if (!numero) {

            mostrarMensaje(
                "Ingresa un número de seguimiento",
                "warning"
            );

            return;
        }

        await buscarPorTracking(numero);
    }
);

// Consultar parámetros recibidos desde otra pantalla

const parametros = new URLSearchParams(
    window.location.search
);

const orderId = parametros.get("orderId");

const tracking = parametros.get("tracking");

if (orderId) {

    buscarPorPedido(orderId);

} else if (tracking) {

    buscarPorTracking(tracking);
}