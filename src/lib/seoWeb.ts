// Los textos que hoy muestra connexoapp.com, bloque por bloque. Es el punto de partida del «Mapa de la web» del área SEO:
// la migración 0022 siembra estos mismos bloques en la base (si la tabla está vacía) y la demo los usa tal cual.
// Sirve de borrador: cada bloque se edita desde el Hub cuando la web cambie.

import type { SeoCampo, SeoRol, SeoTipoBloque } from '@/types/domain';

/** `[rol, texto actual, grupo]`: el grupo junta los campos de una misma tarjeta. */
export type CampoBase = readonly [SeoRol, string, number?];

export interface BloqueBase {
  pagina: string;
  nombre: string;
  tipo: SeoTipoBloque;
  campos: readonly CampoBase[];
}

const DESCRIPCION_GOOGLE =
  'Connexo es el perfil digital NFC que vende por ti: catálogo, reservas, club de clientes y pedidos rastreables. Nueve plantillas según tu rubro. Hecho en Ecuador.';

/** Tarjetas numeradas: cada una aporta sus campos con el mismo grupo. */
function tarjetas(lista: readonly (readonly (readonly [SeoRol, string])[])[]): CampoBase[] {
  return lista.flatMap((t, i) => t.map(([rol, texto]) => [rol, texto, i + 1] as const));
}

