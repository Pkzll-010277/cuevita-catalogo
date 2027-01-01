// LA CUEVITA — Catálogo, carrito y finalización de pedido
'use strict';

const $ = (id) => document.getElementById(id);
const CSV_URL = 'data/catalogo.csv';
const PROMOS_URL = 'data/promociones.json';
const STORE_CONFIG_URL = 'data/tienda-config.json';
const STORE_CONFIG_CACHE_KEY = 'cuevita_tienda_config_cache_v1';
const PROMOS_CACHE_KEY = 'cuevita_promociones_cache_v1';
let promociones = [];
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


const DEFAULT_STORE_CONFIG = {
  eyebrow: 'TU TIENDA CERCANA ·',
  title: 'Lo que necesitas,\nmás cerca de ti.',
  subtitle: 'Explora el catálogo, elige tus productos y prepara tu pedido en unos pocos pasos.',
  image: 'img/hero-puesto.webp',
  button: 'Explorar productos',
  buttonTarget: '#catalogo',
  accent: '#bd5946',
  background: '#f7f3ed',
  text: '#29231f',
  animation: 'float'
};

function applyStoreConfig(config) {
  const d = { ...DEFAULT_STORE_CONFIG, ...(config && typeof config === 'object' ? config : {}) };
  const hero = document.querySelector('.hero');
  if (!hero) return;
  const eyebrow = hero.querySelector('.hero-kicker');
  const title = hero.querySelector('#hero-title');
  const subtitle = hero.querySelector('.hero-copy > p');
  const button = hero.querySelector('.hero-cta');
  const image = hero.querySelector('.hero-image');
  if (eyebrow) eyebrow.textContent = d.eyebrow || '';
  if (title) title.textContent = d.title || DEFAULT_STORE_CONFIG.title;
  if (subtitle) subtitle.textContent = d.subtitle || '';
  if (button) {
    button.textContent = d.button || 'Explorar productos';
    const arrow = document.createElement('span'); arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '↘'; button.append(arrow);
    button.href = d.buttonTarget === 'categorias' ? '#categorias-nav' : (d.buttonTarget || '#catalogo');
    if (!/^#[-\w]+$/.test(button.getAttribute('href'))) button.href = '#catalogo';
  }
  if (image && d.image) {
    if (/^(https:\/\/|\.\.\/|\.\/|img\/)/i.test(d.image)) image.src = d.image;
    image.alt = d.title || 'Imagen de La Cuevita';
  }
  hero.style.setProperty('--store-accent', /^#[0-9a-f]{6}$/i.test(d.accent) ? d.accent : DEFAULT_STORE_CONFIG.accent);
  hero.style.setProperty('--store-bg', /^#[0-9a-f]{6}$/i.test(d.background) ? d.background : DEFAULT_STORE_CONFIG.background);
  hero.style.setProperty('--store-ink', /^#[0-9a-f]{6}$/i.test(d.text) ? d.text : DEFAULT_STORE_CONFIG.text);
  hero.classList.remove('store-anim-float', 'store-anim-fade');
  if (d.animation === 'float') hero.classList.add('store-anim-float');
  if (d.animation === 'fade') hero.classList.add('store-anim-fade');

  // Gestor de secciones: conserva el catálogo y todos sus identificadores funcionales.
  const sections = d.sections && typeof d.sections === 'object' ? d.sections : {};
  const setVisible = (selector, visible) => {
    const el = document.querySelector(selector);
    if (el) { el.hidden = visible === false; el.setAttribute('aria-hidden', String(visible === false)); }
  };
  setVisible('.hero', sections.hero);
  setVisible('.catalog-intro', sections.intro);
  setVisible('.search-bar', sections.search);
  setVisible('#categorias-nav', sections.categories);
  setVisible('.site-footer', sections.footer);
  const intro = document.querySelector('.catalog-intro');
  if (intro) {
    const heading = intro.querySelector('h1,h2,h3');
    const copy = intro.querySelector('p');
    if (heading && d.introTitle) heading.textContent = d.introTitle;
    if (copy && d.introSubtitle) copy.textContent = d.introSubtitle;
  }

  // Ordena solo elementos que realmente comparten padre; nunca mueve el catálogo.
  const ordered = [
    ['hero', document.querySelector('.hero')],
    ['intro', document.querySelector('.catalog-intro')],
    ['search', document.querySelector('.search-bar')],
    ['categories', document.querySelector('#categorias-nav')]
  ].filter(([, el]) => el);
  const parent = ordered[0] && ordered[0][1].parentElement;
  if (parent && ordered.every(([, el]) => el.parentElement === parent)) {
    const rank = { hero: 1, intro: 2, search: 3, categories: 4 };
    ordered.sort((a, b) => (rank[a[0]] || 99) - (rank[b[0]] || 99));
    ordered.forEach(([, el]) => parent.appendChild(el));
  }
}

async function cargarDisenoTienda() {
  let raw = '';
  try {
    const response = await fetch(STORE_CONFIG_URL, { cache: 'no-store' });
    if (response.ok) raw = await response.text();
  } catch (_) {}
  if (raw) safeSet(STORE_CONFIG_CACHE_KEY, raw);
  else raw = safeGet(STORE_CONFIG_CACHE_KEY, '');
  try { applyStoreConfig(raw ? JSON.parse(raw) : DEFAULT_STORE_CONFIG); }
  catch (_) { applyStoreConfig(DEFAULT_STORE_CONFIG); }
}

async function cargarPromociones(){
  let raw='';
  try{const r=await fetch(PROMOS_URL,{cache:'no-store'});if(r.ok)raw=await r.text();}catch(_){ }
  if(!raw)raw=safeGet(PROMOS_CACHE_KEY,'[]');
  try{const parsed=JSON.parse(raw||'[]');promociones=Array.isArray(parsed)?parsed.filter(p=>p&&p.activa):[];if(raw)safeSet(PROMOS_CACHE_KEY,raw);}catch(_){promociones=[];}
}
function crearBannerPromocion(p){
  const banner=document.createElement('article');banner.className='cuevita-promo-banner';
  const media=document.createElement('div');media.className='cuevita-promo-media';const img=document.createElement('img');img.src=p.imagen||'';img.alt=p.titulo||'Promoción';img.loading='lazy';media.append(img);
  const content=document.createElement('div');content.className='cuevita-promo-content';const title=document.createElement('h3');title.textContent=p.titulo||'Promoción';content.append(title);
  if(p.descripcion){const desc=document.createElement('p');desc.textContent=p.descripcion;content.append(desc);}
  const btn=document.createElement('button');btn.type='button';btn.className='cuevita-promo-button';btn.textContent=p.textoBoton||'Ver más';btn.addEventListener('click',()=>{
    if(p.tipoDestino==='url'&&/^https:\/\//i.test(p.destino||'')){window.location.href=p.destino;return;}
    if(p.tipoDestino==='producto'){const prod=productos.find(x=>String(x.id)===String(p.destino));if(prod)abrirModalProducto(prod);return;}
    if(p.destino){categoriaActiva=p.destino;renderizarCategorias();renderizarProductos();document.getElementById('categorias-nav')?.scrollIntoView({behavior:'smooth',block:'nearest'});}
  });content.append(btn);banner.append(media,content);return banner;
}

async function cargarCatalogo() {
  await cargarDisenoTienda();
  let text = '';
  try {
    const res = await fetch(CSV_URL, { cache: 'no-store' });
    if (res.ok) text = await res.text();
  } catch (err) { console.info('Catálogo remoto no disponible; se probará la copia local.', err); }
  if (!text && 'caches' in window) {
    try {
      const cache = await caches.open('cuevita-catalogo-v3');
      const cached = await cache.match(CSV_URL);
      if (cached) text = await cached.text();
    } catch (err) { console.info('No se pudo leer la caché del catálogo.', err); }
  }
  if (!text) text = safeGet(CATALOG_CACHE, '');
  try {
    productos = text ? parseCSV(text) : [];
    if (text && productos.length) safeSet(CATALOG_CACHE, text);
  } catch (err) {
    console.error('No se pudo leer el catálogo:', err);
    productos = [];
    const loading = $('loading');
    if (loading) loading.textContent = 'No se pudo leer el catálogo. Revisa el archivo catalogo.csv.';
  }
  productos.sort((a, b) => Number(String(b.destacado || '').toUpperCase() === 'SI') - Number(String(a.destacado || '').toUpperCase() === 'SI'));
  if ($('loading')) $('loading').hidden = true;
  await cargarPromociones();
  renderizarCategorias();
  renderizarProductos();
  actualizarBarraCarrito();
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
      const image = document.createElement('img'); image.src = imageUrl; image.alt = p.nombre || 'Producto'; image.loading = 'lazy';
      image.addEventListener('error', () => { image.remove(); imageWrap.classList.add('sin-img'); fallbackLetter(imageWrap, p.nombre); }, { once: true });
      imageWrap.append(image);
    } else { imageWrap.classList.add('sin-img'); fallbackLetter(imageWrap, p.nombre); }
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
  // Los banners se insertan entre grupos de categorías cuando se muestra el catálogo completo.
  if(categoriaActiva==='todas'&&!textoBusqueda&&promociones.length){
    const active=promociones.slice().sort((a,b)=>Number(a.orden||0)-Number(b.orden||0));
    active.forEach(p=>{
      const banner=crearBannerPromocion(p);
      if(!p.despuesDe||p.despuesDe==='inicio'){cont.prepend(banner);return;}
      const cards=[...cont.querySelectorAll('.producto')];
      const match=cards.find(card=>{const name=card.querySelector('h3')?.textContent;const prod=productos.find(x=>(x.nombre||'')===name);return prod&&(prod.categoria||'')===p.despuesDe;});
      if(match){let last=match;for(const card of cards){const name=card.querySelector('h3')?.textContent;const prod=productos.find(x=>(x.nombre||'')===name);if(prod&&(prod.categoria||'')===p.despuesDe)last=card;}last.after(banner);}else cont.append(banner);
    });
  }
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
  const precioValido = parsePrice(p.precio) > 0;
  $('btn-add-cart').disabled = status.agotado || !precioValido;
  $('btn-add-cart').textContent = status.agotado
    ? 'Producto agotado'
    : !precioValido ? 'Precio por confirmar' : 'Agregar al pedido 🛒';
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
  if (!productoActual || estadoProducto(productoActual).agotado || parsePrice(productoActual.precio) <= 0) return;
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

window.addEventListener('storage', (event) => {
  if (event.key === CART_KEY) {
    carrito = readCart();
    actualizarBarraCarrito();
    if (!$('cart-modal')?.classList.contains('hidden')) renderizarCarrito();
  }
});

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
$('btn-seguir-comprando')?.addEventListener('click', cerrarModalCarrito);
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
    const icon = document.createElement('span'); icon.className = 'cart-item-icon'; icon.textContent = '🛍️'; icon.setAttribute('aria-hidden', 'true');
    const info = document.createElement('div'); info.className = 'cart-item-info';
    const name = document.createElement('strong'); name.textContent = item.nombre;
    const detail = document.createElement('small'); detail.className = 'cart-item-price'; detail.textContent = `${money(item.precio)} × ${item.cantidad} = ${money(item.precio * item.cantidad)}`;
    info.append(name, detail);
    const controls = document.createElement('div'); controls.className = 'cart-item-qty';
    controls.append(makeButton('−', '', () => cambiarCantidad(index, -1)));
    const count = document.createElement('span'); count.textContent = String(item.cantidad); controls.append(count);
    controls.append(makeButton('+', '', () => cambiarCantidad(index, 1)));
    controls.append(makeButton('🗑️', 'remove-item', () => eliminarItem(index)));
    row.append(icon, info, controls); container.append(row);
  });
  $('cart-modal-total').textContent = money(cartTotals().subtotal);
}
function cambiarCantidad(index, delta) {
  const item = carrito[index]; if (!item) return;
  item.cantidad = Math.max(1, item.cantidad + delta); guardarCarrito(); renderizarCarrito(); actualizarBarraCarrito();
}
function eliminarItem(index) { carrito.splice(index, 1); guardarCarrito(); renderizarCarrito(); actualizarBarraCarrito(); }

function shippingInfo(municipality, subtotal, delivery = 'Mensajería') {
  if (delivery === 'Recoger en el local') return { label: 'Recogida en el local — sin envío', cost: 0, total: subtotal, adjustable: false };
  if (municipality === 'Habana Vieja') {
    const cost = subtotal >= 1000 ? 0 : 50;
    return { label: cost === 0 ? 'Gratis' : money(cost), cost, total: subtotal + cost, adjustable: false };
  }
  return { label: 'A coordinar con agencia externa', cost: null, total: null, adjustable: true };
}
function selectedDelivery() {
  return document.querySelector('input[name="checkout-delivery"]:checked')?.value || 'Mensajería';
}
function updateDeliveryFields() {
  const pickup = selectedDelivery() === 'Recoger en el local';
  $('delivery-address-fields').hidden = pickup;
  $('checkout-municipality').required = !pickup;
  $('checkout-address').required = !pickup;
  updateCheckoutShipping();
}
function renderCheckoutSummary() {
  const list = $('checkout-items'); list.replaceChildren();
  carrito.forEach((item) => {
    const line = document.createElement('p'); line.className = 'checkout-item-line';
    line.textContent = `${item.nombre} × ${item.cantidad} — ${money(item.precio * item.cantidad)}`; list.append(line);
  });
  $('checkout-subtotal').textContent = money(cartTotals().subtotal);
  updateCheckoutShipping();
}
function updateCheckoutShipping() {
  const delivery = selectedDelivery();
  const municipality = $('checkout-municipality').value;
  const info = shippingInfo(municipality, cartTotals().subtotal, delivery);
  $('checkout-shipping').textContent = delivery === 'Recoger en el local' ? 'No aplica' : municipality ? info.label : 'Se coordina según el municipio';
  $('checkout-total').textContent = delivery === 'Recoger en el local' ? money(cartTotals().subtotal) : !municipality ? 'Subtotal + envío por confirmar' : info.adjustable ? 'Subtotal + envío por confirmar' : money(info.total);
}
function openCheckout() {
  if (!carrito.length) { alert('Tu pedido está vacío.'); return; }
  renderCheckoutSummary(); $('checkout-error').hidden = true;
  $('checkout-modal').classList.remove('hidden');
  cerrarModalCarrito();
  updateDeliveryFields();
}
$('btn-enviar-wa')?.addEventListener('click', openCheckout);
$('checkout-close')?.addEventListener('click', () => $('checkout-modal').classList.add('hidden'));
$('checkout-modal')?.addEventListener('click', (e) => { if (e.target.id === 'checkout-modal') $('checkout-modal').classList.add('hidden'); });
$('checkout-municipality')?.addEventListener('change', updateCheckoutShipping);
document.querySelectorAll('input[name="checkout-delivery"]').forEach((radio) => radio.addEventListener('change', updateDeliveryFields));
function construirMensajePedido(details) {
  const subtotal = cartTotals().subtotal;
  const shipping = shippingInfo(details.municipality, subtotal, details.delivery);
  let msg = 'Hola La Cuevita, quiero confirmar este pedido:\n\n';
  carrito.forEach((item, i) => { msg += `${i + 1}. ${item.nombre} × ${item.cantidad} — ${money(item.precio * item.cantidad)}\n`; });
  msg += `\nSubtotal: ${money(subtotal)}\n`;
  if (details.delivery === 'Recoger en el local') {
    msg += 'Entrega: Recoger en el local\nEnvío: No aplica\n';
    msg += `Total: ${money(subtotal)}\n\nLa Cuevita coordinará contigo los detalles para recoger el pedido.\n`;
  } else {
    msg += `Entrega: Mensajería\nMunicipio: ${details.municipality}\nDirección: ${details.address}\nEnvío: ${shipping.label}\nTotal: ${shipping.adjustable ? 'Subtotal + envío por confirmar' : money(shipping.total)}\n`;
  }
  msg += `\nNombre: ${details.name}\nTeléfono: ${details.phone}`;
  return msg;
}
$('checkout-confirm')?.addEventListener('click', () => {
  const name = $('checkout-name').value.trim();
  const phone = $('checkout-phone').value.trim();
  const delivery = selectedDelivery();
  const municipality = delivery === 'Mensajería' ? $('checkout-municipality').value : '';
  const address = delivery === 'Mensajería' ? $('checkout-address').value.trim() : '';
  const error = $('checkout-error');
  if (!name || !phone || (delivery === 'Mensajería' && (!municipality || !address))) {
    error.textContent = 'Completa tu nombre y teléfono. Si elegiste mensajería, indica también el municipio y la dirección.';
    error.hidden = false; return;
  }
  const message = encodeURIComponent(construirMensajePedido({ name, phone, municipality, address, delivery }));
  window.open(`https://wa.me/${WHATSAPP_NUM}?text=${message}`, '_blank', 'noopener,noreferrer');
});
$('btn-enviar-sms')?.addEventListener('click', () => {
  if (!carrito.length) { alert('Tu pedido está vacío.'); return; }
  const lines = carrito.map((x) => `${x.nombre} × ${x.cantidad} — ${money(x.precio * x.cantidad)}`).join('\n');
  window.location.href = `sms:${SMS_NUM}?body=${encodeURIComponent(`Pedido La Cuevita\n${lines}\nTotal: ${money(cartTotals().subtotal)}`)}`;
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  ['checkout-modal', 'cart-modal', 'producto-modal'].forEach((id) => $(id)?.classList.add('hidden'));
});

cargarCatalogo();
actualizarBarraCarrito();
