import { api } from "./api.js";

const campo = id => document.getElementById(id);

// Comprador utilizado durante las pruebas
const BUYER_ID = "6b1496021575296108bb8af6";

let productos = [];
let resenas = [];
let productoSeleccionado = null;
let resenaSeleccionada = null;
let calificacionSeleccionada = 0;
let guardando = false;

const modal = new bootstrap.Modal(
    campo("modalResena")
);

const textosCalificacion = {
    1: "Muy mala",
    2: "Mala",
    3: "Regular",
    4: "Buena",
    5: "Excelente"
};

// Evitar la inserción de HTML desde los datos

function escapar(texto) {

    const elemento = document.createElement("div");

    elemento.textContent = String(texto ?? "");

    return elemento.innerHTML;
}

// Mostrar mensajes generales

function mostrarMensaje(mensaje, tipo) {

    campo("mensaje").className = `alert alert-${tipo}`;

    campo("mensaje").textContent = mensaje;
}

// Formatear fechas

function formatoFecha(fecha) {

    if (!fecha) {
        return "No especificada";
    }

    return new Date(fecha).toLocaleString("es-CR", {
        timeZone: "America/Costa_Rica"
    });
}

// Consultar pedidos, lotes, cultivos y reseñas

async function cargarDatos() {

    campo("btnActualizar").disabled = true;

    try {

        const [
            pedidos,
            lotes,
            cultivos,
            resenasComprador
        ] = await Promise.all([

            api.consultar(`orders/buyer/${BUYER_ID}`),

            api.listar("lots"),

            api.listar("crops"),

            api.consultar(`reviews?buyerId=${BUYER_ID}`)

        ]);

        resenas = resenasComprador;

        // Solamente pedidos entregados

        const pedidosEntregados = pedidos.filter(
            pedido => pedido.status === "delivered"
        );

        productos = [];

        // Obtener los productos de cada pedido

        for (const pedido of pedidosEntregados) {

            for (const item of pedido.items) {

                const lote = lotes.find(
                    lote => lote._id === item.lotId
                );

                const cultivo = lote
                    ? cultivos.find(
                        cultivo => cultivo._id === lote.cropId
                    )
                    : null;

                const resena = resenas.find(
                    resena =>
                        resena.orderId === pedido._id &&
                        resena.lotId === item.lotId
                );

                productos.push({

                    orderId: pedido._id,

                    lotId: item.lotId,

                    lotCode: lote?.lotCode ?? "Sin código",

                    nombre:
                        cultivo?.name ??
                        cultivo?.cropName ??
                        cultivo?.commonName ??
                        lote?.lotCode ??
                        "Producto",

                    cantidad: item.quantity,

                    unidad: item.unit,

                    fechaPedido: pedido.createdAt,

                    resena: resena ?? null,

                    estadisticas: null

                });
            }
        }

        // Consultar estadísticas de cada lote una sola vez

        const idsLotes = [
            ...new Set(
                productos.map(producto => producto.lotId)
            )
        ];

        const estadisticas = new Map();

        await Promise.all(

            idsLotes.map(async lotId => {

                try {

                    const resultado = await api.consultar(
                        `reviews/lot/${lotId}/stats`
                    );

                    estadisticas.set(lotId, resultado);

                } catch (error) {

                    console.error(
                        "Error consultando estadísticas:",
                        error
                    );
                }
            })
        );

        productos.forEach(producto => {

            producto.estadisticas =
                estadisticas.get(producto.lotId) ?? null;
        });

        actualizarEstadisticas();

        mostrarProductos();

    } catch (error) {

        mostrarMensaje(
            "No fue posible cargar los productos: " +
            error.message,
            "danger"
        );

    } finally {

        campo("btnActualizar").disabled = false;
    }
}

// Actualizar los indicadores superiores

function actualizarEstadisticas() {

    const calificados = productos.filter(
        producto => producto.resena !== null
    ).length;

    campo("totalProductos").textContent =
        productos.length;

    campo("totalResenas").textContent =
        calificados;

    campo("totalPendientes").textContent =
        productos.length - calificados;
}

// Generar estrellas de una reseña existente

function generarEstrellas(calificacion) {

    let estrellas = "";

    for (let i = 1; i <= 5; i++) {

        estrellas += i <= calificacion

            ? '<i class="bi bi-star-fill"></i>'

            : '<i class="bi bi-star review-star-empty"></i>';
    }

    return estrellas;
}

// Mostrar productos y reseñas

