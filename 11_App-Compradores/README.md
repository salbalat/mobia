# Busco casa: app móvil para compradores (iOS y Android)

App en React Native + Expo (SDK 58) para la gente que busca vivienda. Hace lo mismo que la web
`https://valora.tailf13d1b.ts.net/comprar`, contra la misma puerta pública (`08_App-Acceso/api/_compradores.js`):

- Crear cuenta o entrar (mismo consentimiento de privacidad que la web).
- «Lo que buscas»: comprar/alquilar, tipo, zonas libres (ciudad, barrio, pueblo o comarca, p. ej. Xàbia o Marina Alta), precio, m², habitaciones, notas y si quiere avisos.
- «Pisos para ti»: las viviendas de la cartera que encajan, con «Me interesa» (crea un contacto en la app
  de la agencia; no avisa a nadie).
- Salir y borrar la cuenta.

La sesión es el mismo pase de 30 días que la web, enviado como `Authorization: Bearer` y guardado en el
llavero del móvil (`expo-secure-store`). La app no lleva claves: solo la dirección pública (`src/config.js`).

## Probarla en un móvil

    npm install
    npx expo start        # y abrir el código QR con la app Expo Go

Contra un servidor local: `EXPO_PUBLIC_PORTAL=http://IP-del-ordenador:PUERTO npx expo start`.

## Publicar en las tiendas

No está hecho ni se hace sin el sí de Salvador: hace falta cuenta de Apple Developer y de Google Play,
icono y capturas definitivos, y la ficha de privacidad de cada tienda.
