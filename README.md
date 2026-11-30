# Equipo03_MEDINEX_Practica3

Prototipo funcional de frontend para el sistema de gestión de citas médicas (Caso Maestro: MEDINEX).

## Integrantes del equipo
* Romero Rendon Ana Joselyn
* Ruiz Merino Gilberto
* Bravo Mendoza Baruch Octavio


## Descripción del prototipo
Este proyecto es una aplicación web frontend (HTML, CSS y JavaScript vanilla) que simula la gestión de citas para una red de clínicas. Implementa 5 pantallas con navegación real, datos simulados (sin información clínica real) y validaciones de reglas de negocio como el traslape de horarios y la ventana de reprogramación.

## Tecnología utilizada
* HTML5
* CSS3
* JavaScript (Vanilla)

## Instrucciones de ejecución local
1. Clona este repositorio o descarga los archivos.
2. Abre el archivo `index.html` en cualquier navegador web moderno (Chrome, Firefox, Edge).
3. No se requiere servidor backend ni instalación de dependencias.

## Uso de Inteligencia Artificial
La estructura visual (HTML y CSS) y la lógica base de JavaScript fueron generadas con el apoyo de asistentes de IA (Claude/ChatGPT/Figma Make). El equipo revisó, corrigió y adaptó manualmente la lógica de negocio en el archivo `store.js` para asegurar el cumplimiento de las reglas del SRS (RN-05, RN-06, RN-07, RN-11).

## Práctica 4: Sprint ágil (incremento)
Sprint de mejora sobre este mismo prototipo (Scrum + XP + Kanban + Lean). Historias implementadas:

| HU | Mejora | Reglas |
|----|--------|--------|
| HU-01 | Resolver bloqueos con citas afectadas (cancelar y aplicar, o rechazar) | RF-05, RN-06 |
| HU-02 | Reprogramar ya no permite traslape del paciente | RF-06, E4 |
| HU-03 | Pantalla Bitácora de solo lectura | RF-11, RN-02 |
| HU-10 | Cancelar y reprogramar con motivo obligatorio, registrado en bitácora | RF-07 |
| HU-11 | Filtros y búsqueda en Citas (estado, profesional, fecha, texto) | RF-19 |
| HU-05 | Reportes: demanda, ausentismo y utilización | RF-14 |

### Pruebas automatizadas
Requiere Node.js 18 o superior. Desde la carpeta del proyecto:

```
npm test
```

Las pruebas (`tests/store.test.js`) cubren la lógica de `store.js` (CP-01 a CP-04 y CP-06 a CP-08).

### Estructura
`index.html`, `main.css`, `datos.js`, `ui.js`, `store.js` (reglas de negocio), `app.js` (pantallas), `tests/` y `package.json`.

El backend (MySQL y PHP) del INC-2 no forma parte de este repositorio.
