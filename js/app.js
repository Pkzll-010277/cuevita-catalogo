// =====================================================
// LA CUEVITA - APP PRINCIPAL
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

// ===== CSV PARSER =====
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

// ===== RESPALDO =====
const PRODUCTOS_RESPALDO = [
  {
    id: '1', categoria: 'Alimentos y conservas', nombre: 'Pasta de tomate',
    precio: '350', imagen_url: '', descripcion: 'Paquete',
    estado: 'pocas', destacado: 'NO'
  }
];

// ===== ESTADO =====
let productos = [];
let categoriaActiva = 'todas';
let textoBusqueda = '';
const CSV_URL = 'data/catalogo.csv';
const WHATSAPP_NUM = '5356382909';

// ===== CARGAR =====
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
    productos = PRODUCTOS_RESPALDO;
  }

  productos.sort((a, b) => {
    const da = (a.destacado || '').toUpperCase() === 'SI' ? 1 : 0;
    const db = (b.destacado || '').toUpperCase() === 'SI' ? 1 : 0;
    return db - da;
  });

  if (loading) loading.style.display = 'none';
  renderizarCategorias();
  renderizarProductos();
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

  if (categoriaActiva !== 'todas') {
    lista = lista.filter(p => p.categoria === categoriaActiva);
  }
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
      <div class="producto ${agotado ? 'agotado' : ''}" style="animation-delay:${Math.min(idx * 0.04, 0.4)}s" data-nombre="${p.nombre}">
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

  // Agregar click a cada tarjeta para abrir el modal
  cont.querySelectorAll('.producto').forEach(el => {
    el.addEventListener('click', () => {
      const nombre = el.getAttribute('data-nombre');
      const p = lista.find(x => x.nombre === nombre);
      if (p) abrirModal(p);
    });
  });
}


// ===== MODAL DE DETALLE =====
function abrirModal(p) {
  const modal = document.getElementById('producto-modal');
  if (!modal) return;

  const img = document.getElementById('detalle-img');
  const nombre = document.getElementById('detalle-nombre');
  const precio = document.getElementById('detalle-precio');
  const desc = document.getElementById('detalle-desc');
  const estado = document.getElementById('detalle-estado');
  const wa = document.getElementById('detalle-wa');

  if (!img || !nombre || !precio || !desc || !estado || !wa) return;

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

  const msg = encodeURIComponent(
    `Hola, quiero información sobre: ${p.nombre} ($${p.precio})`
  );

  wa.href = `https://wa.me/${WHATSAPP_NUM}?text=${msg}`;
  modal.classList.remove('hidden');
}

// Eventos del modal: solo si existe en el HTML
const modal = document.getElementById('producto-modal');
const modalClose = document.getElementById('modal-close');

if (modalClose && modal) {
  modalClose.onclick = () => modal.classList.add('hidden');
}

if (modal) {
  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.classList.add('hidden');
    }
  });
}

// ===== BARRA SUPERIOR =====
const btnTop = document.getElementById('btn-top');

if (btnTop) {
  btnTop.onclick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
}

// ===== INIT =====
cargarCatalogo();
inicializarBuscador();
