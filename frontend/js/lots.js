import { api } from "./api.js";
import { iniciarCRUD } from "./crud.js";

const campo = id => document.getElementById(id);
const valor = id => campo(id).value;

let fincas = [];
let cultivos = [];
let certificaciones = [];

async function actualizarEstadisticas() {

    const lotes = await api.listar("lots");

    campo("totalLotes").textContent = lotes.length;

    campo("totalDisponibles").textContent =
        lotes.filter(l => l.status === "listed").length;

    campo("totalBorradores").textContent =
        lotes.filter(l => l.status === "draft").length;

    campo("totalVendidos").textContent =
        lotes.filter(l => l.status === "sold").length;
}

function decorarEstados() {

    const estados = {
        Disponible: {
            clase: "status-active",
            icono: "bi bi-check-circle"
        },
        Borrador: {
            clase: "status-warning",
            icono: "bi bi-pencil-square"
        },
        Vendido: {
            clase: "status-neutral",
            icono: "bi bi-bag-check"
        }
    };

    campo("tablaRegistros")
        .querySelectorAll("tr")
        .forEach(fila => {

            const celda = fila.children[6];

            if (!celda || celda.querySelector(".status-badge")) {
                return;
            }

            const estado = celda.textContent.trim();

            const configuracion = estados[estado];

            if (!configuracion) {
                return;
            }

            const etiqueta = document.createElement("span");

            etiqueta.className =
                `status-badge ${configuracion.clase}`;

            const icono = document.createElement("i");

            icono.className = configuracion.icono;

            etiqueta.append(
                icono,
                document.createTextNode(estado)
            );

            celda.replaceChildren(etiqueta);

        });
}

const observador = new MutationObserver(() => {

    decorarEstados();

    actualizarEstadisticas().catch(error => {
        console.error(error);
    });

});

observador.observe(campo("tablaRegistros"), {
    childList: true
});

function cargarOpciones(select, registros, etiqueta, texto) {

    select.replaceChildren();

    if (texto) {
        select.add(new Option(texto, ""));
    }

    registros.forEach(registro => {
        select.add(new Option(etiqueta(registro), registro._id));
    });
}

function mostrarCertificaciones(seleccionadas = []) {

    const disponibles = certificaciones.filter(
        c => c.farmId === valor("farmId")
    );

    cargarOpciones(
        campo("certificationIds"),
        disponibles,
        c => c.scheme + " - " + c.certificateNumber
    );

    Array.from(campo("certificationIds").options).forEach(opcion => {
        opcion.selected = seleccionadas.includes(opcion.value);
    });
}

function mostrarAtributos(guardados = []) {

    const contenedor = campo("atributosCultivo");

    contenedor.replaceChildren();

    const cultivo = cultivos.find(
        c => c._id === valor("cropId")
    );

    const atributos = cultivo?.attributeDefinitions ?? [];

    if (atributos.length === 0) {

        const mensaje = document.createElement("p");

        mensaje.className = "text-muted small mb-0";

        mensaje.textContent = cultivo
            ? "Este cultivo no tiene atributos personalizados."
            : "Seleccione un cultivo para mostrar sus atributos.";

        contenedor.appendChild(mensaje);

        return;
    }

    atributos.forEach((atributo, indice) => {

        const columna = document.createElement("div");

        columna.className = "col-md-4";

        const etiqueta = document.createElement("label");

        etiqueta.className = "form-label";

        etiqueta.textContent = atributo.name;

        if (atributo.unit) {
            etiqueta.textContent += ` (${atributo.unit})`;
        }

        if (atributo.isRequired) {

            const indicador = document.createElement("span");

            indicador.className = "text-danger";

            indicador.textContent = " *";

            etiqueta.appendChild(indicador);
        }

        let entrada;

        if (atributo.dataType === "boolean") {

            entrada = document.createElement("select");

            entrada.className = "form-select";

            entrada.add(new Option("Seleccione", ""));
            entrada.add(new Option("Sí", "true"));
            entrada.add(new Option("No", "false"));

        } else {

            entrada = document.createElement("input");

            entrada.className = "form-control";

            entrada.type = atributo.dataType === "number"
                ? "number"
                : "text";

            entrada.placeholder = `Ingrese ${atributo.name.toLowerCase()}`;

            if (atributo.dataType === "number") {
                entrada.step = "any";
            }
        }

        entrada.id = `atributo-${indice}`;

        entrada.required = atributo.isRequired;

        etiqueta.htmlFor = entrada.id;

        const guardado = guardados.find(
            a => a.name === atributo.name
        );

        if (guardado) {
            entrada.value = String(guardado.value);
        }

        columna.append(etiqueta, entrada);

        contenedor.appendChild(columna);

    });
}

