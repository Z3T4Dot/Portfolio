# ADRs del portafolio

Desde F8 (2026-10-20), los ADRs de este sitio viven en
[`Frontend/src/content/adrs/`](../../Frontend/src/content/adrs/) y esa es la **única fuente**: una
carpeta por ADR (`<número>/meta.ts`, `es.ts`, `en.ts`), en español y en inglés, con el formato de
[`docs/blueprint/10-adrs.md`](../blueprint/10-adrs.md). Se publican en
`/:lang/architecture/decisions/<número>/` cuando pasan de `draft` a `published`. Desde el
2026-10-21, los trece (0001 a 0013) están publicados.

El criterio para escribir un ADR, el formato y la lista de ADRs de la V1 siguen en
[`10-adrs.md`](../blueprint/10-adrs.md).

## Borradores anteriores

Estos archivos son los borradores en español que existían antes de F8. Se conservan como
historia y **ya no se editan**: cualquier cambio va en `Frontend/src/content/adrs/`.

| ADR | Borrador | Fuente actual |
|---|---|---|
| 0001 | [0001-prerender-con-react-router.md](0001-prerender-con-react-router.md) | [`content/adrs/0001/`](../../Frontend/src/content/adrs/0001/) |
| 0013 | [0013-presupuesto-de-javascript.md](0013-presupuesto-de-javascript.md) | [`content/adrs/0013/`](../../Frontend/src/content/adrs/0013/) |

El borrador de 0013 todavía tiene la nota sobre cifras sin confirmar; las cifras se confirmaron el
2026-10-06 y la versión de `content/adrs/0013/` ya las usa.
