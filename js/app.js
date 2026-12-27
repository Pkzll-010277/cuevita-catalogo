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

// ===== CSV PARSER ROBUSTO =====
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

// ===== CARGAR =====
async function cargarCatalogo() {
  let texto = null;

  try {
    const res = await fetch(CSV_URL, { cache: 'no-store' });
    if (res.ok) texto = await res.text();
  } catch (e) {}

  if (!texto && 'caches' in window) {
    try {
      const cache = await caches.open('cuevita-catalogo-v1');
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

  cont.innerHTML = lista.map(p => {
    const estado = (p.estado || p.stock || '').toLowerCase();
    const agotado = (p.agotado || '').toLowerCase() === 'si' || estado === 'agotado';
    const pocas = estado === 'pocas';
    const destacado = (p.destacado || '').toUpperCase() === 'SI';
    const img = p.imagen_url || p.imagen || '';

    return `
      <div class="producto ${agotado ? 'agotado' : ''}">
        <div class="img-wrap">
          ${img
            ? `<img src="${img}" alt="${p.nombre}" loading="lazy"
                    onerror="this.style.display='none'; this.parentElement.classList.add('sin-img'); this.parentElement.innerHTML='<div class=\\'sin-img-fallback\\'>${(p.nombre || '?').charAt(0).toUpperCase()}</div>'">`
            : `<div class="sin-img-fallback">${(p.nombre || '?').charAt(0).toUpperCase()}</div>`
          }
        </div>
        <h3>${destacado ? '⭐ ' : ''}${p.nombre || 'Sin nombre'}</h3>
        <p class="precio">$${p.precio || '0'}</p>
        ${p.descripcion ? `<p class="desc">${p.descripcion}</p>` : ''}
        ${agotado
          ? '<p class="agotado-label">Agotado</p>'
          : pocas
            ? '<p class="pocas-label">¡Últimas unidades!</p>'
            : '<p class="disponible">Disponible</p>'}
      </div>
    `;
  }).join('');
}

// ===== INIT =====
cargarCatalogo();
inicializarBuscador();