function mostrarProductos() {

    const contenedor = campo("listaResenas");

    const filtro = campo("filtroResenas").value;

    contenedor.innerHTML = "";

    const productosFiltrados = productos.filter(
        producto => {

            if (filtro === "pending") {
                return !producto.resena;
            }

            if (filtro === "reviewed") {
                return producto.resena !== null;
            }

            return true;
        }
    );

    campo("sinProductos").classList.toggle(
        "d-none",
        productosFiltrados.length > 0
    );

    productosFiltrados.forEach(producto => {

        const columna = document.createElement("div");

        columna.className = "col-md-6 col-xl-4";

        const resena = producto.resena;

        const stats = producto.estadisticas;

        columna.innerHTML = `

            <section class="purchase-panel review-card">

                <div class="d-flex justify-content-between
                            align-items-start gap-2">

                    <div>

                        <h5 class="review-product-name">

                            ${escapar(producto.nombre)}

                        </h5>

                        <p class="review-product-code">

                            ${escapar(producto.lotCode)}

                        </p>

                    </div>

                    <span class="review-status
                        ${resena
                            ? "review-completed"
                            : "review-pending"}">

                        ${resena
                            ? "Calificado"
                            : "Pendiente"}

                    </span>

                </div>

                <p class="text-muted small">

                    Pedido #
                    ${escapar(
                        producto.orderId
                            .slice(-8)
                            .toUpperCase()
                    )}

                </p>

                <p>

                    <strong>Cantidad comprada:</strong>

                    ${escapar(producto.cantidad)}

                    ${escapar(producto.unidad)}

                </p>

                <div class="review-average mb-3">

                    <i class="bi bi-star-fill"></i>

                    ${!stats

                        ? "Calificación no disponible"

                        : stats.totalResenas > 0

                            ? `${Number(stats.promedio)
                                .toFixed(1)} / 5
                               (${stats.totalResenas}
                               reseñas)`

                            : "Sin calificaciones todavía"
                    }

                </div>

                ${resena ? `

                    <div class="review-star-display mb-2">

                        ${generarEstrellas(resena.rating)}

                    </div>

                    <p class="review-comment">

                        ${escapar(
                            resena.comment ||
                            "Sin comentario"
                        )}

                    </p>

                    <p class="review-date">

                        Publicada:
                        ${escapar(
                            formatoFecha(resena.createdAt)
                        )}

                    </p>

                    <div class="review-actions">

                        <button class="btn btn-outline-success
                                       btn-editar">

                            <i class="bi bi-pencil"></i>

                            Editar

                        </button>

                        <button class="btn btn-outline-danger
                                       btn-eliminar">

                            <i class="bi bi-trash"></i>

                            Eliminar

                        </button>

                    </div>

                ` : `

                    <p class="text-muted">

                        Todavía no has calificado
                        este producto.

                    </p>

                    <div class="review-actions">

                        <button class="btn btn-success
                                       w-100 btn-calificar">

                            <i class="bi bi-star"></i>

                            Calificar producto

                        </button>

                    </div>

                `}

            </section>
        `;

        const botonCalificar =
            columna.querySelector(".btn-calificar");

        if (botonCalificar) {

            botonCalificar.addEventListener(
                "click",
                () => abrirModal(producto)
            );
        }

        const botonEditar =
            columna.querySelector(".btn-editar");

        if (botonEditar) {

            botonEditar.addEventListener(
                "click",
                () => abrirModal(producto)
            );
        }

        const botonEliminar =
            columna.querySelector(".btn-eliminar");

        if (botonEliminar) {

            botonEliminar.addEventListener(
                "click",
                () => eliminarResena(
                    resena._id,
                    botonEliminar
                )
            );
        }

        contenedor.appendChild(columna);
    });
}

// Abrir modal para crear o editar

function abrirModal(producto) {

    if (guardando) {
        return;
    }

    productoSeleccionado = producto;

    resenaSeleccionada = producto.resena;

    calificacionSeleccionada =
        resenaSeleccionada?.rating ?? 0;

    campo("tituloModal").textContent =
        resenaSeleccionada
            ? "Editar reseña"
            : "Calificar producto";

    campo("productoModal").textContent =
        producto.nombre;

    campo("loteModal").textContent =
        producto.lotCode;

    campo("comentario").value =
        resenaSeleccionada?.comment ?? "";

    campo("mensajeModal").classList.add("d-none");

    campo("btnGuardar").textContent =
        resenaSeleccionada
            ? "Actualizar reseña"
            : "Guardar reseña";

    actualizarContador();

    mostrarSelectorEstrellas();

    modal.show();
}

