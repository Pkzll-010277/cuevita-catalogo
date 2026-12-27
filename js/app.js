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

// ===== CSV PARSER (simple) =====
function parseCSV(text) {
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.trim());
  return lines.slice(1).map(line => {
    const values = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
    const obj = {};
    headers.forEach((h, i) => obj[h] = values[i] || '');
    return obj;
  });
}

// ===== CATÁLOGO =====
let productos = [];
let categoriaActiva = 'todas';

async function cargarCatalogo() {
  try {
    const res = await fetch('/cuevita-catalogo/data/catalogo.csv');
    const text = await res.text();
    productos = parseCSV(text);
    renderizarCategorias();
    renderizarProductos();
  } catch (e) {
    // Fallback offline: intentar desde caché
    const cache = await caches.open('cuevita-v1');
    const cached = await cache.match('/cuevita-catalogo/data/catalogo.csv');
    if (cached) {
      const text = await cached.text();
      productos = parseCSV(text);
      renderizarCategorias();
      renderizarProductos();
    }
  }
}

function renderizarCategorias() {
  const cats = ['todas', ...new Set(productos.map(p => p.categoria))];
  const nav = document.getElementById('categorias-nav');
  nav.innerHTML = cats.map(c =>
    `<button onclick="filtrar('${c}')" class="${c === categoriaActiva ? 'activa' : ''}">${c}</button>`
  ).join('');
}

function filtrar(cat) {
  categoriaActiva = cat;
  renderizarCategorias();
  renderizarProductos();
}

function renderizarProductos() {
  const lista = categoriaActiva === 'todas'
    ? productos
    : productos.filter(p => p.categoria === categoriaActiva);

  document.getElementById('catalogo').innerHTML = lista.map(p => `
    <div class="producto ${p.agotado === 'si' ? 'agotado' : ''}">
      <img src="${p.imagen_url}" alt="${p.nombre}" loading="lazy">
      <h3>${p.nombre}</h3>
      <p class="precio">$${p.precio}</p>
      ${p.agotado === 'si' ? '<p class="agotado-label">Agotado</p>' : '<p class="disponible">Disponible</p>'}
    </div>
  `).join('');
}

// ===== CLIMA (OpenWeatherMap) =====
const OWM_KEY = 'TU_OPENWEATHER_API_KEY';
const CIUDAD = 'Havana';

async function cargarClima() {
  try {
    const res = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?q=${CIUDAD}&appid=${OWM_KEY}&units=metric`
    );
    const data = await res.json();
    const temp = Math.round(data.main.temp);
    const main = data.weather[0].main;

    document.getElementById('weather-temp').textContent = `${temp}°C`;
    const iconMap = {
      Clear: '☀️', Clouds: '☁️', Rain: '🌧️',
      Drizzle: '🌦️', Thunderstorm: '⛈️', Snow: '❄️'
    };
    document.getElementById('weather-icon').textContent = iconMap[main] || '🌤️';

    // Cachear para offline
    localStorage.setItem('clima', JSON.stringify({ temp, main, ts: Date.now() }));
  } catch (e) {
    const cached = JSON.parse(localStorage.getItem('clima') || 'null');
    if (cached) {
      document.getElementById('weather-temp').textContent = `${cached.temp}°C`;
    }
  }
}

// ===== INIT =====
cargarCatalogo();
cargarClima();
setInterval(cargarClima, 30 * 60 * 1000); // cada 30 min