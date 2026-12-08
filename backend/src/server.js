import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { connectDB } from "./config/database.js";

import {
    configurarValidaciones,
    configurarOrganizationsFarms,
    configurarCrops,
    configurarLots,
    configurarCertifications
} from "./config/validations.js";

import usersRoutes from "./routes/users.routers.js";
import organizationsRoutes from "./routes/organizations.routers.js";
import farmsRoutes from "./routes/farms.routers.js";
import cropsRoutes from "./routes/crops.routers.js";
import lotsRoutes from "./routes/lots.routers.js";
import certificationsRoutes from "./routes/certifications.routers.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        mensaje: "Bienvenido a la API de AgroTraceCR"
    });
});

app.get("/api/health", (req, res) => {
    res.json({
        estado: "Servidor funcionando correctamente",
        proyecto: "AgroTraceCR"
    });
});

app.use("/api/users", usersRoutes);
app.use("/api/organizations", organizationsRoutes);
app.use("/api/farms", farmsRoutes);
app.use("/api/crops", cropsRoutes);
app.use("/api/lots", lotsRoutes);
app.use("/api/certifications", certificationsRoutes);

async function iniciarServidor() {
    try {

        await connectDB();

        await configurarValidaciones();
        await configurarOrganizationsFarms();
        await configurarCrops();
        await configurarLots();
        await configurarCertifications();

        app.listen(PORT, () => {
            console.log(
                `Servidor ejecutándose en http://localhost:${PORT}`
            );
        });

    } catch (error) {
        console.error(
            "Error al iniciar el servidor:",
            error
        );

        process.exit(1);
    }
}

iniciarServidor();