// Generar selector interactivo de estrellas

function mostrarSelectorEstrellas() {

    const contenedor = campo("selectorEstrellas");

    contenedor.innerHTML = "";

    for (let i = 1; i <= 5; i++) {

        const boton = document.createElement("button");

        boton.type = "button";

        boton.className = "review-star-button";

        boton.setAttribute(
            "aria-label",
            `${i} estrellas`
        );

        boton.setAttribute(
            "aria-pressed",
            String(i === calificacionSeleccionada)
        );

        if (i <= calificacionSeleccionada) {

            boton.classList.add("selected");
        }

        boton.innerHTML = i <= calificacionSeleccionada

            ? '<i class="bi bi-star-fill"></i>'

            : '<i class="bi bi-star"></i>';

        boton.addEventListener("click", () => {

            calificacionSeleccionada = i;

            mostrarSelectorEstrellas();
        });

        contenedor.appendChild(boton);
    }

    campo("textoCalificacion").textContent =

        calificacionSeleccionada > 0

            ? `${calificacionSeleccionada}/5 -
               ${textosCalificacion[
                   calificacionSeleccionada
               ]}`

            : "Selecciona una calificación";
}

// Contador de caracteres

function actualizarContador() {

    const longitud = campo("comentario").value.length;

    campo("contadorComentario").textContent =
        `${longitud}/1000`;
}

// Registrar o actualizar una reseña

async function guardarResena(evento) {

    evento.preventDefault();

    if (guardando || !productoSeleccionado) {
        return;
    }

    const mensajeModal = campo("mensajeModal");

    mensajeModal.classList.add("d-none");

    if (
        !Number.isInteger(calificacionSeleccionada) ||
        calificacionSeleccionada < 1 ||
        calificacionSeleccionada > 5
    ) {

        mensajeModal.textContent =
            "Debes seleccionar una calificación de 1 a 5";

        mensajeModal.classList.remove("d-none");

        return;
    }

    const comentario = campo("comentario")
        .value.trim();

    if (comentario.length > 1000) {

        mensajeModal.textContent =
            "El comentario no puede superar 1000 caracteres";

        mensajeModal.classList.remove("d-none");

        return;
    }

    guardando = true;

    campo("btnGuardar").disabled = true;

    campo("btnGuardar").textContent = "Guardando...";

    try {

        let resultado;

        if (resenaSeleccionada) {

            // Actualizar reseña existente

            resultado = await api.modificar(

                `reviews/${resenaSeleccionada._id}`,

                {
                    buyerId: BUYER_ID,

                    rating: calificacionSeleccionada,

                    comment: comentario
                }
            );

        } else {

            // Registrar una nueva reseña

            resultado = await api.crear(

                "reviews",

                {
                    buyerId: BUYER_ID,

                    orderId: productoSeleccionado.orderId,

                    lotId: productoSeleccionado.lotId,

                    rating: calificacionSeleccionada,

                    comment: comentario
                }
            );
        }

        modal.hide();

        mostrarMensaje(
            resultado.mensaje,
            "success"
        );

        await cargarDatos();

    } catch (error) {

        mensajeModal.textContent = error.message;

        mensajeModal.classList.remove("d-none");

    } finally {

        guardando = false;

        campo("btnGuardar").disabled = false;

        campo("btnGuardar").textContent =
            "Guardar reseña";
    }
}

// Eliminar una reseña

async function eliminarResena(id, boton) {

    const confirmar = window.confirm(
        "¿Estás seguro de que deseas eliminar esta reseña?"
    );

    if (!confirmar) {
        return;
    }

    boton.disabled = true;

    try {

        const resultado = await api.borrar(

            `reviews/${id}?buyerId=${BUYER_ID}`

        );

        mostrarMensaje(
            resultado.mensaje,
            "success"
        );

        await cargarDatos();

    } catch (error) {

        mostrarMensaje(
            error.message,
            "danger"
        );

    } finally {

        boton.disabled = false;
    }
}

// Eventos

campo("formResena").addEventListener(
    "submit",
    guardarResena
);

campo("comentario").addEventListener(
    "input",
    actualizarContador
);

campo("filtroResenas").addEventListener(
    "change",
    mostrarProductos
);

campo("btnActualizar").addEventListener(
    "click",
    cargarDatos
);

// Cargar información inicial

cargarDatos();