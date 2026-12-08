# AgroTrace CR

Plataforma web de comercialización directa y trazabilidad de productos agrícolas costarricenses. Conecta a productores, compradores, transportistas y certificadoras, y permite seguir cada lote desde la finca hasta el consumidor mediante sensores y códigos QR.

![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-7%2B-47A248?logo=mongodb&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?logo=bootstrap&logoColor=white)

Proyecto final del curso de Bases de Datos (NoSQL) de la Universidad Fidélitas, 2026.

## Tabla de contenido

- [Funcionalidades](#funcionalidades)
- [Tecnologías](#tecnologías)
- [Arquitectura](#arquitectura)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Modelo de datos](#modelo-de-datos)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Configuración](#configuración)
- [Ejecución](#ejecución)
- [Datos de prueba](#datos-de-prueba)
- [API REST](#api-rest)
- [Pruebas](#pruebas)
- [Flujo de trabajo con Git](#flujo-de-trabajo-con-git)
- [Equipo](#equipo)
- [Limitaciones conocidas](#limitaciones-conocidas)
- [Licencia](#licencia)

## Funcionalidades

| Módulo | Qué permite | Pantallas |
|---|---|---|
| **Administración** | Registrar usuarios (productores, compradores, transportistas, certificadores y administradores), organizaciones y fincas con su ubicación GeoJSON. | `users.html`, `organizations.html`, `farms.html` |
| **Producción agrícola** | Definir cultivos con atributos propios, registrar lotes de cosecha con precio, inventario y código QR, y asociar certificaciones a las fincas. | `crops.html`, `lots.html`, `certifications.html` |
| **Compras y distribución** | Consultar el catálogo, armar el carrito, crear y cancelar pedidos, dar seguimiento a los envíos y calificar los lotes comprados. | `catalog.html`, `orders.html`, `order-history.html`, `shipment-tracking.html`, `reviews.html` |
| **Monitoreo y trazabilidad** | Registrar sensores IoT de fincas y camiones refrigerados, analizar sus lecturas en el tiempo, generar el QR de cada lote y medir sus escaneos. | `sensors.html`, `sensor-readings.html`, `qr-scans.html`, `trace.html` |

La página de inicio (`index.html`) muestra los indicadores de todos los módulos. `trace.html` es la página pública que abre el código QR de un lote: muestra su origen, sus certificaciones y las condiciones de la finca, y registra el escaneo sin guardar datos personales.

## Tecnologías

| Capa | Tecnologías |
|---|---|
| Frontend | HTML, CSS, Bootstrap 5.3, Bootstrap Icons y JavaScript (módulos ES). Chart.js para gráficos y qrcode-generator para los códigos QR. |
| Backend | Node.js, Express 5, driver oficial de MongoDB (v7), dotenv, cors y bcryptjs. |
| Base de datos | MongoDB: validación con `$jsonSchema`, colecciones de series de tiempo, índices únicos, parciales, compuestos y `2dsphere`, y agregaciones. |
| Pruebas | `node:test` (incluido en Node.js) y Postman / newman. |

## Arquitectura

```mermaid
flowchart LR
    navegador["Navegador<br/>frontend/ HTML, CSS y JS"] -->|"fetch, JSON"| api["API REST<br/>backend/ Node.js + Express"]
    celular["Celular<br/>escanea el QR del lote"] -->|"trace.html"| api
    api -->|"driver oficial"| mongo[("MongoDB<br/>base AgroTraceCR")]
```

El frontend son páginas estáticas que consumen la API mediante `frontend/js/api.js`. Al iniciar, la API se conecta a MongoDB y crea o actualiza las colecciones, sus validadores y sus índices; la operación es idempotente, así que puede repetirse en cada arranque.

## Estructura del proyecto

```text
bd_noSQL_AgroTraceCR/
├── backend/
│   ├── src/
│   │   ├── config/        # conexión, validadores ($jsonSchema), índices y catálogos
│   │   ├── controllers/   # reglas de negocio y validación de cada módulo
│   │   ├── models/        # acceso a MongoDB: consultas y agregaciones
│   │   ├── routes/        # rutas de Express por colección
│   │   ├── seed/          # datos de prueba compartidos
│   │   ├── utils/         # utilidades de validación
│   │   └── server.js      # punto de entrada de la API
│   ├── tests/             # pruebas automatizadas (node:test)
│   ├── postman/           # colección de Postman
│   ├── .env.example       # plantilla de variables de entorno
│   └── package.json
├── frontend/
│   ├── css/               # estilos compartidos y de cada módulo
│   ├── js/                # un script por pantalla y el cliente de la API (api.js)
│   └── *.html             # pantallas
└── README.md
```

## Modelo de datos

La base de datos `AgroTraceCR` tiene 12 colecciones. Los nombres de colecciones y campos están en inglés y en camelCase, y las relaciones se guardan como referencias `ObjectId`.

| Colección | Contenido | Validación | Índices principales |
|---|---|---|---|
| `users` | Personas de la plataforma, con rol y estado; la contraseña se guarda como hash bcrypt | `$jsonSchema` | `email` único; `idType` + `idNumber` único |
| `organizations` | Restaurantes, supermercados, cooperativas, empresas de transporte y certificadoras | `$jsonSchema` | `legalId` y `email` únicos; `location` 2dsphere |
| `farms` | Fincas de cada productor: dirección, coordenadas, área y altitud | `$jsonSchema` | `location` 2dsphere; `producerId` |
| `crops` | Catálogo de cultivos y la definición de sus atributos | `$jsonSchema` | `commonName`; `category` |
| `lots` | Lotes de cosecha: código, token QR, cantidades, precio Decimal128, atributos y certificaciones | `$jsonSchema` | `lotCode` y `qrToken` únicos; `farmId`, `cropId`, `status`, `harvestDate` |
| `certifications` | Certificaciones de una finca, con emisión, vencimiento y revocación | `$jsonSchema` | `certifierId` + `certificateNumber` único; `farmId`, `scheme`, `expiresAt` |
| `orders` | Pedidos con sus líneas, total en Decimal128, dirección de entrega y estado | `$jsonSchema` | `buyerId` + `createdAt`; `status`; `items.lotId` |
| `shipments` | Envíos de un pedido con su historial de seguimiento | `$jsonSchema` | `orderId` y `trackingNumber` únicos; `carrierId` + `status` |
| `reviews` | Calificación de 1 a 5 y comentario sobre un lote comprado | `$jsonSchema` | `buyerId` + `orderId` + `lotId` único; `lotId` + `createdAt` |
| `sensors` | Sensores de una finca o de un vehículo de transporte: magnitud y unidad | `$jsonSchema` estricto, sin campos extra | `serialNumber` único; `farmId` y `carrierId` parciales |
| `sensorReadings` | Lecturas de los sensores: fecha, sensor y valor | Serie de tiempo; la API valida cada lectura | `sensorId` + `recordedAt`; `recordedAt` |
| `qrScans` | Escaneos de los códigos QR: fecha, lote, tipo de dispositivo y ubicación opcional, sin datos personales | Serie de tiempo; la API valida cada escaneo | `lotId` + `scannedAt`; `deviceType` + `scannedAt`; `location` 2dsphere |

`sensorReadings` y `qrScans` son colecciones de series de tiempo porque reciben datos con fecha que crecen sin límite. MongoDB no admite `$jsonSchema` ni índices únicos en este tipo de colección, por eso esas reglas se aplican en la API.

```mermaid
erDiagram
    users }o--o| organizations : organizationId
    farms }o--|| users : producerId
    lots }o--|| farms : farmId
    lots }o--|| crops : cropId
    lots }o--o{ certifications : certificationIds
    certifications }o--|| farms : farmId
    certifications }o--|| organizations : certifierId
    orders }o--|| users : buyerId
    orders }o--|{ lots : "items.lotId"
    shipments |o--|| orders : orderId
    shipments }o--|| users : carrierId
    reviews }o--|| orders : orderId
    reviews }o--|| lots : lotId
    reviews }o--|| users : buyerId
    sensors }o--o| farms : farmId
    sensors }o--o| organizations : carrierId
    sensorReadings }o--|| sensors : sensorId
    qrScans }o--|| lots : lotId
```

## Requisitos

- [Node.js](https://nodejs.org/) 22 LTS o superior. El driver de MongoDB exige como mínimo la 20.19, y las pruebas usan patrones de `node --test` que requieren Node 22.
- [MongoDB](https://www.mongodb.com/try/download/community) 7.0 o superior, ejecutándose en `localhost:27017`. Se probó con 8.3.
- Un servidor estático para el frontend, como la extensión Live Server de Visual Studio Code.
- Conexión a internet para los recursos que se cargan desde CDN (Bootstrap, Chart.js y qrcode-generator).
- Opcional: [Postman](https://www.postman.com/) para explorar la API.

## Instalación

```bash
git clone https://github.com/yazrogo1/bd_noSQL_AgroTraceCR.git
cd bd_noSQL_AgroTraceCR/backend
npm install
cp .env.example .env    # En Windows: copy .env.example .env
```

## Configuración

La API lee estas variables de `backend/.env`:

| Variable | Valor de ejemplo | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto de la API |
| `MONGODB_URI` | `mongodb://localhost:27017` | Cadena de conexión a MongoDB |
| `DB_NAME` | `AgroTraceCR` | Nombre de la base de datos |

El frontend llama a la API en `http://localhost:3000/api`. Si se cambia el puerto, hay que actualizar `API_URL` en `frontend/js/api.js`.

## Ejecución

1. Iniciar MongoDB, por ejemplo con `sudo systemctl start mongod` en Linux (en algunas distribuciones el servicio se llama `mongodb`) o con el servicio *MongoDB Server* en Windows.
2. Cargar los datos de prueba (opcional, pero recomendado):

   ```bash
   npm run seed:monitoreo
   ```

3. Iniciar la API desde `backend/`:

   ```bash
   npm start          # o npm run dev para reiniciar al guardar cambios (nodemon)
   ```

   La API responde en <http://localhost:3000/api/health>.

4. Abrir `frontend/index.html` con Live Server. Las pantallas usan módulos de JavaScript, así que deben servirse por HTTP: abrir el archivo directamente en el navegador no funciona. Cualquier servidor estático sirve, por ejemplo `python -m http.server 5500 -d frontend` desde la raíz del repositorio.

## Datos de prueba

`npm run seed:monitoreo` carga documentos con los mismos `ObjectId` del documento del primer avance, para que todo el equipo trabaje con identificadores iguales:

| Colección | Documentos |
|---|---|
| `users` | Ana Mora (productora), José Chaves (chofer de Frío Seguro) y Laura Vargas (compradora que usan las pantallas de compras) |
| `organizations` | Sabores del Valle (restaurante), CertiAgro (certificadora) y Frío Seguro (transporte refrigerado) |
| `farms`, `crops`, `certifications` | Finca La Esperanza (Dota), Aguacate y la certificación orgánica ORG-2026-0042 |
| `lots` | AT-2026-000123 y AT-2026-000131, aguacate Hass con su código QR |
| `sensors`, `sensorReadings`, `qrScans` | 5 sensores (4 en la finca y 1 en el camión refrigerado), 790 lecturas y 55 escaneos |

Los documentos de otros módulos solo se insertan si no existen, así que no sobrescriben datos creados por el equipo. Los sensores, las lecturas y los escaneos del seed vuelven a su estado inicial en cada ejecución, sin tocar lo que se haya registrado desde la aplicación.

La página pública de un lote se abre con `trace.html?token=q3Zr8KfT0bWm1xYp4LsN7A`.

## API REST

URL base: `http://localhost:3000/api`. Todas las solicitudes y respuestas usan JSON.

| Código | Significado |
|---|---|
| `200` / `201` | Operación correcta / registro creado (la respuesta incluye el `id`) |
| `400` | Datos inválidos; la respuesta explica el motivo en `mensaje` |
| `404` | Registro no encontrado |
| `409` | Conflicto: dato único repetido o una regla de integridad lo impide |
| `500` | Error interno del servidor |

Los errores siempre tienen la forma `{ "mensaje": "..." }`. `GET /api/health` indica si el servidor está activo.

### Administración

| Recurso | Operaciones | Notas |
|---|---|---|
| `/api/users` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | Recibe `password` y guarda solo su hash bcrypt; nunca devuelve `passwordHash`. |
| `/api/organizations` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | No elimina organizaciones con usuarios asociados. |
| `/api/farms` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | `producerId` debe ser un usuario con rol `producer`. |

### Producción agrícola

| Recurso | Operaciones | Notas |
|---|---|---|
| `/api/crops` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | Cada cultivo define los atributos que deben registrar sus lotes. |
| `/api/lots` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | Genera el `qrToken` al crear y valida finca, cultivo, atributos y certificaciones. |
| `/api/certifications` | `GET` · `GET /:id` · `POST` · `PUT /:id` · `DELETE /:id` | La certificadora y la finca deben existir. |

### Compras y distribución

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/orders` | Lista los pedidos |
| `GET` | `/api/orders/buyer/:buyerId` | Historial de compras de un comprador |
| `GET` | `/api/orders/:id` | Detalle de un pedido |
| `POST` | `/api/orders` | Crea un pedido y descuenta el inventario de los lotes |
| `PATCH` | `/api/orders/:id/status` | Cambia el estado (`pending` → `confirmed`) |
| `PATCH` | `/api/orders/:id/cancel` | Cancela el pedido y devuelve el inventario |
| `GET` | `/api/shipments` | Lista los envíos (filtros `status`, `carrierId`) |
| `GET` | `/api/shipments/order/:orderId` | Envío de un pedido |
| `GET` | `/api/shipments/tracking/:trackingNumber` | Seguimiento por número de guía |
| `GET` | `/api/shipments/:id` | Detalle de un envío |
| `POST` | `/api/shipments` | Registra el envío de un pedido confirmado; el transportista es un usuario con rol `carrier` |
| `PATCH` | `/api/shipments/:id/status` | Avanza el estado del envío y su historial |
| `GET` | `/api/reviews` | Lista reseñas (filtros `buyerId`, `orderId`, `lotId`, `rating`) |
| `GET` | `/api/reviews/lot/:lotId/stats` | Promedio y total de reseñas de un lote |
| `GET` | `/api/reviews/:id` | Detalle de una reseña |
| `POST` | `/api/reviews` | Califica un lote de un pedido entregado (1 a 5) |
| `PATCH` | `/api/reviews/:id` | Edita la reseña del comprador |
| `DELETE` | `/api/reviews/:id` | Elimina la reseña del comprador |

### Monitoreo y trazabilidad

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/sensors` | Lista sensores con su ubicación y última lectura (filtros `farmId`, `carrierId`, `kind`) |
| `GET` | `/api/sensors/:id` | Detalle de un sensor |
| `POST` | `/api/sensors` | Registra un sensor en una finca (`farmId`) o en un vehículo (`carrierId`) |
| `PUT` | `/api/sensors/:id` | Actualiza un sensor; no permite cambiar magnitud ni unidad si ya tiene lecturas |
| `DELETE` | `/api/sensors/:id` | Elimina un sensor sin lecturas |
| `GET` | `/api/sensorReadings` | Lecturas de la más reciente a la más antigua (filtros `sensorId`, `from`, `to`, `limit`) |
| `GET` | `/api/sensorReadings/stats` | Total, mínimo, máximo, promedio y último valor por sensor |
| `GET` | `/api/sensorReadings/series` | Promedio, mínimo y máximo por hora o día (`sensorId`, `interval=hour\|day`, `from`, `to`) |
| `GET` | `/api/sensorReadings/:id` | Detalle de una lectura |
| `POST` | `/api/sensorReadings` | Registra una lectura (objeto) o hasta 500 (arreglo) |
| `PUT` | `/api/sensorReadings/:id` | Corrige una lectura |
| `DELETE` | `/api/sensorReadings/:id` | Elimina una lectura |
| `GET` | `/api/qrScans` | Escaneos recientes (filtros `lotId`, `deviceType`, `from`, `to`, `limit`) |
| `GET` | `/api/qrScans/stats` | Escaneos totales, por dispositivo, por lote y por día |
| `GET` | `/api/qrScans/trace/:qrToken` | Trazabilidad pública del lote: cultivo, finca, certificaciones y sensores |
| `GET` | `/api/qrScans/:id` | Detalle de un escaneo |
| `POST` | `/api/qrScans` | Registra un escaneo por `lotId` o por `qrToken` |
| `PUT` | `/api/qrScans/:id` | Corrige un escaneo (`location: null` elimina la ubicación) |
| `DELETE` | `/api/qrScans/:id` | Elimina un escaneo |

Ejemplo: registrar dos lecturas de un sensor en una sola solicitud.

```bash
curl -X POST http://localhost:3000/api/sensorReadings \
  -H "Content-Type: application/json" \
  -d '[
        { "sensorId": "69b6c970560d3f9414000011", "recordedAt": "2026-12-06T14:00:00Z", "value": 21.4 },
        { "sensorId": "69b6c970560d3f9414000011", "recordedAt": "2026-12-06T15:00:00Z", "value": 22.1 }
      ]'
```

## Pruebas

Desde `backend/`, con MongoDB en ejecución:

| Comando | Qué prueba |
|---|---|
| `npm test` | Todas las pruebas automatizadas (115) |
| `npm run test:sprint1` | Colecciones, validadores, índices y datos de prueba |
| `npm run test:sprint2` | API `/api/sensors` |
| `npm run test:sprint3` | API `/api/sensorReadings` |
| `npm run test:sprint4` | API `/api/qrScans` |
| `npm run test:postman` | Colección de Postman con newman; requiere la API encendida y los datos de prueba |

Las pruebas automatizadas levantan la API en un puerto libre y usan bases de datos propias (`AgroTraceCR_test_*`) que eliminan al terminar, así que no modifican la base de trabajo. La colección `backend/postman/monitoreo.postman_collection.json` se puede importar en Postman; usa la variable `baseUrl` y elimina los registros que crea.

## Flujo de trabajo con Git

- Cada integrante desarrolló su módulo en su propia rama: `Yazmin`, `Sol`, `Sebastian` y `Daniel`.
- Los módulos se integran en `main` mediante *pull requests*.
- Los mensajes de commit describen el cambio en español; por ejemplo, `Integrante 4 - Sprint 2: API /api/sensors`.
- El archivo `.env` y `node_modules/` no se versionan.

## Equipo

| Integrante | Responsabilidad | Rama | Colecciones |
|---|---|---|---|
| 1 · Yazmin ([@yazrogo1](https://github.com/yazrogo1)) | Repositorio, estructura inicial, servidor y conexión a MongoDB; administración | `Yazmin` | `users`, `organizations`, `farms` |
| 2 · Sol ([@solcuadra](https://github.com/solcuadra)) | Diseño visual compartido; producción agrícola y catálogo | `Sol` | `crops`, `lots`, `certifications` |
| 3 · Sebastian ([@SGarciaV3105](https://github.com/SGarciaV3105)) | Compras y distribución | `Sebastian` | `orders`, `shipments`, `reviews` |
| 4 · Daniel ([@danisotosol](https://github.com/danisotosol)) | Monitoreo y trazabilidad | `Daniel` | `sensors`, `sensorReadings`, `qrScans` |

## Limitaciones conocidas

- La aplicación no tiene inicio de sesión. Las pantallas de compras usan una compradora fija (`BUYER_ID` en `frontend/js/main.js`, `orders.js`, `order-history.js` y `reviews.js`), que crea `npm run seed:monitoreo`.
- Los envíos se registran por la API (`POST /api/shipments`); no hay una pantalla para crearlos. El seed incluye un transportista, el chofer José Chaves, con el `ObjectId` `69b16750560d3f941400000a`.
- El código QR apunta a la dirección desde la que se sirve el frontend. Para escanearlo con un celular, el frontend y la API deben estar disponibles en una dirección de la red local, no en `localhost`.

## Licencia

Proyecto académico del curso de Bases de Datos de la Universidad Fidélitas. El repositorio no incluye una licencia de software.
