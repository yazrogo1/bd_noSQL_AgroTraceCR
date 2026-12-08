import { api } from "./api.js";

import {
    agregarProducto,
    contarProductos
} from "./cart.js";

const campo = id => document.getElementById(id);

let productos = [];

const imagenes = {
    cafe: "photo-1447933601403-0c6688de566e",
    banano: "photo-1571771894821-ce9b6c11b08e",
    tomate: "photo-1546094096-0df4bcaaa337",
    aguacate: "photo-1523049673857-eb18f1d7b578",
    naranja: "photo-1547514701-42782101795e",
    fresa: "photo-1464965911861-746a04b4bca6",
    manzana: "photo-1560806887-1e4cd0b6cbd6",
    zanahoria: "photo-1447175008436-054170c2e979"
};

function normalizar(texto) {
    return String(texto ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function escapar(texto) {
    const elemento = document.createElement("div");
    elemento.textContent = String(texto ?? "");
    return elemento.innerHTML;
}

function obtenerImagen(nombre) {

    const cultivo = normalizar(nombre);

    const clave = Object.keys(imagenes).find(
        nombre => cultivo.includes(nombre)
    );

    const imagen = imagenes[clave]
        ?? "photo-1542838132-92c53300491e";

    return `https://images.unsplash.com/${imagen}?auto=format&fit=crop&w=900&q=85`;
}

function obtenerPrecio(lote) {
    return Number(
        lote.unitPrice?.amount?.$numberDecimal
        ?? lote.unitPrice?.amount
        ?? 0
    );
}

function formatoPrecio(producto) {

    return new Intl.NumberFormat("es-CR", {
        style: "currency",
        currency: producto.unitPrice?.currency ?? "CRC",
        maximumFractionDigits: 2
    }).format(obtenerPrecio(producto));
}

function formatoFecha(fecha) {

    return new Date(fecha).toLocaleDateString("es-CR", {
        timeZone: "UTC"
    });
}

function certificacionVigente(certificacion) {

    const hoy = new Date();

    const fechaActual = Date.UTC(
        hoy.getFullYear(),
        hoy.getMonth(),
        hoy.getDate()
    );

    return !certificacion.revokedAt &&
        new Date(certificacion.issuedAt).getTime() <= fechaActual &&
        new Date(certificacion.expiresAt).getTime() >= fechaActual;
}

async function cargarCalificaciones() {

    await Promise.all(

        productos.map(async producto => {

            try {

                producto.calificaciones =
                    await api.consultar(
                        `reviews/lot/${producto._id}/stats`
                    );

            } catch (error) {

                producto.calificaciones = null;

                console.error(
                    "Error consultando calificaciones:",
                    error
                );
            }
        })
    );
}

async function cargarProductos() {

    try {

        const [
            lotes,
            cultivos,
            fincas,
            certificaciones
        ] = await Promise.all([
            api.listar("lots"),
            api.listar("crops"),
            api.listar("farms"),
            api.listar("certifications")
        ]);

        productos = lotes
            .filter(lote =>
                lote.status === "listed" &&
                lote.availableQuantity > 0
            )
            .map(lote => {

                const cultivo = cultivos.find(
                    c => c._id === lote.cropId
                );

                const finca = fincas.find(
                    f => f._id === lote.farmId
                );

                const certificados = certificaciones.filter(
                    c =>
                        (lote.certificationIds ?? []).includes(c._id) &&
                        c.farmId === lote.farmId &&
                        certificacionVigente(c)
                );

                return {
                    ...lote,
                    nombre: cultivo?.commonName ?? "Producto agrícola",
                    categoria: cultivo?.category ?? "Otros",
                    nombreCientifico: cultivo?.scientificName ?? "",
                    finca: finca?.name ?? "Finca no disponible",
                    provincia: finca?.address?.province ?? "",
                    certificados,
                    imagen: obtenerImagen(cultivo?.commonName)
                };
            });

        await cargarCalificaciones();

        cargarCategorias();

        mostrarProductos();

    } catch (error) {

        campo("mensaje").className = "alert alert-danger";

        campo("mensaje").textContent =
            "No fue posible cargar el catálogo: " + error.message;
    }
}

function cargarCategorias() {

    const categorias = [
        ...new Set(productos.map(p => p.categoria))
    ].sort();

    campo("filtroCategoria").replaceChildren(
        new Option("Todas las categorías", "")
    );

    categorias.forEach(categoria => {
        campo("filtroCategoria").add(
            new Option(categoria, categoria)
        );
    });
}

function filtrarProductos() {

    const busqueda = normalizar(campo("buscador").value);

    const categoria = campo("filtroCategoria").value;

    const orden = campo("ordenPrecio").value;

    const certificados = campo("soloCertificados").checked;

    const resultado = productos.filter(producto => {

        const texto = normalizar([
            producto.nombre,
            producto.variety,
            producto.categoria,
            producto.finca,
            producto.provincia,
            producto.lotCode
        ].join(" "));

        return texto.includes(busqueda) &&
            (!categoria || producto.categoria === categoria) &&
            (!certificados || producto.certificados.length > 0);
    });

    if (orden === "asc") {
        resultado.sort(
            (a, b) => obtenerPrecio(a) - obtenerPrecio(b)
        );
    } else if (orden === "desc") {
        resultado.sort(
            (a, b) => obtenerPrecio(b) - obtenerPrecio(a)
        );
    } else {
        resultado.sort(
            (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
        );
    }

    return resultado;
}

function actualizarContadorCarrito() {

    campo("contadorCarrito").textContent =
        contarProductos();
}

function agregarAlCarrito(producto) {

    try {

        agregarProducto(producto);

        actualizarContadorCarrito();

        campo("mensaje").className =
            "alert alert-success";

        campo("mensaje").textContent =
            producto.nombre + " agregado al carrito correctamente.";

    } catch (error) {

        campo("mensaje").className =
            "alert alert-danger";

        campo("mensaje").textContent =
            error.message;
    }
}

function generarCalificacion(producto) {

    const stats = producto.calificaciones;

    if (!stats) {

        return `
            <div class="product-rating">

                <span class="product-rating-text">
                    Calificación no disponible
                </span>

            </div>
        `;
    }

    if (stats.totalResenas === 0) {

        return `
            <div class="product-rating">

                <span class="product-rating-empty">
                    ☆☆☆☆☆
                </span>

                <span class="product-rating-text">
                    Sin calificaciones
                </span>

            </div>
        `;
    }

    const promedio = Number(stats.promedio);

    let estrellas = "";

    for (let i = 1; i <= 5; i++) {

        if (promedio >= i) {

            estrellas += '<i class="bi bi-star-fill"></i>';

        } else if (promedio >= i - 0.5) {

            estrellas += '<i class="bi bi-star-half"></i>';

        } else {

            estrellas += '<i class="bi bi-star"></i>';
        }
    }

    return `

        <div class="product-rating">

            <span class="product-rating-stars">

                ${estrellas}

            </span>

            <span class="product-rating-text">

                ${promedio.toFixed(1)}/5

                (${stats.totalResenas}
                ${stats.totalResenas === 1
                    ? "reseña"
                    : "reseñas"})

            </span>

        </div>
    `;
}

function mostrarProductos() {

    const resultado = filtrarProductos();

    const contenedor = campo("listaProductos");

    contenedor.replaceChildren();

    campo("totalProductos").textContent =
        `${resultado.length} ${resultado.length === 1 ? "producto" : "productos"}`;

    campo("sinProductos").classList.toggle(
        "d-none",
        resultado.length > 0
    );

    resultado.forEach(producto => {

        const columna = document.createElement("div");

        columna.className = "col-md-6 col-lg-4";

        columna.innerHTML = `
            <article class="product-card">

                <div class="product-image-wrapper">

                    <img
                        src="${producto.imagen}"
                        alt="Imagen representativa de ${escapar(producto.nombre)}"
                        class="product-image"
                        loading="lazy"
                    >

                    <span class="product-category">
                        ${escapar(producto.categoria)}
                    </span>

                    ${producto.certificados.length > 0 ? `
                        <span class="product-certified">
                            <i class="bi bi-shield-check"></i>
                            Certificado
                        </span>
                    ` : ""}

                </div>

                <div class="product-content">

                    <h3>${escapar(producto.nombre)}</h3>

                    <p class="product-variety">
                        ${escapar(producto.variety ?? producto.categoria)}
                    </p>

                    ${generarCalificacion(producto)}

                    <div class="product-farm">
                        <i class="bi bi-geo-alt"></i>
                        ${escapar(producto.finca)}
                        ${producto.provincia ? " · " + escapar(producto.provincia) : ""}
                    </div>

                    <div class="product-stock">
                        <i class="bi bi-check-circle-fill"></i>
                        ${escapar(producto.availableQuantity)}
                        ${escapar(producto.unit)} disponibles
                    </div>

                    <div class="product-price-section">

                        <div class="product-price">
                            ${escapar(formatoPrecio(producto))}
                            <small>/ ${escapar(producto.unit)}</small>
                        </div>

                        <button type="button" class="product-button">
                            Ver detalles
                            <i class="bi bi-arrow-right"></i>
                        </button>

                    </div>
                    <button type="button"
                        class="btn btn-success w-100 mt-3 btn-agregar">

                    <i class="bi bi-cart-plus"></i>

                    Agregar al carrito

                </button>

                </div>

            </article>
        `;

        const imagen = columna.querySelector("img");

        imagen.addEventListener("error", () => {
            imagen.style.display = "none";
        });

        columna.querySelector(".product-button")
            .addEventListener("click", () => {
                mostrarDetalle(producto);
            });

            const botonAgregar = columna.querySelector(".btn-agregar");

            botonAgregar.disabled =
                Number(producto.availableQuantity) < 1;

            botonAgregar.addEventListener("click", () => {

                agregarAlCarrito(producto);
            });

        contenedor.appendChild(columna);
    });
}

function crearDetalle(titulo, contenido) {

    return `
        <div class="col-md-6">

            <div class="detail-info">

                <span>${escapar(titulo)}</span>

                <strong>${escapar(contenido)}</strong>

            </div>

        </div>
    `;
}

function mostrarDetalle(producto) {

    campo("detalleTitulo").textContent = producto.nombre;

    const atributos = (producto.cropAttributes ?? [])
        .map(atributo => crearDetalle(
            atributo.name,
            `${atributo.value} ${atributo.unit ?? ""}`
        )).join("");

    const certificados = producto.certificados.length > 0
        ? producto.certificados.map(c => `
            <div class="status-badge status-active me-2 mb-2">
                <i class="bi bi-shield-check"></i>
                ${escapar(c.scheme)}
            </div>
        `).join("")
        : `<p class="text-muted">Sin certificaciones vigentes asociadas.</p>`;

    campo("detalleContenido").innerHTML = `

        <img
            src="${producto.imagen}"
            class="detail-image"
            alt="Imagen representativa de ${escapar(producto.nombre)}"
        >

        <div class="row g-3">

            ${crearDetalle("Código del lote", producto.lotCode)}

            ${crearDetalle("Cultivo", producto.nombre)}

            ${crearDetalle("Variedad", producto.variety ?? "No especificada")}

            ${crearDetalle("Categoría", producto.categoria)}

            ${crearDetalle("Finca productora", producto.finca)}

            ${crearDetalle("Provincia", producto.provincia || "No especificada")}

            ${crearDetalle("Fecha de cosecha", formatoFecha(producto.harvestDate))}

            ${crearDetalle("Cantidad disponible", `${producto.availableQuantity} ${producto.unit}`)}

            ${crearDetalle("Precio unitario", formatoPrecio(producto))}

            ${crearDetalle("Estado", "Disponible")}

            ${crearDetalle(
                "Calificación promedio",

                !producto.calificaciones

                    ? "No disponible"

                    : producto.calificaciones.totalResenas > 0

                        ? `${Number(
                            producto.calificaciones.promedio
                        ).toFixed(1)}/5`

                        : "Sin calificaciones"
            )}

            ${crearDetalle(
                "Cantidad de reseñas",
                producto.calificaciones?.totalResenas
                    ?? "No disponible"
            )}

            ${atributos}

        </div>

        <hr class="my-4">

        <h5 class="mb-3">
            <i class="bi bi-shield-check"></i>
            Certificaciones
        </h5>

        ${certificados}

    `;

    const imagen = campo("detalleContenido").querySelector("img");

    imagen.addEventListener("error", () => {
        imagen.style.display = "none";
    });

    bootstrap.Modal
        .getOrCreateInstance(campo("detalleProducto"))
        .show();
}

campo("buscador").addEventListener(
    "input",
    mostrarProductos
);

campo("filtroCategoria").addEventListener(
    "change",
    mostrarProductos
);

campo("ordenPrecio").addEventListener(
    "change",
    mostrarProductos
);

campo("soloCertificados").addEventListener(
    "change",
    mostrarProductos
);

campo("btnLimpiar").addEventListener("click", () => {

    campo("buscador").value = "";
    campo("filtroCategoria").value = "";
    campo("ordenPrecio").value = "recent";
    campo("soloCertificados").checked = false;

    mostrarProductos();
});

cargarProductos();
actualizarContadorCarrito();