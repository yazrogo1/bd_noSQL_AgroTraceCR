import { api } from "./api.js";

import { contarProductos } from "./cart.js";

// Comprador utilizado durante las pruebas
const BUYER_ID = "6b1496021575296108bb8af6";

async function cargarDashboard() {

    const estado = document.getElementById(
        "estadoConexion"
    );

    const modulos = [

        ["users", "totalUsuarios"],

        ["organizations", "totalOrganizaciones"],

        ["farms", "totalFincas"],

        ["crops", "totalCultivos"],

        ["lots", "totalLotes"],

        ["certifications", "totalCertificaciones"],

        [
            `orders/buyer/${BUYER_ID}`,
            "totalPedidos"
        ],

        [
            `reviews?buyerId=${BUYER_ID}`,
            "totalResenas"
        ]

    ];

    // Consultar productos almacenados en el carrito

    document.getElementById("totalCarrito")
        .textContent = contarProductos();

    // Comprobar conexión con el backend

    try {

        await api.comprobarConexion();

        estado.textContent = "Servidor conectado";

        estado.className =
            "badge rounded-pill text-bg-success";

    } catch (error) {

        estado.textContent = "Servidor desconectado";

        estado.className =
            "badge rounded-pill text-bg-danger";

        console.error(error);
    }

    // Consultar los indicadores de cada módulo

    await Promise.all(

        modulos.map(async ([ruta, id]) => {

            const elemento =
                document.getElementById(id);

            try {

                const datos = await api.consultar(ruta);

                elemento.textContent = datos.length;

            } catch (error) {

                elemento.textContent = "--";

                console.error(ruta, error);
            }
        })
    );
}

cargarDashboard();

// Actualizar información al regresar a la página

window.addEventListener("pageshow", evento => {

    if (evento.persisted) {

        cargarDashboard();
    }
});

// Actualizar el carrito si cambia en otra pestaña

window.addEventListener("storage", evento => {

    if (evento.key === "agrotrace_cart") {

        document.getElementById("totalCarrito")
            .textContent = contarProductos();
    }
});