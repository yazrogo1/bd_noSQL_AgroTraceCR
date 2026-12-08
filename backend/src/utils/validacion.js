// Validaciones comunes de sensors, sensorReadings y qrScans.

import { ObjectId } from "mongodb";
import { errorValidacion } from "../controllers/crud.controller.js";

export { errorValidacion };

// ObjectId.isValid también acepta cualquier texto de 12 caracteres; aquí solo 24 hexadecimales.
export function idValido(valor) {
    return typeof valor === "string" && /^[0-9a-f]{24}$/i.test(valor);
}

export function convertirId(valor, descripcion) {
    if (!idValido(valor)) {
        errorValidacion(`${descripcion} inválido`);
    }

    return new ObjectId(valor);
}

export function convertirFecha(valor, descripcion) {
    const fecha = new Date(valor);

    if (
        (typeof valor !== "string" && typeof valor !== "number") ||
        valor === "" ||
        Number.isNaN(fecha.getTime())
    ) {
        errorValidacion(`${descripcion} inválida`);
    }

    return fecha;
}

// Filtro ?from=&to= sobre el campo de tiempo indicado.
export function rangoFechas(query, campo) {
    const rango = {};

    if (query.from !== undefined) {
        rango.$gte = convertirFecha(query.from, "Fecha inicial");
    }

    if (query.to !== undefined) {
        rango.$lte = convertirFecha(query.to, "Fecha final");
    }

    if (rango.$gte && rango.$lte && rango.$gte > rango.$lte) {
        errorValidacion("La fecha inicial no puede ser posterior a la final");
    }

    return Object.keys(rango).length ? { [campo]: rango } : {};
}

export function leerLimite(valor, porDefecto, maximo) {
    if (valor === undefined) {
        return porDefecto;
    }

    const limite = Number(valor);

    if (!Number.isInteger(limite) || limite < 1 || limite > maximo) {
        errorValidacion(`El límite debe ser un entero entre 1 y ${maximo}`);
    }

    return limite;
}

export function responderError(
    res,
    error,
    mensajeDuplicado = "Ya existe un registro con esos datos"
) {
    if (error.status) {
        return res.status(error.status).json({ mensaje: error.message });
    }

    if (error.code === 11000) {
        return res.status(409).json({ mensaje: mensajeDuplicado });
    }

    if (error.code === 121) {
        return res.status(400).json({
            mensaje: "Los datos no cumplen las validaciones"
        });
    }

    console.error(error);

    return res.status(500).json({ mensaje: "Error interno del servidor" });
}
