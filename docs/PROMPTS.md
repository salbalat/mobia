# Prompts guardados — Mediterra IA

Prompts que ya se han ejecutado sobre este proyecto y que se pueden volver a lanzar tal cual.
Cada uno dice qué toca y con qué reglas. Si un prompt se repite, se actualiza aquí en vez de
duplicarlo.

---

## Radar de oportunidades — mostrar todos los pisos
*Pedido por Salvador el 24-sep-2026. Ejecutado y desplegado ese mismo día.*

> Actualiza el radar de scouting de Mediterra (la página de scouting del MVP y su API) para que
> enseñe **todos** los anuncios del último barrido, no solo los que pasan el umbral.
>
> Reglas duras:
> 1. **No inventar nada.** Cada fila sale del barrido real, con su portal de origen y su enlace al
>    anuncio. Si un dato no se pudo medir (por ejemplo, precio de mercado sin comparables del
>    barrio), se marca «sin referencia»; nunca se rellena con una estimación.
> 2. **Aditivo.** No quitar ni renombrar nada que ya funcione: los chips Particulares / Agencias /
>    Todos, los indicadores de cabecera, las clases revisar ya / oportunidad / a vigilar / captable,
>    y la etiqueta de procedencia de cada anuncio.
> 3. Cada anuncio muestra diferencia sobre el precio de mercado de su barrio, precio pedido, precio
>    de mercado, euros por metro, metros, habitaciones, barrio, portal, estado y enlace al original.
> 4. Por defecto se ven los particulares. Agencias y todos siguen a un clic.
> 5. Los datos son los del barrido del día, con la fecha y el total de anuncios revisados a la vista
>    en la página.
> 6. Al acabar: comprobarlo en el navegador de verdad, desplegar a producción, guardar este prompt
>    en el repositorio y hacer commit.

### Cómo se ejecuta

```bash
# En el servidor (MEISSON), NUNCA en el Mac:
cd ~/Proyectos/CasasDelMediterraneo/10_SuperAgente-Scouting
export PATH=$HOME/.local/bin:$PATH
SCOUT_PAGINAS=10 SCOUT_TODOS=1 node cli.js exportar /tmp/radar-completo.json 7
cp /tmp/radar-completo.json ../08_App-Acceso/data/oportunidades.json
```

Luego el despliegue de siempre (ver `ESTADO.md`): copia sin `.git` y `npx vercel --prod --yes --archive=tgz`.

### Qué cambió en el código

- `10_SuperAgente-Scouting/cli.js`: `SCOUT_TODOS=1` añade al export **todos** los anuncios del
  barrido. Los de barrios sin comparables suficientes entran con `precio_mercado: null`, clase
  `sin_referencia` y el motivo en `nota_referencia`. Sin la variable el export se comporta igual
  que antes.
- `08_App-Acceso/src/scouting.js`: ordena dejando al final los de diferencia desconocida (antes
  `null` rompía el orden) y publica el campo `modo`.
- `08_App-Acceso/public/scouting.html`: chips nuevos «En mercado», «Por encima» y «Sin comparables»,
  sus etiquetas, y una nota que explica qué se está viendo cuando el radar va en modo completo.
  Dos arreglos de honestidad que salieron al probarlo en pantalla:
  los indicadores de cabecera decían seguir al filtro de anunciante pero el clic solo repintaba la
  lista (seguían contando particulares con «Todos» puesto), y el subtítulo nombraba a mano
  «fotocasa, habitaclia y pisos.com» cuando el barrido ya trae cinco portales: ahora sale de los datos.

### Comprobado el 24-sep-2026 en producción

| | |
|---|---|
| Anuncios en el radar | 1.059, todos con enlace al original, sin duplicados |
| De particular | 129 |
| Sin comparables en su barrio | 511, sin precio de mercado y con «—» en la diferencia |
| Portales | fotocasa, globaliza, habitaclia, pisos.com, wallapop |

Se probó en el navegador sobre `https://mediterra-app.vercel.app/scouting.html`: pintan las 1.059
tarjetas, los chips filtran, los indicadores cambian con el filtro y el resto de la app sigue en pie
(`/api/health`, portada, campañas y panel de dirección responden 200).
