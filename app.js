// LA CUEVITA — Catálogo, carrito y finalización de pedido
'use strict';

const $ = (id) => document.getElementById(id);
const CSV_URL = 'data/catalogo.csv';
const WHATSAPP_NUM = '5356382909';
const SMS_NUM = '+5356382909';
const CART_KEY = 'carrito_cuevita';
const CATALOG_CACHE = 'catalogo_csv';
const body = document.body;

function safeGet(key, fallback = '') {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
function safeSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch (err) { console.warn('No se pudo guardar en este dispositivo:', err); return false; }
}

const theme = safeGet('tema', 'claro');
if (theme === 'oscuro') body.classList.add('dark');
if (theme === 'sol') body.classList.add('sun');
$('btn-claro')?.addEventListener('click', () => { body.classList.remove('dark', 'sun'); safeSet('tema', 'claro'); });
$('btn-oscuro')?.addEventListener('click', () => { body.classList.remove('sun'); body.classList.add('dark'); safeSet('tema', 'oscuro'); });
$('btn-sol')?.addEventListener('click', () => { body.classList.remove('dark'); body.classList.add('sun'); safeSet('tema', 'sol'); });

function parseCSV(text) {
  text = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  if (!headers.some((h) => h === 'nombre')) throw new Error('El CSV no contiene una columna «nombre».');
  return rows.slice(1).filter((r) => r.some((v) => String(v).trim())).map((r, idx) => {
    const item = {};
    headers.forEach((h, i) => { item[h] = String(r[i] ?? '').trim(); });
    if (!item.id) item.id = String(idx + 1);
    return item;
  });
}

function readCart() {
  try {
    const parsed = JSON.parse(safeGet(CART_KEY, '[]'));
    if (!Array.isArray(parsed)) return [];
    return parsed.map((x) => ({
      id: String(x.id ?? ''), nombre: String(x.nombre ?? 'Producto'),
      precio: Number(x.precio), cantidad: Number(x.cantidad)
    })).filter((x) => x.id && Number.isFinite(x.precio) && x.precio >= 0 && Number.isInteger(x.cantidad) && x.cantidad > 0);
  } catch { return []; }
}
let carrito = readCart();
let productos = [];
let categoriaActiva = 'todas';
let textoBusqueda = '';
let categoriasExpandidas = false;
let productoActual = null;

function money(value) {
  return `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(Number(value) || 0)} CUP`;
}
function parsePrice(value) {
  let normalized = String(value ?? '').trim().replace(/\s/g, '');
  if (/^\d{1,3}(,\d{3})+$/.test(normalized)) normalized = normalized.replace(/,/g, '');
  else normalized = normalized.replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function mostrarCatalogo(text, origen = 'cache') {
  try {
    const nuevos = text ? parseCSV(text) : [];
    if (!nuevos.length && !text) return false;
    productos = nuevos;
    productos.sort((a, b) => Number(String(b.destacado || '').toUpperCase() === 'SI') - Number(String(a.destacado || '').toUpperCase() === 'SI'));
    if (origen === 'red' && text) safeSet(CATALOG_CACHE, text);
    if ($('loading')) $('loading').hidden = true;
    renderizarCategorias();
    renderizarProductos();
    actualizarBarraCarrito();
    return true;
  } catch (err) {
    console.error('No se pudo leer el catálogo:', err);
    if (!productos.length && $('loading')) $('loading').textContent = 'No se pudo leer el catálogo. Revisa el archivo catalogo.csv.';
    return false;
  }
}

async function cargarCatalogo() {
  // 1) Mostrar primero la última copia guardada: no esperar a Internet.
  const copiaLocal = safeGet(CATALOG_CACHE, '');
  if (copiaLocal) mostrarCatalogo(copiaLocal, 'cache');

  // 2) Recuperar también la copia del Service Worker si localStorage está vacío.
  if (!productos.length && 'caches' in window) {
    try {
      const cacheNames = (await caches.keys()).filter((name) => name.startsWith('cuevita-')).reverse();
      for (const cacheName of cacheNames) {
        const cache = await caches.open(cacheName);
        const cached = await cache.match(new URL(CSV_URL, location.href).href) || await cache.match(CSV_URL);
        if (cached) {
          const cachedText = await cached.text();
          if (mostrarCatalogo(cachedText, 'cache')) {
            safeSet(CATALOG_CACHE, cachedText);
            break;
          }
        }
      }
    } catch (err) { console.info('No se pudo leer la copia offline del catálogo.', err); }
  }

  // 3) Consultar la versión más reciente. Si falla Internet, se conserva lo guardado.
  try {
    const res = await fetch(CSV_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text) mostrarCatalogo(text, 'red');
  } catch (err) {
    console.info('Sin conexión o actualización no disponible; se mantiene el catálogo guardado.', err);
    if (!productos.length && $('loading')) $('loading').textContent = 'No hay una copia del catálogo disponible. Conéctate a Internet para cargarla por primera vez.';
  }
}

// El Service Worker avisa cuando termina de actualizar el catálogo en segundo plano.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', async (event) => {
    if (event.data?.type !== 'CUEVITA_CATALOG_UPDATED' || !('caches' in window)) return;
    try {
      const names = (await caches.keys()).filter((name) => name.startsWith('cuevita-')).reverse();
      for (const name of names) {
        const cache = await caches.open(name);
        const response = await cache.match(new URL(CSV_URL, location.href).href) || await cache.match(CSV_URL);
        if (response) {
          const text = await response.text();
          if (text && text !== safeGet(CATALOG_CACHE, '')) mostrarCatalogo(text, 'red');
          break;
        }
      }
    } catch (err) { console.info('No se pudo aplicar la actualización del catálogo.', err); }
  });
}

