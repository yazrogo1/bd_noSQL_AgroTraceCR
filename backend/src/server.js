import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { connectDB } from "./config/database.js";

import {
    configurarValidaciones,
    configurarOrganizationsFarms,
    configurarCrops,
    configurarLots,
    configurarCertifications,
    configurarOrders,
    configurarShipments,
    configurarReviews,
    configurarSensors,
    configurarSensorReadings,
    configurarQrScans
} from "./config/validations.js";

import usersRoutes from "./routes/users.routers.js";
import organizationsRoutes from "./routes/organizations.routers.js";
import farmsRoutes from "./routes/farms.routers.js";
import cropsRoutes from "./routes/crops.routers.js";
import lotsRoutes from "./routes/lots.routers.js";
import certificationsRoutes from "./routes/certifications.routers.js";
import ordersRoutes from "./routes/orders.routers.js";
import shipmentsRoutes from "./routes/shipments.routers.js";
import reviewsRoutes from "./routes/reviews.routers.js";
import sensorsRoutes from "./routes/sensors.routers.js";
import sensorReadingsRoutes from "./routes/sensorReadings.routers.js";
import qrScansRoutes from "./routes/qrScans.routers.js";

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
app.use("/api/orders", ordersRoutes);
app.use("/api/shipments", shipmentsRoutes);
app.use("/api/reviews", reviewsRoutes);
app.use("/api/sensors", sensorsRoutes);
app.use("/api/sensorReadings", sensorReadingsRoutes);
app.use("/api/qrScans", qrScansRoutes);

async function iniciarServidor() {
    try {

        await connectDB();

        // Integrante 1
        await configurarValidaciones();
        await configurarOrganizationsFarms();

        // Integrante 2
        await configurarCrops();
        await configurarLots();
        await configurarCertifications();

        // Integrante 3
        await configurarOrders();
        await configurarShipments();
        await configurarReviews();

        // Integrante 4
        await configurarSensors();
        await configurarSensorReadings();
        await configurarQrScans();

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
