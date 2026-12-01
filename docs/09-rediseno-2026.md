# Rediseño de marca 2026

## Dirección visual

- **Paleta:** crema `#FFF8F1`, durazno `#F4DCC9`, naranja `#F47B20`, chocolate `#663D26` y blanco. Se aplican desde Identidad visual en el CRM.
- **Tipografía:** Playfair Display para títulos y Manrope para textos y controles. La pareja anterior sigue disponible como «Clásica».
- **Estilo:** fondos claros, tarjetas redondeadas, botones en píldora naranja, separador con corazón y animaciones mínimas.

## Estructura pública

| Página | Contenido |
|---|---|
| Inicio | Portada con texto e imagen, franja de categorías, productos, banda «Arma tu pedido personalizado», ocasiones y cuatro pasos para pedir. |
| Productos | Categorías como botones, buscador, orden y tarjetas con «Agregar al carrito» o «Elegir opciones». |
| Ocasiones | Tarjetas de ocasiones editables desde el CRM y banda de cotización. |
| Contacto | Formulario, WhatsApp, Instagram, horarios y ubicación. |

La navegación tiene cuatro enlaces: Inicio, Productos, Ocasiones y Contacto. El carrito está siempre visible. El acceso administrativo está discreto en el pie de página.

## Pie de página

Logo, enlaces, datos de contacto, mapa de Colombia con la marca en Cali (Valle del Cauca), políticas, el crédito «Desarrollado por technoultra.com» (enlace a https://technoultra.com/) y el acceso administrativo.

## Flujo de pedido

1. El cliente agrega productos al carrito. Los productos sencillos se agregan desde la tarjeta; los que piden opciones o personalización llevan a su ficha.
2. En «Hacer mi pedido» llena cuatro bloques: quién envía, para quién va el detalle (nombre, teléfono, relación, ocasión y mensaje de tarjeta), entrega (dirección, fecha y jornada) y pago.
3. Debe aceptar las políticas del servicio y el tratamiento de datos, con enlaces visibles, antes de enviar.
4. Con «Pedido por WhatsApp» se guarda el pedido y se abre WhatsApp con el resumen listo. También se puede elegir transferencia o PSE si está configurado.

Los datos del destinatario se guardan en el pedido (migración `20261122120000_order_gift_fields.sql`) y se ven en el detalle del pedido en el CRM.

## Políticas

Las páginas `/legal/politicas`, `/legal/envios`, `/legal/cambios` y `/legal/privacidad` tienen un texto base que la administradora puede reemplazar desde Configuración, pestaña Legal. Los textos base son un borrador: conviene que los revise un abogado.

## CRM

Menú sencillo: Inicio, Productos, Categorías, Pedidos, Imágenes y medios, Contenido de la página, Logo y colores, Configuración y Vista previa. Lo avanzado (mensajes, clientes, cupones, entregas, Mercado Pago, usuarios y actividad) queda en «Más opciones».