function makeButton(text, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button'; button.textContent = text; button.className = className;
  button.addEventListener('click', onClick);
  return button;
}
function renderizarCategorias() {
  const nav = $('categorias-nav');
  if (!nav) return;
  nav.replaceChildren();
  nav.classList.toggle('categories-expanded', categoriasExpandidas);
  const unique = [...new Set(productos.map((p) => p.categoria).filter(Boolean))];
  const cats = ['todas', ...unique];
  cats.forEach((cat, index) => {
    const label = cat.toLowerCase() === 'todas' ? 'Todo' : cat;
    const btn = makeButton(label, `category-chip${cat === categoriaActiva ? ' activa' : ''}${index > 5 ? ' category-extra' : ''}`, () => {
      categoriaActiva = cat; renderizarCategorias(); renderizarProductos();
    });
    btn.setAttribute('aria-pressed', String(cat === categoriaActiva));
    nav.append(btn);
  });
  if (cats.length > 6) {
    const more = makeButton(categoriasExpandidas ? 'Ver menos −' : `Ver todas (${cats.length}) +`, 'category-toggle', () => {
      categoriasExpandidas = !categoriasExpandidas; renderizarCategorias();
    });
    more.setAttribute('aria-expanded', String(categoriasExpandidas));
    nav.append(more);
  }
}

