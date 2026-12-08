# ti3062-15 · Sistema de gestión del proyecto integrador

Sistema web de gestión, planificación y generación del documento técnico del **Proyecto Integrador de Seguridad en Infraestructura Cloud y Redes** (TI3062 · Gestión de seguridad de la información, INACAP La Serena). Reemplaza al informe tradicional: el PDF se genera desde los datos registrados.

## Autores

- Nicolás Renato Sena Cavieres
- Roberto Fajardo Marin

Identificador de lista (NN): **15**. Docente: Rodrigo Alejandro Ledezma.

## URL publicada

- Sistema (Cloudflare Pages): https://ti3062-15.pages.dev
- Repositorio: https://github.com/Sherydans12/ti3062-15

## Contenido del repositorio

| Ruta | Descripción |
|---|---|
| `index.html` | Aplicación (HTML + CSS + JavaScript puro, sin compilación) |
| `js/`, `css/` | Código de la aplicación |
| `vendor/` | jsPDF y jsPDF-AutoTable (copia local, licencia MIT) |
| `app-caso/` | Aplicación del caso (PHP + PostgreSQL) que se despliega en AWS (web-15 y bd-15), con SQL y scripts de despliegue; ver `app-caso/README.md` |
| `guia-aws-linux/` | Guía paso a paso de la red en AWS, el endurecimiento de Linux, LUKS, respaldos, snapshots y las pruebas P1 a P8, con los scripts probados; ver `guia-aws-linux/README.md` |
| `fuentes/` | Estimaciones exportadas de las calculadoras oficiales de AWS (CSV) y Azure (Excel) |
| `data/proyecto-15.json` | Datos completos del proyecto; se cargan automáticamente en el primer uso |

## Instrucciones de uso

1. Abre la URL publicada. En el primer uso el sistema carga `data/proyecto-15.json`; después trabaja con los datos guardados en tu navegador (IndexedDB).
2. Edita cada módulo desde el menú lateral: panel de resumen, gestión y planificación, problemática y requerimientos, análisis cloud, controles NIST, implementación, bitácora, evidencias, validación y evaluación final.
3. En **Evidencias** adjunta capturas (se pueden pegar con `Ctrl+V`). No subas llaves privadas, secretos MFA, códigos QR ni códigos de emergencia.
4. En **Documento y datos**:
   - **Generar y descargar PDF**: construye el documento técnico desde los datos registrados.
   - **Exportar proyecto-15.json**: descarga el proyecto completo. Guárdalo como `data/proyecto-15.json` y haz commit.
   - **Importar JSON** / **Restaurar desde data/proyecto-15.json**: restauran el proyecto completo.

## Ejecución local

El sistema necesita un servidor estático para poder leer `data/proyecto-15.json`:

```powershell
python -m http.server 8080
```

y abrir <http://localhost:8080>. Si se abre `index.html` directamente (`file://`), usa **Importar JSON**.

## Publicación en Cloudflare Pages

Proyecto sin compilación: framework preset **None**, comando de build vacío y directorio de salida `/` (raíz del repositorio). Nombre del proyecto: `ti3062-15`.

## Notas

- Los datos se almacenan solo en el navegador; el respaldo y la sincronización entre integrantes se hacen exportando e importando el JSON versionado en este repositorio.
- Los códigos NIST SP 800-53 Rev. 5 se usan para trazar controles técnicos; no implican certificación ni cumplimiento legal integral.
