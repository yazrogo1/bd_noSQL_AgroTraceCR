import { api } from "./api.js";

import {
    obtenerCarrito,
    actualizarCantidad,
    eliminarProducto,
    vaciarCarrito,
    contarProductos,
    calcularTotal
} from "./cart.js";

const campo = id => document.getElementById(id);

// Comprador temporal para pruebas de integración
const BUYER_ID = "6b1496021575296108bb8af6";

let enviando = false;

function formatoPrecio(valor, moneda = "CRC") {

    return new Intl.NumberFormat("es-CR", {
        style: "currency",
        currency: moneda
    }).format(valor);
}

function mostrarMensaje(mensaje, tipo) {

    campo("mensaje").className = `alert alert-${tipo}`;

    campo("mensaje").textContent = mensaje;
}

function crearCelda(fila, contenido) {

    const celda = document.createElement("td");

    celda.textContent = contenido;

    fila.appendChild(celda);

    return celda;
}

function mostrarCarrito() {

    const carrito = obtenerCarrito();

    const contenedor = campo("listaCarrito");

    contenedor.replaceChildren();

    const vacio = carrito.length === 0;

    campo("carritoVacio").classList.toggle(
        "d-none",
        !vacio
    );

    campo("tablaCarrito").classList.toggle(
        "d-none",
        vacio
    );

    const monedas = new Set(
        carrito.map(producto => producto.currency)
    );

    const monedaUnica = monedas.size <= 1;

    campo("btnConfirmar").disabled =
        vacio || !monedaUnica || enviando;

    campo("btnVaciar").disabled = vacio || enviando;

    carrito.forEach(producto => {

        const fila = document.createElement("tr");

        const celdaProducto = document.createElement("td");

        const nombre = document.createElement("div");

        nombre.className = "cart-product-name";

        nombre.textContent = producto.nombre;

        const codigo = document.createElement("div");

        codigo.className = "cart-product-code";

        codigo.textContent = producto.lotCode;

        celdaProducto.append(nombre, codigo);

        fila.appendChild(celdaProducto);

        crearCelda(
            fila,
            formatoPrecio(
                producto.unitPrice,
                producto.currency
            ) + " / " + producto.unit
        );

        const celdaCantidad = document.createElement("td");

        const cantidad = document.createElement("input");

        cantidad.type = "number";

        cantidad.className = "form-control cart-quantity";

        cantidad.min = 0.01;

        cantidad.max = producto.availableQuantity;

        cantidad.step = "any";

        cantidad.value = producto.quantity;

        cantidad.disabled = enviando;

        cantidad.addEventListener("change", () => {

            try {

                actualizarCantidad(
                    producto.lotId,
                    Number(cantidad.value)
                );

            } catch (error) {

                mostrarMensaje(error.message, "danger");
            }

            mostrarCarrito();
        });

        celdaCantidad.appendChild(cantidad);

        fila.appendChild(celdaCantidad);

        crearCelda(
            fila,
            formatoPrecio(
                Math.round(
                    producto.unitPrice *
                    producto.quantity * 100
                ) / 100,
                producto.currency
            )
        );

        const celdaEliminar = document.createElement("td");

        const botonEliminar = document.createElement("button");

        botonEliminar.type = "button";

        botonEliminar.className =
            "btn btn-outline-danger btn-sm";

        botonEliminar.innerHTML =
            '<i class="bi bi-trash"></i>';

        botonEliminar.setAttribute(
            "aria-label",
            "Eliminar producto"
        );

        botonEliminar.disabled = enviando;

        botonEliminar.addEventListener("click", () => {

            eliminarProducto(producto.lotId);

            mostrarCarrito();
        });

        celdaEliminar.appendChild(botonEliminar);

        fila.appendChild(celdaEliminar);

        contenedor.appendChild(fila);
    });

    campo("totalProductos").textContent =
        contarProductos();

    campo("totalPedido").textContent = monedaUnica
        ? formatoPrecio(
            calcularTotal(),
            carrito[0]?.currency ?? "CRC"
        )
        : "Monedas diferentes";
}

async function confirmarPedido(evento) {

    evento.preventDefault();

    if (enviando) {
        return;
    }

    const carrito = obtenerCarrito();

    if (carrito.length === 0) {

        mostrarMensaje(
            "El carrito está vacío",
            "warning"
        );

        return;
    }

    if (new Set(carrito.map(p => p.currency)).size > 1) {

        mostrarMensaje(
            "Todos los productos deben utilizar la misma moneda",
            "warning"
        );

        return;
    }

    const pedido = {

        buyerId: BUYER_ID,

        items: carrito.map(producto => ({
            lotId: producto.lotId,
            quantity: producto.quantity
        })),

        deliveryAddress: {

            province: campo("provincia").value.trim(),

            canton: campo("canton").value.trim(),

            district: campo("distrito").value.trim(),

            addressLine: campo("direccion").value.trim()
        }
    };

    if (Object.values(pedido.deliveryAddress).some(v => !v)) {

        mostrarMensaje(
            "Completa todos los campos de la dirección",
            "warning"
        );

        return;
    }

    enviando = true;

    mostrarCarrito();

    campo("btnConfirmar").textContent =
        "Registrando pedido...";

    try {

        const resultado = await api.crear(
            "orders",
            pedido
        );

        vaciarCarrito();

        campo("formPedido").reset();

        mostrarMensaje(
            resultado.mensaje ||
            "Pedido registrado correctamente",
            "success"
        );

    } catch (error) {

        mostrarMensaje(
            error.message +
            ". Si hubo un fallo de conexión, verifica tus pedidos antes de reintentar.",
            "danger"
        );

    } finally {

        enviando = false;

        campo("btnConfirmar").innerHTML =
            '<i class="bi bi-check-circle"></i> Confirmar pedido';

        mostrarCarrito();
    }
}

campo("formPedido").addEventListener(
    "submit",
    confirmarPedido
);

campo("btnVaciar").addEventListener("click", () => {

    if (enviando) {
        return;
    }

    if (confirm("¿Deseas eliminar todos los productos del carrito?")) {

        vaciarCarrito();

        mostrarCarrito();
    }
});

mostrarCarrito();