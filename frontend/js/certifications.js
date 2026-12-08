import { api } from "./api.js";
import { iniciarCRUD } from "./crud.js";

const campo = id => document.getElementById(id);
const valor = id => campo(id).value;

let organizaciones = [];
let fincas = [];

function cargarOpciones(select, registros, etiqueta, texto) {

    select.replaceChildren();

    select.add(new Option(texto, ""));

    registros.forEach(registro => {
        select.add(
            new Option(etiqueta(registro), registro._id)
        );
    });
}

function obtenerEstado(registro) {

    const hoy = new Date();

    const fechaActual = Date.UTC(
        hoy.getFullYear(),
        hoy.getMonth(),
        hoy.getDate()
    );

    const vencimiento = new Date(registro.expiresAt).getTime();

    const dias = Math.ceil(
        (vencimiento - fechaActual) / 86400000
    );

    if (registro.revokedAt) {
        return "Revocada";
    }

    if (dias < 0) {
        return "Vencida";
    }

    if (dias <= 30) {
        return "Próxima a vencer";
    }

    return "Vigente";
}

function formatoFecha(fecha) {

    if (!fecha) {
        return "";
    }

    return new Date(fecha).toLocaleDateString("es-CR", {
        timeZone: "UTC"
    });
}

async function actualizarEstadisticas() {

    const registros = await api.listar("certifications");

    campo("totalCertificaciones").textContent =
        registros.length;

    campo("totalVigentes").textContent =
        registros.filter(
            r => obtenerEstado(r) === "Vigente"
        ).length;

    campo("totalProximas").textContent =
        registros.filter(
            r => obtenerEstado(r) === "Próxima a vencer"
        ).length;

    campo("totalVencidas").textContent =
        registros.filter(
            r => ["Vencida", "Revocada"].includes(
                obtenerEstado(r)
            )
        ).length;
}

function decorarEstados() {

    const clases = {
        "Vigente": "status-active",
        "Próxima a vencer": "status-warning",
        "Vencida": "status-danger",
        "Revocada": "status-danger"
    };

    const iconos = {
        "Vigente": "bi-check-circle",
        "Próxima a vencer": "bi-clock",
        "Vencida": "bi-exclamation-circle",
        "Revocada": "bi-x-circle"
    };

    campo("tablaRegistros")
        .querySelectorAll("tr")
        .forEach(fila => {

            const celda = fila.children[5];

            if (!celda || celda.querySelector(".status-badge")) {
                return;
            }

            const estado = celda.textContent.trim();

            if (!clases[estado]) {
                return;
            }

            const badge = document.createElement("span");

            badge.className =
                `status-badge ${clases[estado]}`;

            const icono = document.createElement("i");

            icono.className = `bi ${iconos[estado]}`;

            badge.append(
                icono,
                document.createTextNode(estado)
            );

            celda.replaceChildren(badge);
        });
}

const observador = new MutationObserver(() => {
    decorarEstados();

    actualizarEstadisticas().catch(error => {
        console.error(error);
    });
});

observador.observe(campo("tablaRegistros"), {
    childList: true,
    subtree: true
});

campo("formulario").addEventListener("reset", () => {
    campo("revokedAt").closest("details").open = false;
});

iniciarCRUD({

    modulo: "certifications",

    tituloCrear: "Registrar certificación",

    preparar: async () => {

        organizaciones = await api.listar("organizations");

        fincas = await api.listar("farms");

        cargarOpciones(
            campo("certifierId"),
            organizaciones,
            o => o.legalName,
            "Seleccione una organización"
        );

        cargarOpciones(
            campo("farmId"),
            fincas,
            f => f.name,
            "Seleccione una finca"
        );

        await actualizarEstadisticas();
    },

    columnas: [
        {
            valor: r => r.certificateNumber
        },
        {
            valor: r => r.scheme
        },
        {
            valor: r => fincas.find(
                f => f._id === r.farmId
            )?.name ?? r.farmId
        },
        {
            valor: r => organizaciones.find(
                o => o._id === r.certifierId
            )?.legalName ?? r.certifierId
        },
        {
            valor: r => formatoFecha(r.expiresAt)
        },
        {
            valor: r => obtenerEstado(r)
        }
    ],

    obtenerDatos: () => {

        const datos = {
            certifierId: valor("certifierId"),
            farmId: valor("farmId"),
            scheme: valor("scheme").trim(),
            certificateNumber: valor("certificateNumber").trim(),
            issuedAt: valor("issuedAt"),
            expiresAt: valor("expiresAt"),
            documentUrl: valor("documentUrl").trim()
        };

        if (valor("revokedAt")) {
            datos.revokedAt = valor("revokedAt");
        }

        if (valor("revocationReason").trim()) {
            datos.revocationReason =
                valor("revocationReason").trim();
        }

        return datos;
    },

    cargarFormulario: registro => {

        campo("certifierId").value = registro.certifierId;

        campo("farmId").value = registro.farmId;

        campo("scheme").value = registro.scheme;

        campo("certificateNumber").value =
            registro.certificateNumber;

        campo("issuedAt").value =
            registro.issuedAt.slice(0, 10);

        campo("expiresAt").value =
            registro.expiresAt.slice(0, 10);

        campo("documentUrl").value =
            registro.documentUrl;

        campo("revokedAt").value =
            registro.revokedAt?.slice(0, 10) ?? "";

        campo("revocationReason").value =
            registro.revocationReason ?? "";

        campo("revokedAt").closest("details").open =
            Boolean(registro.revokedAt);
    }
});