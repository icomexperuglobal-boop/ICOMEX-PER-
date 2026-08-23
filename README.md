# Sistema RSL — Revisión Sistemática de Literatura (PRISMA 2020)

Herramienta web para conducir revisiones sistemáticas de literatura siguiendo la
metodología PRISMA 2020, de punta a punta: protocolo → identificación →
deduplicación → pre-cribado → cribado en dos fases (con evaluación de calidad) →
extracción de datos → síntesis y bibliometría → diagrama PRISMA → informe final.

Cada decisión (por qué se excluyó un artículo, en qué fase, con qué criterio)
queda registrada a nivel de cada registro bibliográfico, de modo que el diagrama
PRISMA se **calcula en vivo** a partir de esos datos — nunca se escribe a mano,
así que la aritmética siempre cuadra.

## Stack técnico

- **Next.js 14** (App Router) + TypeScript + React Server Components y Server Actions
- **Tailwind CSS** para la interfaz
- **SQLite local** como base de datos, vía **better-sqlite3** + **Drizzle ORM**
  (no necesitas crear una base de datos externa para ejecutarlo)
- **Recharts** para los gráficos bibliométricos
- **docx** para exportar el informe final a Word

Es una aplicación con backend y base de datos real, ejecutable en cualquier
máquina con Node.js. Los datos se guardan en `data/rsl.db` por defecto.

## Puesta en marcha

Requiere Node.js 18 o superior.

### En Windows, modo facil

Despues de clonar o descargar el ZIP, abre `INICIAR-ICOMEX.bat` con doble clic.
Ese archivo instala dependencias, crea la base de datos local, carga el proyecto
demo si todavia no existe y abre `http://localhost:3000`.

### Por terminal

```bash
git clone https://github.com/icomexperuglobal-boop/ICOMEX-PER-.git
cd ICOMEX-PER-
npm install
npm run setup        # crea las tablas y carga el proyecto de ejemplo
npm run dev          # arranca la app en http://localhost:3000
```

Abre `http://localhost:3000` en el navegador.

Si quieres iniciar sin datos de ejemplo, usa `npm run db:push` en lugar de
`npm run setup` y luego crea tu propio proyecto desde la interfaz.

> **¿Ya tenías el proyecto instalado y acabas de actualizarlo?** Vuelve a
> correr `npm run db:push` (agrega tablas nuevas sin borrar tus datos) y
> reinicia `npm run dev`.

## Asistencia de IA (opcional)

