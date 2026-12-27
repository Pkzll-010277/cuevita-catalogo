// =====================================================
// LA CUEVITA - TIENDA PWA
// =====================================================

// ===== TEMAS =====
const body = document.body;
const savedTheme = localStorage.getItem('tema') || 'claro';
if (savedTheme === 'oscuro') body.classList.add('dark');
if (savedTheme === 'sol') body.classList.add('sun');

document.getElementById('btn-claro').onclick = () => {
  body.classList.remove('dark', 'sun');
  localStorage.setItem('tema', 'claro');
};
document.getElementById('btn-oscuro').onclick = () => {
  body.classList.remove('sun');
  body.classList.add('dark');
  localStorage.setItem('tema', 'oscuro');
};
document.getElementById('btn-sol').onclick = () => {
  body.classList.remove('dark');
  body.classList.add('sun');
  localStorage.setItem('tema', 'sol');
};

// ===== CONFIG =====
const CSV_URL = 'data/catalogo.csv';
const WHATSAPP_NUM = '5356382909';
const SMS_NUM = '+5356382909';
const CACHE_CART_KEY = 'carrito_cuevita';

// ===== PARSER CSV =====
function parseCSV(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else {
      if (c === '"') inQuotes = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  if (rows.length === 0) return [];
  const headers = rows[0].map(h => h.trim().toLowerCase());
  return rows.slice(1)
    .filter(r => r.some(c => c.trim() !== ''))
    .map(r => {
      const obj = {};
      headers.forEach((h, i) => obj[h] = (r[i] || '').trim());
      return obj;
    });
}

// ===== ESTADO =====
let productos = [];
let categoriaActiva = 'todas';
let textoBusqueda = '';
let carrito = [];

// Cargar carrito guardado
try {
  carrito = JSON.parse(localStorage.getItem(CACHE_CART_KEY) || '[]');
} catch (e) { carrito = []; }

// ===== CARGAR CATÁLOGO =====
async function cargarCatalogo() {
  const loading = document.getElementById('loading');
  let texto = null;

  try {
    const res = await fetch(CSV_URL, { cache: 'no-store' });
    if (res.ok) texto = await res.text();
  } catch (e) {}

  if (!texto && 'caches' in window) {
    try {
      const cache = await caches.open('cuevita-catalogo-v3');
      const cached = await cache.match(CSV_URL);
      if (cached) texto = await cached.text();
    } catch (e) {}
  }

  if (!texto) texto = localStorage.getItem('catalogo_csv');

  if (texto) {
    try {
      productos = parseCSV(texto);
      localStorage.setItem('catalogo_csv', texto);
    } catch (e) { productos = []; }
  }

  if (!productos || productos.length === 0) {
    productos = [{ id:'1', categoria:'Alimentos', nombre:'Producto de ejemplo', precio:'100', imagen_url:'', descripcion:'', agotado:'no', stock:'disponible', destacado:'NO' }];
  }

  productos.sort((a, b) => {
    const da = (a.destacado || '').toUpperCase() === 'SI' ? 1 : 0;
    const db = (b.destacado || '').toUpperCase() === 'SI' ? 1 : 0;
    return db - da;
  });

  if (loading) loading.style.display = 'none';
  renderizarCategorias();
  renderizarProductos();
  actualizarBarraCarrito();
}

// ===== CATEGORÍAS =====
function renderizarCategorias() {
  const cats = ['todas', ...new Set(productos.map(p => p.categoria).filter(Boolean))];
  const nav = document.getElementById('categorias-nav');
  if (!nav) return;
  nav.innerHTML = cats.map(c => `
    <button onclick="filtrar('${c.replace(/'/g, "\\'")}')"
            class="${c === categoriaActiva ? 'activa' : ''}">
      ${c}
    </button>
  `).join('');
}

function filtrar(cat) {
  categoriaActiva = cat;
  renderizarCategorias();
  renderizarProductos();
}

// ===== BUSCADOR =====
function inicializarBuscador() {
  const input = document.getElementById('buscador');
  if (!input) return;
  input.addEventListener('input', e => {
    textoBusqueda = e.target.value.trim().toLowerCase();
    renderizarProductos();
  });
}

// ===== PRODUCTOS =====
function renderizarProductos() {
  let lista = productos;
  if (categoriaActiva !== 'todas') lista = lista.filter(p => p.categoria === categoriaActiva);
  if (textoBusqueda) {
    lista = lista.filter(p =>
      (p.nombre || '').toLowerCase().includes(textoBusqueda) ||
      (p.descripcion || '').toLowerCase().includes(textoBusqueda)
    );
  }

  const cont = document.getElementById('catalogo');
  if (!cont) return;

  if (lista.length === 0) {
    cont.innerHTML = '<p style="padding:16px">No hay productos que coincidan.</p>';
    return;
  }

  cont.innerHTML = lista.map((p, idx) => {
    const estado = (p.estado || p.stock || '').toLowerCase();
    const agotado = (p.agotado || '').toLowerCase() === 'si' || estado === 'agotado';
    const pocas = estado === 'pocas';
    const destacado = (p.destacado || '').toUpperCase() === 'SI';
    const img = p.imagen_url || p.imagen || '';

    let estadoLabel = 'Disponible';
    let estadoClass = 'disponible';
    if (agotado) { estadoLabel = 'Agotado'; estadoClass = 'agotado'; }
    else if (pocas) { estadoLabel = '¡Últimas unidades!'; estadoClass = 'pocas'; }

    return `
      <div class="producto ${agotado ? 'agotado' : ''}" style="animation-delay:${Math.min(idx*0.04,0.4)}s" data-id="${p.id}">
        ${destacado ? '<span class="badge-destacado">⭐ Destacado</span>' : ''}
        <div class="img-wrap">
          ${img
            ? `<img src="${img}" alt="${p.nombre}" loading="lazy"
                    onerror="this.style.display='none'; this.parentElement.classList.add('sin-img'); this.parentElement.innerHTML='<div class=\\'sin-img-fallback\\'>${(p.nombre || '?').charAt(0).toUpperCase()}</div>'">`
            : `<div class="sin-img-fallback">${(p.nombre || '?').charAt(0).toUpperCase()}</div>`
          }
        </div>
        <h3>${p.nombre || 'Sin nombre'}</h3>
        <p class="desc">${p.descripcion || ''}</p>
        <p class="precio">$${p.precio || '0'}</p>
        <span class="estado-pill ${estadoClass}">${estadoLabel}</span>
      </div>
    `;
  }).join('');

  cont.querySelectorAll('.producto').forEach(el => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-id');
      const p = lista.find(x => String(x.id) === String(id));
      if (p) abrirModalProducto(p);
    });
  });
}

