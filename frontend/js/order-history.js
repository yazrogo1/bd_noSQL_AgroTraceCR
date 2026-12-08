import { api } from "./api.js";

const campo = id => document.getElementById(id);

// Comprador temporal para pruebas
const BUYER_ID = "6b1496021575296108bb8af6";

let pedidos = [];
let lotes = [];
let cultivos = [];

const estados = {
    pending: "Pendiente",
    confirmed: "Confirmado",
    shipped: "Enviado",
    delivered: "Entregado",
    cancelled: "Cancelado"
};

function escapar(texto) {

    const elemento = document.createElement("div");

    elemento.textContent = String(texto ?? "");

    return elemento.innerHTML;
}

function obtenerNumero(valor) {

    return Number(valor?.$numberDecimal ?? valor ?? 0);
}

function formatoPrecio(valor, moneda = "CRC") {

    return new Intl.NumberFormat("es-CR", {
        style: "currency",
        currency: moneda
    }).format(obtenerNumero(valor));
}

function formatoFecha(fecha) {

    return new Date(fecha).toLocaleString("es-CR", {
        timeZone: "America/Costa_Rica"
    });
}

function mostrarMensaje(mensaje, tipo) {

    campo("mensaje").className = `alert alert-${tipo}`;

    campo("mensaje").textContent = mensaje;
}

function obtenerNombreProducto(lotId) {

    const lote = lotes.find(
        l => l._id === lotId
    );

    if (!lote) {
        return "Lote " + lotId;
    }

    const cultivo = cultivos.find(
        c => c._id === lote.cropId
    );

    return cultivo?.commonName ?? lote.lotCode;
}

async function cargarPedidos() {

    campo("btnActualizar").disabled = true;

    try {

        const resultado = await Promise.all([

            api.consultar(`orders/buyer/${BUYER_ID}`),

            api.listar("lots"),

            api.listar("crops")
        ]);

        pedidos = resultado[0];

        lotes = resultado[1];

        cultivos = resultado[2];

        actualizarEstadisticas();

        mostrarPedidos();

    } catch (error) {

        mostrarMensaje(
            "No fue posible cargar los pedidos: " +
            error.message,
            "danger"
        );

    } finally {

        campo("btnActualizar").disabled = false;
    }
}

function actualizarEstadisticas() {

    campo("totalPedidos").textContent =
        pedidos.length;

    campo("totalPendientes").textContent =
        pedidos.filter(p => p.status === "pending").length;

    campo("totalEntregados").textContent =
        pedidos.filter(p => p.status === "delivered").length;

    campo("totalCancelados").textContent =
        pedidos.filter(p => p.status === "cancelled").length;
}

function mostrarPedidos() {

    const estado = campo("filtroEstado").value;

    const resultado = pedidos.filter(
        pedido => !estado || pedido.status === estado
    );

    const contenedor = campo("listaPedidos");

    contenedor.replaceChildren();

    campo("sinPedidos").classList.toggle(
        "d-none",
        resultado.length > 0
    );

    resultado.forEach(pedido => {

        const columna = document.createElement("div");

        columna.className = "col-md-6";

        const puedeCancelar =
            pedido.status === "pending" ||
            pedido.status === "confirmed";

        const puedeRastrear =
            pedido.status === "confirmed" ||
            pedido.status === "shipped" ||
            pedido.status === "delivered";

        const puedeCalificar =
            pedido.status === "delivered";

        columna.innerHTML = `

            <article class="purchase-panel history-card">

                <div class="d-flex justify-content-between
                            align-items-center mb-3">

                    <h5 class="mb-0">

                        Pedido #${escapar(
                            pedido._id.slice(-8).toUpperCase()
                        )}

                    </h5>

                    <span class="order-status order-${escapar(
                        pedido.status
                    )}">

                        ${escapar(
                            estados[pedido.status] ?? pedido.status
                        )}

                    </span>

                </div>

                <p class="history-date">

                    <i class="bi bi-calendar-event"></i>

                    ${escapar(formatoFecha(pedido.createdAt))}

                </p>

                <p>

                    <i class="bi bi-box-seam"></i>

                    ${pedido.items.length} productos diferentes

                </p>

                <p>

                    <i class="bi bi-geo-alt"></i>

                    ${escapar(pedido.deliveryAddress.province)},

                    ${escapar(pedido.deliveryAddress.canton)}

                </p>

                <hr>

                <span class="text-muted">Total del pedido</span>

                <div class="history-total">

                    ${escapar(formatoPrecio(
                        pedido.total,
                        pedido.currency
                    ))}

                </div>

                <div class="history-actions">

                    <button class="btn btn-outline-success
                                   btn-detalles">

                        <i class="bi bi-eye"></i>

                        Ver detalles

                    </button>

                    ${puedeRastrear ? `

                        <button class="btn btn-outline-primary
                                    btn-seguimiento">

                            <i class="bi bi-truck"></i>

                            Seguimiento

                        </button>

                    ` : ""}


                    ${puedeCalificar ? `

                        <a href="reviews.html"
                        class="btn btn-outline-warning">

                            <i class="bi bi-star"></i>

                            Calificar productos

                        </a>

                    ` : ""}

                    ${puedeCancelar ? `

                        <button class="btn btn-outline-danger
                                       btn-cancelar">

                            <i class="bi bi-x-circle"></i>

                            Cancelar

                        </button>

                    ` : ""}

                </div>

            </article>
        `;

        columna.querySelector(".btn-detalles")
            .addEventListener("click", () => {

                mostrarDetalle(pedido);
            });

        const botonCancelar =
            columna.querySelector(".btn-cancelar");

        if (botonCancelar) {

            botonCancelar.addEventListener("click", () => {

                cancelarPedido(
                    pedido._id,
                    botonCancelar
                );
            });
        }

        const botonSeguimiento =
            columna.querySelector(".btn-seguimiento");

        if (botonSeguimiento) {

            botonSeguimiento.addEventListener("click", () => {

                console.log("Seguimiento del pedido:", pedido._id);

                window.location.href =
                    "shipment-tracking.html?orderId=" +
                    encodeURIComponent(pedido._id);
            });
        }

        contenedor.appendChild(columna);
    });
}