function obtenerAtributos() {

    const cultivo = cultivos.find(
        c => c._id === valor("cropId")
    );

    const atributos = cultivo?.attributeDefinitions ?? [];

    return atributos.flatMap((atributo, indice) => {

        let dato = valor(`atributo-${indice}`);

        if (dato === "") {
            return [];
        }

        if (atributo.dataType === "number") {
            dato = Number(dato);
        }

        if (atributo.dataType === "boolean") {
            dato = dato === "true";
        }

        const resultado = {
            name: atributo.name,
            value: dato
        };

        if (atributo.unit) {
            resultado.unit = atributo.unit;
        }

        return [resultado];

    });
}

function obtenerPrecio(registro) {

    return registro.unitPrice?.amount?.$numberDecimal
        ?? registro.unitPrice?.amount
        ?? 0;
}

campo("cropId").addEventListener("change", () => {

    mostrarAtributos();

});

campo("farmId").addEventListener("change", () => {

    mostrarCertificaciones();

});

campo("formulario").addEventListener("reset", () => {

    const contenedor = campo("atributosCultivo");

    contenedor.replaceChildren();

    const mensaje = document.createElement("p");

    mensaje.className = "text-muted small mb-0";

    mensaje.textContent =
        "Seleccione un cultivo para mostrar sus atributos.";

    contenedor.appendChild(mensaje);

    campo("certificationIds").replaceChildren();

});

iniciarCRUD({

    modulo: "lots",

    tituloCrear: "Registrar lote",

    preparar: async () => {

        fincas = await api.listar("farms");

        cultivos = await api.listar("crops");

        try {

            certificaciones = await api.listar("certifications");

        } catch (error) {

            certificaciones = [];

        }

        cargarOpciones(
            campo("farmId"),
            fincas,
            f => f.name,
            "Seleccione una finca"
        );

        cargarOpciones(
            campo("cropId"),
            cultivos,
            c => c.commonName,
            "Seleccione un cultivo"
        );

        mostrarAtributos();

        mostrarCertificaciones();

        await actualizarEstadisticas();

    },

    columnas: [

        {
            valor: r => r.lotCode
        },

        {
            valor: r => fincas.find(
                f => f._id === r.farmId
            )?.name ?? r.farmId
        },

        {
            valor: r => cultivos.find(
                c => c._id === r.cropId
            )?.commonName ?? r.cropId
        },

        {
            valor: r => `${r.harvestedQuantity} ${r.unit}`
        },

        {
            valor: r => `${r.availableQuantity} ${r.unit}`
        },

        {
            valor: r => new Intl.NumberFormat("es-CR", {
                style: "currency",
                currency: r.unitPrice?.currency ?? "CRC"
            }).format(Number(obtenerPrecio(r)))
        },

        {
            valor: r => ({
                listed: "Disponible",
                draft: "Borrador",
                sold: "Vendido"
            })[r.status] ?? r.status
        }

    ],

    obtenerDatos: () => {

        const datos = {

            lotCode: valor("lotCode").trim(),

            farmId: valor("farmId"),

            cropId: valor("cropId"),

            harvestDate: valor("harvestDate"),

            unit: valor("unit"),

            harvestedQuantity: Number(valor("harvestedQuantity")),

            availableQuantity: Number(valor("availableQuantity")),

            unitPrice: {
                amount: valor("unitPrice"),
                currency: "CRC"
            },

            cropAttributes: obtenerAtributos(),

            certificationIds: Array.from(
                campo("certificationIds").selectedOptions
            ).map(opcion => opcion.value),

            status: valor("status")

        };

        if (valor("variety").trim()) {

            datos.variety = valor("variety").trim();

        }

        return datos;

    },

    cargarFormulario: registro => {

        campo("lotCode").value = registro.lotCode;

        campo("farmId").value = registro.farmId;

        campo("cropId").value = registro.cropId;

        campo("variety").value = registro.variety ?? "";

        campo("harvestDate").value =
            registro.harvestDate.slice(0, 10);

        campo("unit").value = registro.unit;

        campo("harvestedQuantity").value =
            registro.harvestedQuantity;

        campo("availableQuantity").value =
            registro.availableQuantity;

        campo("unitPrice").value = obtenerPrecio(registro);

        campo("status").value = registro.status;

        mostrarAtributos(registro.cropAttributes ?? []);

        mostrarCertificaciones(
            registro.certificationIds ?? []
        );

    }

});