const INICIO: BloqueBase[] = [
  {
    pagina: '/',
    nombre: 'Google (título y descripción)',
    tipo: 'GOOGLE',
    campos: [
      ['META_TITULO', 'Connexo · Tu identidad digital como motor de ventas'],
      ['META_DESCRIPCION', DESCRIPCION_GOOGLE],
    ],
  },
  {
    pagina: '/',
    nombre: 'Menú',
    tipo: 'LISTA',
    campos: ['Ecosistemas', 'Cómo opera', 'Planes', 'Causa', 'RED CONNEXO', 'Trabaja con nosotros'].map(
      (t) => ['ITEM', t] as const,
    ),
  },
  {
    pagina: '/',
    nombre: 'Portada',
    tipo: 'PORTADA',
    campos: [
      ['TITULO', 'Tu Identidad Digital no debería ser un adorno.'],
      ['SUBTITULO', 'Debe ser un Motor de Ventas.'],
      ['PARRAFO', 'Connexo, la forma inteligente de compartir quién eres.'],
      ['ETIQUETA', 'Conecta · Comparte · Crece'],
      ['BOTON', 'DESBLOQUEA TU PERFIL'],
      ['BOTON', 'RED CONNEXO'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Qué pasa al acercar la tarjeta',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Entre que te acercan la tarjeta y te llega la venta, pasan tres cosas.'],
      ...tarjetas([
        [
          ['ETIQUETA', 'El objeto'],
          ['TARJETA_TITULO', 'Acercas. Y ya está.'],
          ['TARJETA_TEXTO', 'Ni apps, ni QR borrosos, ni escaneos que fallan. La tarjeta o el accesorio Connexo abre tu perfil con un solo acercamiento.'],
        ],
        [
          ['ETIQUETA', 'El instante'],
          ['TARJETA_TITULO', 'Tu mundo, montado al vuelo'],
          ['TARJETA_TEXTO', 'Tu URL propia se levanta al momento. Cambias precios, fotos o agenda desde el panel y afuera ya está actualizado.'],
        ],
        [
          ['ETIQUETA', 'La huella'],
          ['TARJETA_TITULO', 'Nadie se va sin dejar rastro'],
          ['TARJETA_TEXTO', 'Cada acercamiento deja un dato: quién tocó, cuándo y qué buscó. Contactos capturados, no perdidos en una servilleta.'],
        ],
      ]),
    ],
  },
  {
    pagina: '/',
    nombre: 'Ecosistemas',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Nueve maneras de ser tú. Ninguna de papel.'],
      ['PARRAFO', 'Tu perfil no se decora: se moldea a lo que haces. Una barbería y un restaurante no ven ni las mismas pantallas ni las mismas herramientas.'],
      ...tarjetas(
        (
          [
            ['Estándar', 'Profesionales, consultores y empresas de servicios.', 'Ordena tus secciones a mano y pon arriba lo que quieres que hagan primero.'],
            ['Barbería', 'Barberías, peluquerías, estética y estudios de tatuaje.', 'Reserva por barbero, con el horario real de cada uno. Y sellos: el sexto corte gratis.'],
            ['Gastronomía', 'Restaurantes, cafeterías, bares y food trucks.', 'Comandas en vivo e inventario con recetas: si falta un ingrediente, el plato se agota solo.'],
            ['E-Commerce', 'Tiendas, distribuidoras y emprendimientos de producto.', 'Carrito con extras, precios por volumen y pedidos que el cliente rastrea con su código.'],
            ['Petcare', 'Veterinarias, pet shops y peluquería canina.', 'Historia médica por mascota. La fecha de próxima vacuna es tu mejor recordatorio de venta.'],
            ['Salud', 'Consultorios, médicos, odontólogos y diagnóstico.', 'Botón de Emergencia 24/7 e historia clínica que el paciente descarga en PDF.'],
            ['Inmobiliaria', 'Agencias, corredores y proyectos de bienes raíces.', 'Una tarjeta NFC por agente. Quien entra por su enlace queda atribuido a él, solo.'],
            ['Artista', 'Músicos, bandas, productores y DJ.', 'Fan Base con campañas: sabes si ese seguidor llegó por el flyer o por la bio de Instagram.'],
            ['Sublimados', 'Bordado, estampado, DTF y uniformes por volumen.', 'Tramos de precio: el mayorista se cotiza solo y llega al pedido ya decidido.'],
          ] as const
        ).map(
          ([nombre, para, ventaja]) =>
            [
              ['TARJETA_TITULO', nombre],
              ['TARJETA_TEXTO', para],
              ['ITEM', ventaja],
            ] as const,
        ),
      ),
    ],
  },
  {
    pagina: '/',
    nombre: 'La app que llevas encima',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'No es un sitio web que revisas. Es la app que llevas encima.'],
      ['PARRAFO', 'Todo lo que pasa en tu negocio te busca a ti, no al revés.'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'Se instala. Sin pasar por ninguna tienda.'],
          ['TARJETA_TEXTO', 'Tu panel queda como un ícono más en la pantalla de inicio, en Android, iPhone y computador. Se abre solo, carga más rápido y se actualiza sin que hagas nada.'],
        ],
        [
          ['TARJETA_TITULO', 'El aviso llega con la app cerrada.'],
          ['TARJETA_TEXTO', 'Pedido nuevo, cita nueva, reseña por aprobar: suena en tu teléfono. Y a las 18:00 te dice cuántas citas tienes mañana, a las 07:00 cuántas tienes hoy.'],
        ],
        [
          ['TARJETA_TITULO', 'Habla el idioma de quien lo maneja.'],
          ['TARJETA_TEXTO', 'El panel está en ocho idiomas y recuerda el que elegiste. Lo que tú escribes —tus productos, tu biografía— se queda tal como lo escribiste.'],
        ],
        [
          ['TARJETA_TITULO', 'La primera vez, se explica solo.'],
          ['TARJETA_TEXTO', 'Al entrar arranca un recorrido que va señalando cada pestaña y cada botón. Solo muestra lo que tú tienes contratado, y queda guardado por si lo quieres repasar.'],
        ],
      ]),
      ['PARRAFO', 'En iPhone los avisos exigen instalar la app desde Safari y abrirla desde su ícono. Te lo decimos aquí y no en la letra chica.'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Pedidos en vivo',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'El pedido no se pierde en un chat. Camina solo, y tu cliente lo ve caminar.'],
      ...tarjetas(
        (
          [
            ['Pendiente', 'Entra el pedido y te suena el teléfono.', 'El cliente arma su pedido desde tu menú y recibe un código en pantalla. A ti te llega el aviso aunque tengas la app cerrada.'],
            ['Preparando', 'No avanza hasta que el pago esté confirmado.', 'Es un candado deliberado, no un descuido: evita que la cocina trabaje sobre un pedido que nadie pagó. Tú confirmas el pago y recién ahí arranca.'],
            ['Listo', 'Cargas el tiempo estimado. El cliente lo ve.', 'Deja de responder "¿ya está?" por WhatsApp. El estado y el tiempo viajan solos al rastreador del cliente.'],
            ['En camino', 'El reparto se sigue con el mismo código.', 'Si el pedido es a domicilio, entra el estado de envío. Un solo código para todo el recorrido.'],
            ['Entregado', 'Se cierra, y queda en tus números.', 'El pedido entra al panel de ventas: total vendido, cantidad y ticket promedio. Y se descarga en PDF cuando lo necesites.'],
          ] as const
        ).map(
          ([estado, titulo, texto]) =>
            [
              ['ETIQUETA', estado],
              ['TARJETA_TITULO', titulo],
              ['TARJETA_TEXTO', texto],
            ] as const,
        ),
      ),
      ['PARRAFO', 'El mismo motor mueve las comandas de un restaurante, los pedidos de una tienda y la cotización de una fábrica de uniformes. Cambian las palabras, no la mecánica.'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Club de clientes',
    tipo: 'LISTA',
    campos: [
      ['TITULO', 'Un código corto es todo lo que separa a un cliente de un cliente que regresa.'],
      ['PARRAFO', 'Tu cliente se une al club desde tu perfil y recibe un código en pantalla. Ese código es la herramienta de recompra más efectiva que tiene la plataforma, y funciona sin que tú hagas nada.'],
      ['ITEM', 'Se autocompletan sus datos: no vuelve a escribir nada.'],
      ['ITEM', 'Su descuento se aplica solo, sin que nadie lo calcule.'],
      ['ITEM', 'Ve su carnet, sus beneficios y su historial desde tu perfil.'],
      ['ITEM', 'Y si se registra dos veces, no se duplica: conserva su código.'],
      ['ETIQUETA', 'Sellos en barbería: el sexto corte, gratis'],
      ['ETIQUETA', 'VIP, descuentos y notas internas'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Formas de cobro',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Cuatro maneras de cobrar. Prendes las que uses y apagas el resto.'],
      ['PARRAFO', 'El precio que ve tu cliente ya trae aplicado su descuento de miembro. Nadie tiene que sacar cuentas en el mostrador.'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'Link de pago'],
          ['TARJETA_TEXTO', 'Pegas tu enlace de cobro y el cliente llega con el monto ya cargado. Sin calculadoras ni malentendidos.'],
        ],
        [
          ['TARJETA_TITULO', 'PayPhone'],
          ['TARJETA_TEXTO', 'Pasarela integrada: el cliente paga con tarjeta sin salir de tu perfil.'],
        ],
        [
          ['TARJETA_TITULO', 'Transferencia'],
          ['TARJETA_TEXTO', 'Banco, cuenta y titular a la vista. El cliente copia el número y te manda el comprobante.'],
        ],
        [
          ['TARJETA_TITULO', 'WhatsApp'],
          ['TARJETA_TEXTO', 'Abre el chat con el detalle y el monto ya escritos. Para cerrar a la antigua, pero sin escribir a mano.'],
        ],
      ]),
      ['PARRAFO', '¿Te piden factura? El cliente la solicita desde la misma pantalla de confirmación, con RUC y razón social. Si es miembro del club, esos datos ya vienen llenos.'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Estadísticas',
    tipo: 'TEXTO',
    campos: [
      ['TITULO', 'Sabes a qué hora entra la gente. Y a qué hora deberías publicar.'],
      ['PARRAFO', 'Los números se registran solos. Tú no tienes que hacer nada, ni configurar nada.'],
      ['PARRAFO', 'Dos cosas que casi nadie te dice: un mismo visitante cuenta una sola vez cada media hora, y tú no te cuentas a ti mismo. Revisa tu perfil las veces que quieras.'],
      ['ITEM', 'Tus citas y tu catálogo bajan a Excel cuando quieras'],
      ['PARRAFO', 'Y si todavía no hay actividad suficiente, la app te lo dice. No te inventa números para llenar la pantalla.'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Avance de RED CONNEXO',
    tipo: 'BANDA',
    campos: [
      ['TITULO', 'RED CONNEXO: el directorio de quienes ya cambiaron el papel por un toque.'],
      ['PARRAFO', 'Un mapa abierto de negocios reales. Entras, ves qué hace cada uno y saltas a su perfil. Sin intermediarios y sin pagar por salir arriba.'],
      ['BOTON', 'ENTRAR AL DIRECTORIO'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Planes y precios',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'El precio que ves es el que pagas.'],
      ['PARRAFO', 'Facturación anual — el mejor precio por mes.'],
      ['PARRAFO', 'Facturación mensual — cancela cuando quieras.'],
      ['ETIQUETA', 'De cada plan, el 10% es de la Fundación Arupo'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'CONECTA'],
          ['TARJETA_TEXTO', 'Pruébalo antes de pagar nada.'],
          ['BOTON', 'EMPEZAR PRUEBA'],
        ],
        [
          ['TARJETA_TITULO', 'PRO'],
          ['TARJETA_TEXTO', 'Para el negocio que ya vende o agenda.'],
          ['BOTON', 'QUIERO PRO'],
        ],
        [
          ['TARJETA_TITULO', 'ULTRA'],
          ['TARJETA_TEXTO', 'Para operar el negocio entero dentro de la app.'],
          ['BOTON', 'QUIERO ULTRA'],
        ],
      ]),
      ['BOTON', 'Prefiero que me expliquen primero'],
      ['ETIQUETA', 'El más pedido'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Fundación Arupo',
    tipo: 'TEXTO',
    campos: [
      ['TITULO', 'Diez de cada cien dólares no son nuestros. Son de la Fundación Arupo.'],
      ['PARRAFO', 'Cada identidad que se activa en Connexo sostiene el trabajo de la Fundación Arupo en Ecuador: inclusión, derechos humanos e innovación social. No es un redondeo que te pedimos en la caja ni una campaña de temporada. Está adentro del precio, en cada plan, siempre.'],
      ['PARRAFO', 'Tú haces crecer tu negocio. Nosotros nos aseguramos de que crecer signifique algo más.'],
      ['BOTON', 'Conoce a la Fundación Arupo'],
      ['ETIQUETA', '10%'],
      ['ETIQUETA', 'de cada plan vendido'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Campaña de fundadores',
    tipo: 'BANDA',
    campos: [
      ['TITULO', 'Los primeros en Ecuador arrancan con 2 meses de PRO.'],
      ['PARRAFO', 'Activa tu identidad NFC ahora, entra como fundador a la RED CONNEXO y deja tu tarjeta de papel donde debe estar: en el pasado.'],
      ['BOTON', 'QUIERO SER FUNDADOR'],
    ],
  },
  {
    pagina: '/',
    nombre: 'Pie de página',
    tipo: 'PIE',
    campos: [
      ['PARRAFO', 'Perfiles digitales NFC hechos en Ecuador. Un toque abre tu negocio entero: catálogo, agenda, clientes y pedidos.'],
      ['PARRAFO', 'El 10% de cada plan es de la Fundación Arupo →'],
      ...['RED CONNEXO', 'Trabaja con nosotros', 'Términos', 'Privacidad', 'Cookies'].map((t) => ['ENLACE', t] as const),
    ],
  },
];

const RED: BloqueBase[] = [
  {
    pagina: '/red',
    nombre: 'Google (título y descripción)',
    tipo: 'GOOGLE',
    campos: [
      ['META_TITULO', 'RED CONNEXO · El directorio de emprendedores de Connexo'],
      ['META_DESCRIPCION', DESCRIPCION_GOOGLE],
    ],
  },
  {
    pagina: '/red',
    nombre: 'Portada del directorio',
    tipo: 'PORTADA',
    campos: [
      ['ENLACE', 'Volver a Connexo'],
      ['TITULO', 'RED CONNEXO'],
      ['PARRAFO', 'El directorio de los negocios que cambiaron el papel por un toque. No es un listado de anuncios: entras, ves qué hace cada uno y saltas directo a su perfil. Sin intermediarios y sin pagar por aparecer arriba.'],
    ],
  },
  {
    pagina: '/red',
    nombre: 'Convenios con organizaciones',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Hay negocios que llegan aquí porque una organización les abrió la puerta.'],
      ['PARRAFO', 'Connexo firma convenios con organizaciones sociales para activarles el perfil a los emprendedores que acompañan. Entran al directorio como cualquier otro negocio, con el mismo peso y el mismo tamaño de tarjeta.'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'La organización acompaña'],
          ['TARJETA_TEXTO', 'Un programa social, una fundación o una cooperativa ya trabaja con emprendedores que venden sin tener dónde mostrarse.'],
        ],
        [
          ['TARJETA_TITULO', 'Connexo les activa el perfil'],
          ['TARJETA_TEXTO', 'Por convenio, cada emprendedor recibe su perfil con su enlace propio, su catálogo y su forma de cobrar.'],
        ],
        [
          ['TARJETA_TITULO', 'Entran a la red, a la vista de todos'],
          ['TARJETA_TEXTO', 'Ese perfil aparece aquí, en el directorio, junto a cualquier otro negocio. Sin sección aparte ni etiqueta de caridad.'],
        ],
      ]),
      ['SUBTITULO', 'De cada plan vendido, el 10% es de la Fundación Arupo.'],
      ['PARRAFO', 'No es un porcentaje de las ganancias ni de lo que sobre: es del plan. Cada negocio que entra a esta red sostiene ese compromiso sin tener que hacer nada más que existir aquí.'],
      ['BOTON', 'Conocer la fundación'],
      ['ETIQUETA', 'Organizaciones con convenio'],
    ],
  },
  {
    pagina: '/red',
    nombre: 'Buscador y directorio',
    tipo: 'LISTA',
    campos: [
      ['ITEM', 'Busca un negocio, un rubro o una ciudad…'],
      ['ITEM', 'Todavía nadie por ahí.'],
      ['PARRAFO', 'La red está abriendo y aún es chica. Prueba con otro rubro, o sé tú quien ocupe ese lugar.'],
      ['BOTON', 'Ver toda la red'],
      ['PARRAFO', 'La red se llena en el orden en que la gente se atreve. No hay puestos comprados ni resultados patrocinados: quien entra, aparece.'],
      ['BOTON', 'ENTRAR A LA RED'],
    ],
  },
];

