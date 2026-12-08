const CLAVE_CARRITO = "agrotrace_cart";

export function obtenerCarrito() {

    try {
        const datos = JSON.parse(
            localStorage.getItem(CLAVE_CARRITO) || "[]"
        );

        return Array.isArray(datos) ? datos : [];

    } catch {
        return [];
    }
}

function guardarCarrito(carrito) {

    localStorage.setItem(
        CLAVE_CARRITO,
        JSON.stringify(carrito)
    );
}

export function agregarProducto(producto) {

    const carrito = obtenerCarrito();

    const disponible = Number(producto.availableQuantity);

    const precio = Number(
        producto.unitPrice.amount?.$numberDecimal ??
        producto.unitPrice.amount
    );

    if (!Number.isFinite(disponible) || disponible < 1) {
        throw new Error("El producto no tiene suficiente inventario");
    }

    if (!Number.isFinite(precio) || precio < 0) {
        throw new Error("El precio del producto no es válido");
    }

    const existente = carrito.find(
        item => item.lotId === producto._id
    );

    if (existente) {

        if (existente.quantity + 1 > disponible) {
            throw new Error("No hay más unidades disponibles");
        }

        existente.quantity += 1;
        existente.availableQuantity = disponible;
        existente.unitPrice = precio;

    } else {

        carrito.push({
            lotId: producto._id,
            lotCode: producto.lotCode,
            nombre: producto.nombre,
            unit: producto.unit,
            unitPrice: precio,
            currency: producto.unitPrice.currency,
            availableQuantity: disponible,
            quantity: 1
        });
    }

    guardarCarrito(carrito);
}

export function actualizarCantidad(lotId, cantidad) {

    const carrito = obtenerCarrito();

    const producto = carrito.find(
        item => item.lotId === lotId
    );

    if (!producto) {
        throw new Error("Producto no encontrado");
    }

    if (
        !Number.isFinite(cantidad) ||
        cantidad <= 0 ||
        cantidad > producto.availableQuantity
    ) {
        throw new Error("Cantidad inválida o inventario insuficiente");
    }

    producto.quantity = cantidad;

    guardarCarrito(carrito);
}

export function eliminarProducto(lotId) {

    const carrito = obtenerCarrito().filter(
        item => item.lotId !== lotId
    );

    guardarCarrito(carrito);
}

export function vaciarCarrito() {

    localStorage.removeItem(CLAVE_CARRITO);
}

export function contarProductos() {

    return obtenerCarrito().length;
}

export function calcularTotal() {

    return obtenerCarrito().reduce(
        (total, producto) => total +
            Math.round(producto.unitPrice * producto.quantity * 100),
        0
    ) / 100;
}