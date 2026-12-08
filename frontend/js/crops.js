import { api } from "./api.js";
import { iniciarCRUD } from "./crud.js";

const campo = id => document.getElementById(id);
const valor = id => campo(id).value.trim();

let atributos = [];

async function actualizarEstadisticas() {

    const cultivos = await api.listar("crops");

    const categorias = new Set(
        cultivos.map(c => c.category.trim().toLowerCase())
    );

    const totalAtributos = cultivos.reduce(
        (total, cultivo) =>
            total + (cultivo.attributeDefinitions ?? []).length,
        0
    );

    campo("totalCultivos").textContent = cultivos.length;

    campo("totalCategorias").textContent = categorias.size;

    campo("totalAtributos").textContent = totalAtributos;
}

function decorarCategorias() {

    campo("tablaRegistros")
        .querySelectorAll("tr")
        .forEach(fila => {

            const celda = fila.children[2];

            if (!celda || celda.querySelector(".status-badge")) {
                return;
            }

            const categoria = celda.textContent.trim();

            if (!categoria) {
                return;
            }

            const etiqueta = document.createElement("span");

            etiqueta.className = "status-badge status-active";

            const icono = document.createElement("i");

            icono.className = "bi bi-tag";

            etiqueta.append(
                icono,
                document.createTextNode(categoria)
            );

            celda.replaceChildren(etiqueta);
        });
}

const observador = new MutationObserver(() => {

    decorarCategorias();

    actualizarEstadisticas().catch(error => {
        console.error(error);
    });

});

observador.observe(campo("tablaRegistros"), {
    childList: true,
    subtree: true
});

function mostrarAtributos() {

    const lista = campo("listaAtributos");

    lista.replaceChildren();

    const tipos = {
        string: "Texto",
        number: "Número",
        boolean: "Verdadero/Falso"
    };

    atributos.forEach((atributo, indice) => {

        const elemento = document.createElement("li");

        elemento.className =
            "list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2 rounded-3 mb-2";

        const informacion = document.createElement("div");

        const nombre = document.createElement("strong");

        nombre.className = "text-success";

        nombre.textContent = atributo.name;

        const descripcion = document.createElement("div");

        descripcion.className = "small text-muted mt-1";

        descripcion.textContent =
            (tipos[atributo.dataType] ?? atributo.dataType) +
            (atributo.unit ? ` · ${atributo.unit}` : "");

        informacion.append(nombre, descripcion);

        const acciones = document.createElement("div");

        acciones.className = "d-flex align-items-center gap-2";

        const estado = document.createElement("span");

        estado.className = atributo.isRequired
            ? "status-badge status-warning"
            : "status-badge status-neutral";

        estado.textContent = atributo.isRequired
            ? "Obligatorio"
            : "Opcional";

        const boton = document.createElement("button");

        boton.type = "button";

        boton.className = "btn btn-sm btn-outline-danger";

        boton.setAttribute("aria-label", "Eliminar atributo");

        const icono = document.createElement("i");

        icono.className = "bi bi-trash";

        boton.appendChild(icono);

        boton.addEventListener("click", () => {

            atributos.splice(indice, 1);

            mostrarAtributos();

        });

        acciones.append(estado, boton);

        elemento.append(informacion, acciones);

        lista.appendChild(elemento);

    });
}

campo("btnAgregarAtributo").addEventListener("click", () => {

    const nombre = valor("attributeName");

    if (!nombre) {

        alert("Ingrese el nombre del atributo.");

        return;
    }

    if (
        atributos.some(
            a => a.name.toLowerCase() === nombre.toLowerCase()
        )
    ) {

        alert("Este atributo ya existe.");

        return;
    }

    const atributo = {
        name: nombre,
        dataType: valor("attributeType"),
        isRequired: valor("attributeRequired") === "true"
    };

    if (valor("attributeUnit")) {

        atributo.unit = valor("attributeUnit");

    }

    atributos.push(atributo);

    mostrarAtributos();

    campo("attributeName").value = "";

    campo("attributeUnit").value = "";

    campo("attributeType").value = "string";

    campo("attributeRequired").value = "false";

});

campo("formulario").addEventListener("reset", () => {

    atributos = [];

    mostrarAtributos();

});

iniciarCRUD({

    modulo: "crops",

    tituloCrear: "Registrar cultivo",

    preparar: async () => {

        await actualizarEstadisticas();

    },

    columnas: [

        {
            valor: c => c.commonName
        },

        {
            valor: c => c.scientificName ?? ""
        },

        {
            valor: c => c.category
        }

    ],

    obtenerDatos() {

        const datos = {
            commonName: valor("commonName"),
            category: valor("category"),
            attributeDefinitions: [...atributos]
        };

        if (valor("scientificName")) {

            datos.scientificName = valor("scientificName");

        }

        return datos;
    },

    cargarFormulario(cultivo) {

        campo("commonName").value =
            cultivo.commonName ?? "";

        campo("scientificName").value =
            cultivo.scientificName ?? "";

        campo("category").value =
            cultivo.category ?? "";

        atributos = cultivo.attributeDefinitions ?? [];

        mostrarAtributos();

    }

});