function mostrarDetalle(pedido) {

    campo("detalleTitulo").textContent =
        "Pedido #" + pedido._id.slice(-8).toUpperCase();

    const productos = pedido.items.map(item => `

        <tr>

            <td>

                ${escapar(obtenerNombreProducto(item.lotId))}

            </td>

            <td>

                ${escapar(item.quantity)}

                ${escapar(item.unit)}

            </td>

            <td>

                ${escapar(formatoPrecio(
                    item.unitPrice.amount,
                    item.unitPrice.currency
                ))}

            </td>

            <td>

                ${escapar(formatoPrecio(
                    item.subtotal,
                    pedido.currency
                ))}

            </td>

        </tr>

    `).join("");

    campo("detalleContenido").innerHTML = `

        <div class="order-detail-section">

            <h6>Información del pedido</h6>

            <p>

                <strong>Identificador:</strong>

                ${escapar(pedido._id)}

            </p>

            <p>

                <strong>Fecha:</strong>

                ${escapar(formatoFecha(pedido.createdAt))}

            </p>

            <p class="mb-0">

                <strong>Estado:</strong>

                ${escapar(estados[pedido.status])}

            </p>

        </div>

        <div class="order-detail-section">

            <h6>Dirección de entrega</h6>

            <p>

                ${escapar(pedido.deliveryAddress.province)},

                ${escapar(pedido.deliveryAddress.canton)},

                ${escapar(pedido.deliveryAddress.district)}

            </p>

            <p class="mb-0">

                ${escapar(pedido.deliveryAddress.addressLine)}

            </p>

        </div>

        <h6>Productos comprados</h6>

        <div class="table-responsive">

            <table class="table align-middle">

                <thead>

                    <tr>

                        <th>Producto</th>
                        <th>Cantidad</th>
                        <th>Precio unitario</th>
                        <th>Subtotal</th>

                    </tr>

                </thead>

                <tbody>

                    ${productos}

                </tbody>

            </table>

        </div>

        <div class="text-end">

            <h5 class="text-success">

                Total: ${escapar(formatoPrecio(
                    pedido.total,
                    pedido.currency
                ))}

            </h5>

        </div>
    `;

    bootstrap.Modal
        .getOrCreateInstance(campo("detallePedido"))
        .show();
}

async function cancelarPedido(id, boton) {

    const confirmar = confirm(
        "¿Deseas cancelar este pedido? " +
        "Las cantidades compradas serán devueltas al inventario."
    );

    if (!confirmar) {
        return;
    }

    boton.disabled = true;

    boton.textContent = "Cancelando...";

    try {

        const resultado = await api.modificar(
            `orders/${id}/cancel`
        );

        mostrarMensaje(
            resultado.mensaje ||
            "Pedido cancelado correctamente",
            "success"
        );

        await cargarPedidos();

    } catch (error) {

        mostrarMensaje(error.message, "danger");

    } finally {

        boton.disabled = false;

        boton.textContent = "Cancelar";
    }
}

campo("filtroEstado").addEventListener(
    "change",
    mostrarPedidos
);

campo("btnActualizar").addEventListener(
    "click",
    cargarPedidos
);

cargarPedidos();