function estadoProducto(p) {
  const state = String(p.estado || p.stock || '').trim().toLowerCase();
  const agotado = String(p.agotado || '').trim().toLowerCase() === 'si' || state === 'agotado';
  return { agotado, pocas: !agotado && state === 'pocas' };
}
function renderizarProductos() {
  const cont = $('catalogo');
  if (!cont) return;
  cont.replaceChildren();
  let list = productos;
  if (categoriaActiva !== 'todas') list = list.filter((p) => p.categoria === categoriaActiva);
  if (textoBusqueda) list = list.filter((p) => `${p.nombre || ''} ${p.descripcion || ''}`.toLowerCase().includes(textoBusqueda));
  if (!list.length) {
    const msg = document.createElement('p');
    msg.className = 'empty-state';
    msg.textContent = productos.length ? 'No hay productos que coincidan con tu búsqueda.' : 'El catálogo todavía no tiene productos disponibles.';
    cont.append(msg); return;
  }
  list.forEach((p, index) => {
    const card = document.createElement('article');
    card.className = 'producto';
    card.style.setProperty('--card-index', String(Math.min(index, 12)));
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${p.nombre || 'Producto'}, ${money(parsePrice(p.precio))}`);
    const status = estadoProducto(p);
    if (status.agotado) card.classList.add('agotado');
    if (String(p.destacado || '').toUpperCase() === 'SI') {
      const badge = document.createElement('span'); badge.className = 'badge-destacado'; badge.textContent = '★ Destacado'; card.append(badge);
    }
    const imageWrap = document.createElement('div'); imageWrap.className = 'img-wrap';
    const imageUrl = p.imagen_url || p.imagen || '';
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = p.nombre || 'Producto';
      image.loading = 'lazy';
      image.decoding = 'async';

      // Encuadre manual opcional desde el CSV: contain, cover o auto.
      // En auto se analiza la proporción real al cargar la imagen.
      const encuadre = String(p.encuadre || 'auto').trim().toLowerCase();
      if (encuadre === 'cover' || encuadre === 'contain') {
        image.dataset.fit = encuadre;
        imageWrap.classList.add(`encuadre-${encuadre}`);
      } else {
        image.dataset.fit = 'auto';
      }

      image.addEventListener('load', () => {
        const ratio = image.naturalWidth / Math.max(image.naturalHeight, 1);
        imageWrap.classList.remove('imagen-vertical', 'imagen-horizontal', 'imagen-cuadrada');
        if (ratio < 0.82) imageWrap.classList.add('imagen-vertical');
        else if (ratio > 1.28) imageWrap.classList.add('imagen-horizontal');
        else imageWrap.classList.add('imagen-cuadrada');

        if (image.dataset.fit === 'auto') {
          // contain evita cortar productos; la escala se adapta a la orientación.
          image.style.objectFit = 'contain';
        }
      }, { once: true });

      image.addEventListener('error', () => {
        image.remove();
        imageWrap.classList.add('sin-img');
        fallbackLetter(imageWrap, p.nombre);
      }, { once: true });
      imageWrap.append(image);
    } else {
      imageWrap.classList.add('sin-img');
      fallbackLetter(imageWrap, p.nombre);
    }
    card.append(imageWrap);
    const name = document.createElement('h3'); name.textContent = p.nombre || 'Sin nombre'; card.append(name);
    if (p.descripcion) { const desc = document.createElement('p'); desc.className = 'desc'; desc.textContent = p.descripcion; card.append(desc); }
    const price = document.createElement('p'); price.className = 'precio'; price.textContent = money(parsePrice(p.precio)); card.append(price);
    const pill = document.createElement('span');
    pill.className = `estado-pill ${status.agotado ? 'agotado' : status.pocas ? 'pocas' : 'disponible'}`;
    pill.textContent = status.agotado ? 'Agotado' : status.pocas ? '¡Últimas unidades!' : 'Disponible'; card.append(pill);
    const open = () => abrirModalProducto(p);
    card.addEventListener('click', open);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    cont.append(card);
  });
}
function fallbackLetter(parent, name) {
  const fallback = document.createElement('div'); fallback.className = 'sin-img-fallback';
  fallback.textContent = (name || '?').trim().charAt(0).toUpperCase() || '?'; parent.append(fallback);
}

$('buscador')?.addEventListener('input', (e) => { textoBusqueda = e.target.value.trim().toLowerCase(); renderizarProductos(); });

function updateProductTotal() {
  const qty = Math.max(1, Math.floor(Number($('qty-input')?.value) || 1));
  const unit = parsePrice(productoActual?.precio);
  const total = $('detalle-total');
  if (total) total.textContent = `Total: ${money(unit * qty)}`;
}
function abrirModalProducto(p) {
  productoActual = p;
  const img = $('detalle-img');
  const imageUrl = p.imagen_url || p.imagen || '';
  img.src = imageUrl; img.alt = p.nombre || 'Producto'; img.style.display = imageUrl ? 'block' : 'none';
  img.onerror = () => { img.style.display = 'none'; };
  $('detalle-nombre').textContent = p.nombre || 'Sin nombre';
  $('detalle-precio').textContent = `${money(parsePrice(p.precio))} por unidad`;
  $('detalle-desc').textContent = p.descripcion || '';
  $('detalle-desc').hidden = !p.descripcion;
  const status = estadoProducto(p);
  const badge = $('detalle-estado');
  badge.textContent = status.agotado ? 'Agotado' : status.pocas ? '¡Últimas unidades!' : 'Disponible';
  badge.className = `detalle-estado estado-pill ${status.agotado ? 'agotado' : status.pocas ? 'pocas' : 'disponible'}`;
  $('qty-input').value = '1'; updateProductTotal();
  $('btn-add-cart').disabled = status.agotado;
  $('btn-add-cart').textContent = status.agotado ? 'Producto agotado' : 'Agregar al pedido 🛒';
  $('producto-modal').classList.remove('hidden');
}
function cerrarModalProducto() { $('producto-modal')?.classList.add('hidden'); productoActual = null; }
$('modal-close')?.addEventListener('click', cerrarModalProducto);
$('producto-modal')?.addEventListener('click', (e) => { if (e.target.id === 'producto-modal') cerrarModalProducto(); });
$('qty-minus')?.addEventListener('click', () => { $('qty-input').value = String(Math.max(1, (Number($('qty-input').value) || 1) - 1)); updateProductTotal(); });
$('qty-plus')?.addEventListener('click', () => { $('qty-input').value = String(Math.max(1, (Number($('qty-input').value) || 1) + 1)); updateProductTotal(); });
$('qty-input')?.addEventListener('input', updateProductTotal);
$('qty-input')?.addEventListener('change', () => { $('qty-input').value = String(Math.max(1, Math.floor(Number($('qty-input').value) || 1))); updateProductTotal(); });
$('btn-add-cart')?.addEventListener('click', () => {
  if (!productoActual || estadoProducto(productoActual).agotado) return;
  const qty = Math.max(1, Math.floor(Number($('qty-input').value) || 1));
  agregarAlCarrito(productoActual, qty); cerrarModalProducto(); abrirModalCarrito();
});

function agregarAlCarrito(p, qty) {
  const id = String(p.id ?? p.nombre ?? '');
  const existing = carrito.find((x) => x.id === id);
  if (existing) existing.cantidad += qty;
  else carrito.push({ id, nombre: String(p.nombre || 'Producto'), precio: parsePrice(p.precio), cantidad: qty });
  guardarCarrito(); actualizarBarraCarrito();
}
function guardarCarrito() { safeSet(CART_KEY, JSON.stringify(carrito)); }
function cartTotals() {
  return { items: carrito.reduce((sum, item) => sum + item.cantidad, 0), subtotal: carrito.reduce((sum, item) => sum + item.precio * item.cantidad, 0) };
}
function actualizarBarraCarrito() {
  const { items, subtotal } = cartTotals();
  $('cart-bar')?.classList.toggle('hidden', items === 0);
  if ($('cart-count')) $('cart-count').textContent = String(items);
  if ($('cart-total')) $('cart-total').textContent = money(subtotal);
}
$('btn-ver-carrito')?.addEventListener('click', abrirModalCarrito);
function abrirModalCarrito() { renderizarCarrito(); $('cart-modal')?.classList.remove('hidden'); }
function cerrarModalCarrito() { $('cart-modal')?.classList.add('hidden'); }
$('cart-close')?.addEventListener('click', cerrarModalCarrito);
$('cart-modal')?.addEventListener('click', (e) => { if (e.target.id === 'cart-modal') cerrarModalCarrito(); });
function renderizarCarrito() {
  const container = $('cart-items'); if (!container) return;
  container.replaceChildren();
  if (!carrito.length) {
    const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Tu pedido está vacío.'; container.append(empty);
  }
  carrito.forEach((item, index) => {
    const row = document.createElement('div'); row.className = 'cart-item';
    const info = document.createElement('div'); info.className = 'cart-item-info';
    const name = document.createElement('strong'); name.textContent = item.nombre;
    const detail = document.createElement('small'); detail.textContent = `${money(item.precio)} × ${item.cantidad} = ${money(item.precio * item.cantidad)}`;
    info.append(name, detail);
    const controls = document.createElement('div'); controls.className = 'cart-item-qty';
    controls.append(makeButton('−', '', () => cambiarCantidad(index, -1)));
    const count = document.createElement('span'); count.textContent = String(item.cantidad); controls.append(count);
    controls.append(makeButton('+', '', () => cambiarCantidad(index, 1)));
    controls.append(makeButton('🗑️', 'remove-item', () => eliminarItem(index)));
    row.append(info, controls); container.append(row);
  });
  $('cart-modal-total').textContent = money(cartTotals().subtotal);
}
function cambiarCantidad(index, delta) {
  const item = carrito[index]; if (!item) return;
  item.cantidad = Math.max(1, item.cantidad + delta); guardarCarrito(); renderizarCarrito(); actualizarBarraCarrito();
}
function eliminarItem(index) { carrito.splice(index, 1); guardarCarrito(); renderizarCarrito(); actualizarBarraCarrito(); }

function shippingInfo(municipality, subtotal) {
  if (municipality === 'Habana Vieja') {
    const cost = subtotal >= 1000 ? 0 : 50;
    return { label: cost === 0 ? 'Gratis' : money(cost), cost, total: subtotal + cost, adjustable: false };
  }
  return { label: 'A coordinar con agencia externa', cost: null, total: null, adjustable: true };
}
function renderCheckoutSummary() {
  const list = $('checkout-items'); list.replaceChildren();
  carrito.forEach((item) => {
    const line = document.createElement('p'); line.className = 'checkout-item-line';
    line.textContent = `${item.nombre} × ${item.cantidad} — ${money(item.precio * item.cantidad)}`; list.append(line);
  });
  const subtotal = cartTotals().subtotal;
  $('checkout-subtotal').textContent = money(subtotal);
  updateCheckoutShipping();
}
function updateCheckoutShipping() {
  const municipality = $('checkout-municipality').value;
  const info = shippingInfo(municipality, cartTotals().subtotal);
  $('checkout-shipping').textContent = municipality ? info.label : 'Se calcula al elegir el municipio';
  $('checkout-total').textContent = !municipality ? '—' : info.adjustable ? 'Subtotal + envío por confirmar' : money(info.total);
}
function openCheckout() {
  if (!carrito.length) { alert('Tu pedido está vacío.'); return; }
  renderCheckoutSummary(); $('checkout-error').hidden = true;
  $('checkout-modal').classList.remove('hidden');
  cerrarModalCarrito();
}
$('btn-enviar-wa')?.addEventListener('click', openCheckout);
$('checkout-close')?.addEventListener('click', () => $('checkout-modal').classList.add('hidden'));
$('checkout-modal')?.addEventListener('click', (e) => { if (e.target.id === 'checkout-modal') $('checkout-modal').classList.add('hidden'); });
$('checkout-municipality')?.addEventListener('change', updateCheckoutShipping);
function toggleCashField() {
  const cash = document.querySelector('input[name="checkout-payment"]:checked')?.value === 'Efectivo';
  $('cash-bill-wrap').hidden = !cash;
  $('checkout-bill').required = cash;
}
document.querySelectorAll('input[name="checkout-payment"]').forEach((radio) => radio.addEventListener('change', toggleCashField));
toggleCashField();
function construirMensajePedido(details) {
  const subtotal = cartTotals().subtotal;
  const shipping = shippingInfo(details.municipality, subtotal);
  let msg = 'Hola La Cuevita, quiero confirmar este pedido:\n\n';
  carrito.forEach((item, i) => { msg += `${i + 1}. ${item.nombre} × ${item.cantidad} — ${money(item.precio * item.cantidad)}\n`; });
  msg += `\nSubtotal: ${money(subtotal)}\nEnvío: ${shipping.label}\nTotal: ${shipping.adjustable ? 'Subtotal + envío por confirmar' : money(shipping.total)}\n\n`;
  msg += `Nombre: ${details.name}\nTeléfono: ${details.phone}\nMunicipio: ${details.municipality}\nDirección: ${details.address}\nPago: ${details.payment}`;
  if (details.payment === 'Efectivo') msg += `\nPaga con: ${details.bill} CUP`;
  return msg;
}
$('checkout-confirm')?.addEventListener('click', () => {
  const name = $('checkout-name').value.trim();
  const phone = $('checkout-phone').value.trim();
  const municipality = $('checkout-municipality').value;
  const address = $('checkout-address').value.trim();
  const payment = document.querySelector('input[name="checkout-payment"]:checked')?.value || '';
  const bill = $('checkout-bill').value;
  const error = $('checkout-error');
  if (!name || !phone || !municipality || !address || (payment === 'Efectivo' && !bill)) {
    error.textContent = 'Completa todos los datos obligatorios y selecciona el billete si pagarás en efectivo.';
    error.hidden = false; return;
  }
  const message = encodeURIComponent(construirMensajePedido({ name, phone, municipality, address, payment, bill }));
  window.open(`https://wa.me/${WHATSAPP_NUM}?text=${message}`, '_blank', 'noopener,noreferrer');
});
$('btn-enviar-sms')?.addEventListener('click', () => {
  if (!carrito.length) { alert('Tu pedido está vacío.'); return; }
  const lines = carrito.map((x) => `${x.nombre} × ${x.cantidad} — ${money(x.precio * x.cantidad)}`).join('\n');
  window.location.href = `sms:${SMS_NUM}?body=${encodeURIComponent(`Pedido La Cuevita\n${lines}\nTotal: ${money(cartTotals().subtotal)}`)}`;
});
$('btn-vaciar')?.addEventListener('click', () => {
  if (!confirm('¿Vaciar todo el pedido?')) return;
  carrito = []; guardarCarrito(); renderizarCarrito(); actualizarBarraCarrito();
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  ['checkout-modal', 'cart-modal', 'producto-modal'].forEach((id) => $(id)?.classList.add('hidden'));
});

cargarCatalogo();
actualizarBarraCarrito();