// ===== MODAL PRODUCTO =====
let productoActual = null;
let qtySeleccionada = 1;

function abrirModalProducto(p) {
  productoActual = p;
  qtySeleccionada = 1;

  const modal = document.getElementById('producto-modal');
  const img = document.getElementById('detalle-img');
  const nombre = document.getElementById('detalle-nombre');
  const precio = document.getElementById('detalle-precio');
  const desc = document.getElementById('detalle-desc');
  const estado = document.getElementById('detalle-estado');

  const imgUrl = p.imagen_url || p.imagen || '';
  if (imgUrl) {
    img.src = imgUrl;
    img.style.display = 'block';
    img.onerror = () => { img.style.display = 'none'; };
  } else {
    img.style.display = 'none';
  }

  nombre.textContent = p.nombre || 'Sin nombre';
  precio.textContent = `$${p.precio || '0'}`;
  desc.textContent = p.descripcion || '';
  desc.style.display = p.descripcion ? 'block' : 'none';

  const estadoReal = (p.estado || p.stock || '').toLowerCase();
  const agotado = (p.agotado || '').toLowerCase() === 'si' || estadoReal === 'agotado';
  const pocas = estadoReal === 'pocas';

  if (agotado) {
    estado.textContent = 'Agotado';
    estado.className = 'detalle-estado estado-pill agotado';
  } else if (pocas) {
    estado.textContent = '¡Últimas unidades!';
    estado.className = 'detalle-estado estado-pill pocas';
  } else {
    estado.textContent = 'Disponible';
    estado.className = 'detalle-estado estado-pill disponible';
  }

  document.getElementById('qty-input').value = 1;
  modal.classList.remove('hidden');
}

function cerrarModalProducto() {
  document.getElementById('producto-modal').classList.add('hidden');
  productoActual = null;
}

document.getElementById('modal-close').onclick = cerrarModalProducto;
document.getElementById('producto-modal').addEventListener('click', e => {
  if (e.target.id === 'producto-modal') cerrarModalProducto();
});

// ===== CANTIDAD EN MODAL =====
document.getElementById('qty-minus').onclick = () => {
  const input = document.getElementById('qty-input');
  let v = parseInt(input.value || '1', 10);
  if (v > 1) v--;
  input.value = v;
  qtySeleccionada = v;
};
document.getElementById('qty-plus').onclick = () => {
  const input = document.getElementById('qty-input');
  let v = parseInt(input.value || '1', 10);
  v++;
  input.value = v;
  qtySeleccionada = v;
};
document.getElementById('qty-input').addEventListener('input', e => {
  let v = parseInt(e.target.value || '1', 10);
  if (isNaN(v) || v < 1) v = 1;
  qtySeleccionada = v;
});

// ===== AGREGAR AL CARRITO =====
document.getElementById('btn-add-cart').onclick = () => {
  if (!productoActual) return;
  const qty = Math.max(1, parseInt(document.getElementById('qty-input').value || '1', 10));
  agregarAlCarrito(productoActual, qty);
  cerrarModalProducto();
  abrirModalCarrito();
};

