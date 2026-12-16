# Lambda transacciones (Poseidon)

API HTTP **de solo lectura y solo para administradores**: consulta la **bitácora de todas las llamadas al RNDC** que hace
el worker en nombre de la empresa. Sirve para auditar y diagnosticar por qué un envío fue aceptado o rechazado.
Función `poseidon-transacciones-prod`, handler `index.handler`, detrás de la API existente `poseidon-api-prod` con el
autorizador JWT de Cognito. **Autocontenida**. No publica en SQS.

## Endpoint
| Método y ruta | Rol | Notas |
|---|---|---|
| `GET /v1/rndc/transacciones` | **admin** | `pageSize` y `pageNumber` obligatorios; filtros `jobId`, `proceso`, `desde`, `hasta`, `conError`, `radicado` |

Un usuario con rol `consulta` o `despachador` recibe **403**. No hay detalle por id ni escritura. Contrato completo en
`swagger.yaml` (OpenAPI 3.0.3).

## Información sensible
Cada fila devuelve el **XML completo** de la solicitud y de la respuesta del RNDC (`requestXml` y `responseXml`): datos
de remesas, manifiestos, vehículos, conductores y terceros. La solicitud se guarda **sin la clave** del RNDC, pero aun así
**no debe registrarse en logs, tickets ni mensajes**. Conviene pedir páginas pequeñas (`pageSize` bajo). La bitácora es de
**solo anexar**: la aplicación no puede editar ni borrar sus filas. No se exponen el host del RNDC ni la clave del documento.

## Qué muestra cada fila
`proceso` (3 remesa, 4 manifiesto, 5 cumplido de remesa, 6 cumplido de manifiesto, 11 tercero, 12 vehículo),
`tipoSolicitud` (1 registro, 3 consulta), `ambiente`, `radicado` (en pruebas siempre mayor a 900.000.000),
`duracionMs`, `jobId` y `error` (`{codigo, mensaje}` o `null`). Para el estado del trabajo en sí, usar `GET /v1/jobs/{id}`.

## Estructura
```
transacciones/
├── template.yaml        SAM: función, rol, logs, integración y 1 ruta en la API EXISTENTE
├── samconfig.toml       parámetros de despliegue
├── swagger.yaml         CONTRATO OpenAPI (mantener al día)
├── package.json  tsconfig.json
├── postman/             colección y environment de pruebas
└── src/
    ├── handler/         index.ts (entrada) y controller.ts (RUTAS: aquí se agregan endpoints)
    ├── core/            consultas/service.ts (ConsultaService.transacciones), shared/
    ├── db/  aws/  api/shared/
```

## Despliegue
Requisitos: Node >= 20, **SAM CLI >= 1.175** (`nodejs22.x`), permisos de CloudFormation, Lambda, IAM, API Gateway,
Logs y S3. No necesita cola SQS.
```bash
cd lambdas-fuentes/transacciones
npm install
sam validate --lint
sam build          # compila src/ con esbuild en cada despliegue
sam deploy         # muestra el changeset y pide confirmación
```

## Agregar un endpoint
1. Lógica en `src/core/consultas/service.ts`.
2. Ruta en `routes` de `src/handler/controller.ts` (`{ method, path, rol, handle }`).
3. **Agregar la ruta en `template.yaml`** (recurso `AWS::ApiGatewayV2::Route`, explícita por método; no usar `ANY`:
   una ruta `ANY` con JWT atrapa el `OPTIONS` del preflight CORS y responde 401) y revisar el `SourceArn` del permiso.
4. **Actualizar `swagger.yaml`** y comprobarlo con `ruby herramientas/validar-swagger.rb` (desde `lambdas-fuentes/`).
5. `npm run build`, luego `sam build && sam deploy`.

## Probar con Postman
Importar `postman/poseidon-transacciones.postman_collection.json` y `postman/poseidon.postman_environment.json`. El token
(ID token de Cognito) se obtiene con <https://github.com/fernandoaguilar852/toool-token-poseidon>
(`node token.mjs <email> --refresh`); pegar el *refresh token* en `refreshToken`. **Hay que usar un usuario con rol
`admin`.** **Los tokens son credenciales: no compartirlos ni subirlos al repositorio.**

## Notas
- **Código recuperado** del source map del bundle entregado. El bundle compilado desde `src/` responde igual que el
  original (18 casos contra la BD real, sin escrituras). Ya desplegada, el caso "hay transacciones" se probó con dos
  filas de prueba insertadas a mano (una sin error y otra con error): lista, detalle de campos, que no se exponen el host ni la clave interna,
  y los filtros `conError`, `proceso`, `radicado`, fechas, `jobId` y paginación. No venían los archivos de **tipos**
  (`model.ts`, `schema.ts`): `src/db/schema.ts` es un reemplazo mínimo y no hay chequeo con `tsc`.
- Cada lambda lleva su copia de `api/ core/ db/ aws/`; considerar un paquete compartido más adelante.