El sistema puede usar un modelo de IA (por defecto, la API de
[DeepSeek](https://platform.deepseek.com)) para **sugerir** decisiones en
varias etapas — nunca para tomarlas por ti:

- **Cribado 1**: sugiere incluir/excluir cada registro según tus criterios del
  protocolo, con el motivo. Hay un botón por registro y un botón por lote
  (hasta 20 pendientes a la vez).
- **Cribado 2**: sugiere si se cumple cada criterio de elegibilidad y una
  respuesta inicial para cada pregunta de la rúbrica de calidad.
- **Extracción de datos**: propone valores para tus campos personalizados
  leyendo el resumen (o el texto completo, si lo pegaste en la etapa de
  recuperación de texto completo).
- **Síntesis**: sugiere a qué categorías temáticas pertenece cada estudio.
- **Informe final**: redacta un borrador de cualquiera de las 6 secciones a
  partir de los datos reales del proyecto (protocolo, criterios, cifras del
  diagrama PRISMA, estudios incluidos, categorías temáticas).

**Ninguna sugerencia se guarda sola.** Siempre aparece en pantalla para que la
revises, y solo se convierte en un dato real del proyecto cuando tú haces clic
en "Usar sugerencia" / "Usar todas las sugerencias" (o corriges y guardas tú
mismo). Cada sugerencia generada también queda registrada en la base de datos
(tabla `ai_suggestions`) con el modelo y el motivo que dio la IA, así que
sigue siendo trazable qué fue propuesto por IA y qué decidiste tú.

### Activarla

1. Crea una cuenta en [platform.deepseek.com](https://platform.deepseek.com)
   y genera una clave en **API Keys** (tiene un costo por uso, muy bajo para
   este tipo de tareas — revisa su tabla de precios).
2. Copia esa clave en el archivo `.env` de la raíz del proyecto:
   ```
   DEEPSEEK_API_KEY=sk-tu-clave-aquí
   ```
3. Reinicia `npm run dev`. Verás los botones "✨ Sugerir con IA" activos en
   cada etapa.

Si no configuras esto, el sistema funciona exactamente igual — los botones de
IA simplemente muestran un mensaje pidiendo la clave, y el resto del flujo
(incluida la generación de borradores de Metodología y Resultados a partir de
las cifras del proyecto, sin IA) no se ve afectado.

**Nota de privacidad:** al usar estas funciones, el título/resumen (y el texto
completo si lo pegaste) del estudio, junto con tu protocolo y criterios, se
envían a la API externa de DeepSeek para generar la sugerencia. Si tu revisión
trata temas confidenciales o aún no publicados, ten esto en cuenta antes de
activar la función.

### Proyecto de ejemplo (seed)

`npm run seed` carga un proyecto de demostración ("Inteligencia de mercado y
exportación (demo)") a partir de un caso real de revisión sistemática incluido
en `seed-data/RSL_3.xlsx`. Reconstruye las 11 etapas ya pobladas: protocolo,
393 registros cribados, 112 candidatos a texto completo, 83 estudios incluidos
finalmente con su rúbrica de calidad respondida, temas de síntesis y un
borrador de informe. Es la forma más rápida de ver el sistema funcionando y de
entender qué se espera en cada pantalla antes de crear tu propio proyecto.

Puedes volver a ejecutar `npm run seed` cuantas veces quieras: primero borra
cualquier proyecto de demostración anterior y lo vuelve a crear desde cero.
No afecta a otros proyectos que hayas creado tú.

### Otros comandos

```bash
npm run build         # build de producción
npm run start          # sirve el build de producción
npm run setup          # crea tablas y carga el proyecto demo
npm run seed           # recarga solo el proyecto demo
npm run db:studio      # explorador visual de la base de datos (Drizzle Studio)
npm run db:reset        # borra la base de datos y vuelve a crear las tablas vacías
```

### Desplegar en un servidor propio

Al ser una app Next.js con SQLite embebido, el despliegue más simple es un
servidor propio (VPS, contenedor Docker, etc.) corriendo `npm run build && npm
run start` y persistiendo la carpeta `data/`. No es apto para plataformas
serverless "sin estado" (como Vercel en su plan gratuito) porque SQLite
necesita un disco persistente entre peticiones.

## Cómo está organizado el código

```
src/
  db/
    schema.ts        Esquema completo de la base de datos (21 tablas)
    client.ts         Conexión a SQLite
    seed.ts            Script de carga del proyecto de ejemplo
  lib/
    status.ts          Recalcula la etapa (status) de cada registro a partir
                        de sus decisiones — única fuente de verdad del pipeline
    prisma-counts.ts    Agrega los conteos del diagrama PRISMA en vivo
    prisma-diagram.ts   Calcula el layout del diagrama (cajas, flechas, texto)
    dedup.ts            Normalización de DOI/título y similitud para duplicados
    quality.ts          Cálculo del puntaje ponderado de calidad metodológica
    import.ts            Parseo de CSV/XLSX y mapeo de columnas a campos canónicos
    bibliometrics.ts     Agregaciones para los gráficos
  app/
    actions/            Server Actions (toda la lógica de escritura)
    api/.../report/export/route.ts   Exportación del informe a .docx
    project/[projectId]/<etapa>/    Una carpeta por cada una de las 11 etapas
  components/           Componentes de interfaz reutilizables
  types/domain.ts        Todos los valores "enum" usados en el esquema
```

### El campo `status` de cada registro

Cada registro bibliográfico tiene un campo `status` que resume en qué punto
del pipeline se encuentra (`SCREENING1_PENDING`, `FULLTEXT_RETRIEVED`,
`INCLUDED_FINAL`, etc.). Este campo **nunca se edita a mano**: siempre se
recalcula con `recomputeRecordStatus()` a partir de las decisiones reales
guardadas (deduplicación, pre-cribado, cribado 1, recuperación de texto
completo, cribado 2). Si alguna vez el diagrama PRISMA no cuadra con lo que
esperas, revisa esa función — es la única fuente de verdad.

## Limitaciones conocidas / próximos pasos sugeridos

- **Un solo revisor por decisión.** El esquema ya guarda un campo `reviewer`
  en las decisiones de cribado, pero la interfaz no implementa todavía el
  cribado doble-ciego con resolución de conflictos entre dos revisores
  independientes. Es la extensión más natural para una siguiente etapa:
  duplicar `Screening1Decision`/`Screening2Decision` por revisor y añadir una
  vista de comparación + resolución de desacuerdos.
- **Sin autenticación.** Pensada para uso individual o de un equipo pequeño en
  un entorno de confianza (tu propia máquina o servidor). Si se va a compartir
  entre varias personas por internet, se recomienda añadir autenticación antes
  de exponerla públicamente.
- **Meta-análisis cuantitativo.** El módulo de síntesis cuantitativa es un
  espacio de notas libres, no un motor estadístico de meta-análisis (forest
  plots, heterogeneidad, etc.). Para eso se recomienda complementar con
  software especializado (p. ej. R con `metafor`) usando los datos exportados
  desde la etapa de extracción.
- **El diagrama PRISMA no se incrusta automáticamente en el .docx.** Se
  descarga como PNG/SVG desde la etapa del diagrama y se inserta manualmente
  donde corresponda en el informe.
- **La librería `xlsx` (SheetJS)** usada para importar CSV/XLSX tiene
  vulnerabilidades conocidas de denegación de servicio / prototype pollution
  frente a archivos maliciosamente construidos. Para uso personal, importando
  tus propios archivos exportados de Scopus/WoS/Dimensions, el riesgo es bajo;
  evita importar archivos de origen no confiable.
- **Detección de duplicados** combina coincidencia exacta de DOI y similitud
  de título (Jaccard + Levenshtein) con un umbral fijo. Siempre requiere
  confirmación manual antes de eliminar un registro — nunca deduplica
  automáticamente sin revisión.

## Metodología PRISMA 2020

Este sistema sigue la estructura de reporte PRISMA 2020 (Page MJ, et al. BMJ
2021;372:n71). El diagrama de flujo generado reproduce las cinco cajas
estándar (identificación, registros eliminados antes del cribado, cribado,
recuperación de texto completo, elegibilidad e inclusión) con los motivos de
exclusión desglosados, tal como lo exigen la mayoría de revistas científicas
al publicar una revisión sistemática.