function agregarAlCarrito(p, qty) {
  const idx = carrito.findIndex(x => String(x.id) === String(p.id));
  if (idx >= 0) {
    carrito[idx].cantidad += qty;
  } else {
    carrito.push({
      id: p.id,
      nombre: p.nombre,
      precio: parseFloat(p.precio) || 0,
      descripcion: p.descripcion || '',
      cantidad: qty
    });
  }
  guardarCarrito();
  actualizarBarraCarrito();
}

function guardarCarrito() {
  localStorage.setItem(CACHE_CART_KEY, JSON.stringify(carrito));
}

// ===== BARRA CARRITO =====
function actualizarBarraCarrito() {
  const bar = document.getElementById('cart-bar');
  const count = document.getElementById('cart-count');
  const total = document.getElementById('cart-total');

  const totalItems = carrito.reduce((s, x) => s + x.cantidad, 0);
  const totalPrecio = carrito.reduce((s, x) => s + (x.precio * x.cantidad), 0);

  if (totalItems > 0) {
    bar.classList.remove('hidden');
    count.textContent = totalItems;
    total.textContent = `$${totalPrecio}`;
  } else {
    bar.classList.add('hidden');
  }
}

document.getElementById('btn-ver-carrito').onclick = abrirModalCarrito;

// ===== MODAL CARRITO =====
function abrirModalCarrito() {
  renderizarCarrito();
  document.getElementById('cart-modal').classList.remove('hidden');
}
function cerrarModalCarrito() {
  document.getElementById('cart-modal').classList.add('hidden');
}
document.getElementById('cart-close').onclick = cerrarModalCarrito;
document.getElementById('cart-modal').addEventListener('click', e => {
  if (e.target.id === 'cart-modal') cerrarModalCarrito();
});

function renderizarCarrito() {
  const cont = document.getElementById('cart-items');
  const totalEl = document.getElementById('cart-modal-total');

  if (carrito.length === 0) {
    cont.innerHTML = '<p style="text-align:center;color:var(--text-muted)">Tu pedido está vacío.</p>';
    totalEl.textContent = '$0';
    return;
  }

  let total = 0;
  cont.innerHTML = carrito.map((item, i) => {
    const sub = item.precio * item.cantidad;
    total += sub;
    return `
      <div class="cart-item">
        <div class="cart-item-info">
          <strong>${item.nombre}</strong>
          <small>$${item.precio} × ${item.cantidad} = $${sub}</small>
        </div>
        <div class="cart-item-qty">
          <button onclick="cambiarCantidad(${i}, -1)">−</button>
          <span>${item.cantidad}</span>
          <button onclick="cambiarCantidad(${i}, 1)">+</button>
          <button onclick="eliminarItem(${i})" title="Eliminar">🗑️</button>
        </div>
      </div>
    `;
  }).join('');

  totalEl.textContent = `$${total}`;
}

window.cambiarCantidad = (i, delta) => {
  if (!carrito[i]) return;
  carrito[i].cantidad = Math.max(1, carrito[i].cantidad + delta);
  guardarCarrito();
  renderizarCarrito();
  actualizarBarraCarrito();
};

window.eliminarItem = (i) => {
  carrito.splice(i, 1);
  guardarCarrito();
  renderizarCarrito();
  actualizarBarraCarrito();
};

// ===== TEXTO DEL PEDIDO =====
function construirMensajePedido() {
  if (carrito.length === 0) return '';
  let msg = 'Hola La Cuevita, quiero hacer este pedido:\n\n';
  let total = 0;
  carrito.forEach((item, idx) => {
    const sub = item.precio * item.cantidad;
    total += sub;
    msg += `${idx + 1}. ${item.nombre} x ${item.cantidad} — $${sub}\n`;
  });
  msg += `\nTotal: $${total}`;
  return msg;
}

// ===== ENVIAR WHATSAPP =====
document.getElementById('btn-enviar-wa').onclick = () => {
  if (carrito.length === 0) return alert('Tu pedido está vacío.');
  const msg = encodeURIComponent(construirMensajePedido());
  window.open(`https://wa.me/${WHATSAPP_NUM}?text=${msg}`, '_blank');
};

// ===== ENVIAR SMS =====
document.getElementById('btn-enviar-sms').onclick = () => {
  if (carrito.length === 0) return alert('Tu pedido está vacío.');
  const msg = encodeURIComponent(construirMensajePedido());
  window.location.href = `sms:${SMS_NUM}?body=${msg}`;
};

// ===== VACIAR =====
document.getElementById('btn-vaciar').onclick = () => {
  if (!confirm('¿Vaciar todo el pedido?')) return;
  carrito = [];
  guardarCarrito();
  renderizarCarrito();
  actualizarBarraCarrito();
};

// ===== INIT =====
cargarCatalogo();
inicializarBuscador();
actualizarBarraCarrito();