const TRABAJA: BloqueBase[] = [
  {
    pagina: '/trabaja',
    nombre: 'Google (título y descripción)',
    tipo: 'GOOGLE',
    campos: [
      ['META_TITULO', 'Trabaja con nosotros · Connexo'],
      ['META_DESCRIPCION', DESCRIPCION_GOOGLE],
    ],
  },
  {
    pagina: '/trabaja',
    nombre: 'Portada',
    tipo: 'PORTADA',
    campos: [
      ['ENLACE', 'Volver a Connexo'],
      ['TITULO', 'TRABAJA CON NOSOTROS'],
      ['PARRAFO', 'Dos formas de sumarte a Connexo: llevando el producto a la calle como vendedor o distribuidor, o poniendo tu talento al servicio de la causa como voluntario/a. Elige tu camino.'],
    ],
  },
  {
    pagina: '/trabaja',
    nombre: 'Vender Connexo',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Vende la forma más simple de tener un negocio digital.'],
      ['PARRAFO', 'Connexo es identidad digital NFC + software de ventas, hecho en Ecuador. Tú pones la calle y la conversación; nosotros el producto, la formación y el respaldo. No necesitas experiencia: necesitas ganas de vender.'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'Ganas por cada plan'],
          ['TARJETA_TEXTO', 'Comisión sobre cada plan que activas. Mientras más vendes, mejor tu porcentaje.'],
        ],
        [
          ['TARJETA_TITULO', 'Sueldo base por metas'],
          ['TARJETA_TEXTO', 'Al cumplir tu meta del mes desbloqueas un sueldo base. La constancia paga.'],
        ],
        [
          ['TARJETA_TITULO', 'Arma tu propia red'],
          ['TARJETA_TEXTO', 'Sube a distribuidor, forma tu equipo de vendedores y gana también por lo que vende tu red.'],
        ],
        [
          ['TARJETA_TITULO', 'Academia y certificación'],
          ['TARJETA_TEXTO', 'Te formamos y certificas. No necesitas experiencia previa, necesitas ganas.'],
        ],
      ]),
      ['PARRAFO', 'Los números finos (comisiones, metas, sueldo base) los revisamos contigo en la entrevista. Deja tus datos, agenda tu cita y conversamos todo en persona.'],
      ['SUBTITULO', 'Postúlate como vendedor'],
      ['PARRAFO', 'Toma menos de un minuto. Te contactamos nosotros.'],
    ],
  },
  {
    pagina: '/trabaja',
    nombre: 'Voluntariado',
    tipo: 'TARJETAS',
    campos: [
      ['TITULO', 'Sé parte del lado humano de Connexo.'],
      ['PARRAFO', 'Connexo trabaja en el cruce entre tecnología, comunicación y accesibilidad digital. Y el 10% de cada plan que vendemos es de la Fundación Arupo. Si te mueve construir algo con impacto y accesible para todos, hay un lugar para ti.'],
      ...tarjetas([
        [
          ['TARJETA_TITULO', 'Aportas donde eres bueno'],
          ['TARJETA_TEXTO', 'Diseño, redes, tecnología, logística de eventos o trabajo en territorio: sumas desde tu talento.'],
        ],
        [
          ['TARJETA_TITULO', 'Con un equipo real'],
          ['TARJETA_TEXTO', 'Trabajas junto a la gente de Connexo y la Fundación Arupo, no en solitario.'],
        ],
        [
          ['TARJETA_TITULO', 'Experiencia que suma'],
          ['TARJETA_TEXTO', 'Aprendes de un proyecto real de tecnología e impacto social en Ecuador.'],
        ],
      ]),
      ['SUBTITULO', 'Postúlate como voluntario/a'],
    ],
  },
];

export const BLOQUES_WEB: readonly BloqueBase[] = [...INICIO, ...RED, ...TRABAJA];

/** Los campos de un bloque, con identificadores estables dentro del bloque (`c1`, `c2`…). */
export function camposDeBase(base: BloqueBase): SeoCampo[] {
  return base.campos.map(([rol, actual, grupo], i) => ({
    id: `c${i + 1}`,
    rol,
    actual,
    nuevo: null,
    ...(grupo ? { grupo } : {}),
  }));
}
