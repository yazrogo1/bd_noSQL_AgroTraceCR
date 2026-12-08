// Utilidades de prueba: base de datos aislada por archivo y servidor real
// levantado en un puerto libre. Requiere MongoDB en ejecución.

import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const BACKEND = fileURLToPath(new URL("..", import.meta.url));

export const MONGODB_URI =
    process.env.MONGODB_URI || "mongodb://localhost:27017";

export async function conectar(nombreBase) {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    return { client, db: client.db(nombreBase) };
}

function puertoLibre() {
    return new Promise((resolve, reject) => {
        const servidor = createServer();
        servidor.on("error", reject);
        servidor.listen(0, () => {
            const { port } = servidor.address();
            servidor.close(() => resolve(port));
        });
    });
}

export async function iniciarServidor(nombreBase) {

    const puerto = await puertoLibre();

    const proceso = spawn(process.execPath, ["src/server.js"], {
        cwd: BACKEND,
        env: {
            ...process.env,
            PORT: String(puerto),
            DB_NAME: nombreBase
        },
        stdio: ["ignore", "pipe", "pipe"]
    });

    let salida = "";
    proceso.stdout.on("data", parte => { salida += parte; });
    proceso.stderr.on("data", parte => { salida += parte; });

    const url = `http://127.0.0.1:${puerto}/api`;
    const limite = Date.now() + 15000;

    while (true) {
        if (proceso.exitCode !== null) {
            throw new Error(`El servidor terminó al iniciar:\n${salida}`);
        }

        try {
            if ((await fetch(`${url}/health`)).ok) break;
        } catch {
            // Todavía no acepta conexiones.
        }

        if (Date.now() > limite) {
            proceso.kill();
            throw new Error(`El servidor no respondió a tiempo:\n${salida}`);
        }

        await new Promise(resolve => setTimeout(resolve, 100));
    }

    return {
        url,
        salida: () => salida,
        async detener() {
            if (proceso.exitCode !== null) return;
            proceso.kill();
            await once(proceso, "exit");
        }
    };
}

export async function pedir(url, ruta, metodo = "GET", cuerpo, encabezados = {}) {

    const respuesta = await fetch(`${url}/${ruta}`, {
        method: metodo,
        headers: { "Content-Type": "application/json", ...encabezados },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
    });

    const texto = await respuesta.text();
    let body = null;

    if (texto) {
        try {
            body = JSON.parse(texto);
        } catch {
            body = texto;
        }
    }

    return { status: respuesta.status, body };
}
