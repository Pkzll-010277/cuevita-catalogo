// =====================================================
// LA CUEVITA - APP PRINCIPAL
// =====================================================

// ===== TEMAS (claro / oscuro / sol) =====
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

// ===== PARSER CSV ROBUSTO (maneja comillas, comas y BOM) =====
function parseCSV(text) {
  // Quitar BOM si existe
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') { inQuotes = false; }
      else { field += c; }
    } else {
      if (c === '"') { inQuotes = true; }
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') { field += c; }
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

// ===== DATOS DE RESPALDO (si todo falla, algo se ve) =====
const PRODUCTOS_RESPALDO = [
  {
    id: '1',
    categoria: 'Alimentos y conservas',
    nombre: 'Pasta de tomate',
    precio: '350',
    imagen_url: '',
    descripcion: 'Paquete',
    agotado: 'no',
    stock: 'disponible',
    destacado: 'NO'
  },
  {
    id: '2',
    categoria: 'Alimentos y conservas',
    nombre: 'Arroz',
    precio: '700',
    imagen_url: '',
    descripcion: 'Paquete 1 kg',
    agotado: 'no',
    stock: 'disponible',
    destacado: 'SI'
  }
];

// ===== ESTADO GLOBAL =====
let productos = [];
let categoriaActiva = 'todas';
let textoBusqueda = '';

// Ruta relativa: funciona en cualquier subcarpeta de GitHub Pages y en local
const CSV_URL = 'data/catalogo.csv';

// ===== CARGAR CATÁLOGO =====
async function cargarCatalogo() {
  let texto = null;

  // 1) Intentar red
  try {
    const res = await fetch(CSV_URL, { cache: 'no-store' });
    if (res.ok) texto = await res.text();
  } catch (e) {
    console.warn('Sin red para CSV:', e);
  }

  // 2) Fallback: caché del Service Worker
  if (!texto && 'caches' in window) {
    try {
      const cache = await caches.open('cuevita-v1');
      const cached = await cache.match(CSV_URL);
      if (cached) texto = await cached.text();
    } catch (e) { /* sin caché */ }
  }

  // 3) Fallback: localStorage
  if (!texto) {
    texto = localStorage.getItem('catalogo_csv');
  }

  // 4) Parsear
  if (texto) {
    try {
      productos = parseCSV(texto);
      localStorage.setItem('catalogo_csv', texto);
    } catch (e) {
      console.error('Error parseando CSV:', e);
      productos = [];
    }
  }

  // 5) Último recurso: datos embebidos
  if (!productos || productos.length === 0) {
    productos = PRODUCTOS_RESPALDO;
  }

  // Ordenar: destacados primero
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

    return `
      <div class="producto ${agotado ? 'agotado' : ''}">
        <div class="img-wrap">
          ${p.imagen_url
            ? `<img src="${p.imagen_url}" alt="${p.nombre}" loading="lazy"
                    onerror="this.style.display='none'; this.parentElement.classList.add('sin-img')">`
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

// ===== CLIMA (OpenWeatherMap) =====
const OWM_KEY = 'TU_OPENWEATHER_API_KEY';
const CIUDAD = 'Havana';

async function cargarClima() {
  const tempEl = document.getElementById('weather-temp');
  const iconEl = document.getElementById('weather-icon');

  try {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${CIUDAD}&appid=${OWM_KEY}&units=metric&lang=es`
    );
    if (!res.ok) throw new Error('clima no disponible');
    const data = await res.json();
    const temp = Math.round(data.main.temp);
    const main = data.weather[0].main;

    if (tempEl) tempEl.textContent = `${temp}°C`;
    if (iconEl) {
      const iconMap = {
        Clear: '☀️', Clouds: '☁️', Rain: '🌧️',
        Drizzle: '🌦️', Thunderstorm: '⛈️', Snow: '❄️',
        Mist: '🌫️', Fog: '🌫️', Haze: '🌫️'
      };
      iconEl.textContent = iconMap[main] || '🌤️';
    }

    localStorage.setItem('clima', JSON.stringify({ temp, main, ts: Date.now() }));
  } catch (e) {
    const cached = JSON.parse(localStorage.getItem('clima') || 'null');
    if (cached) {
      if (tempEl) tempEl.textContent = `${cached.temp}°C`;
      if (iconEl) {
        const iconMap = {
          Clear: '☀️', Clouds: '☁️', Rain: '🌧️',
          Drizzle: '🌦️', Thunderstorm: '⛈️', Snow: '❄️'
        };
        iconEl.textContent = iconMap[cached.main] || '🌤️';
      }
    } else {
      if (tempEl) tempEl.textContent = '--°C';
    }
  }
}

// ===== HERO (banner) =====
async function cargarHero() {
  const heroImg = document.getElementById('hero-img');
  const heroTexto = document.getElementById('hero-texto');
  if (!heroImg) return;

  // Intentar leer un archivo opcional data/hero.json
  try {
    const res = await fetch('data/hero.json', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data.imagen) {
        heroImg.src = data.imagen;
        heroImg.style.display = 'block';
      } else {
        heroImg.style.display = 'none';
      }
      if (heroTexto && data.texto) heroTexto.textContent = data.texto;
      return;
    }
  } catch (e) { /* no existe hero.json, ok */ }

  // Si no hay hero.json, ocultar la imagen para no mostrar icono roto
  heroImg.style.display = 'none';
}

// ===== INIT =====
cargarCatalogo();
cargarClima();
cargarHero();
inicializarBuscador();
setInterval(cargarClima, 30 * 60 * 1000);