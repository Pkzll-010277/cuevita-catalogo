const TUTORIAL_KEY = 'tutorial_visto';

const PASOS = [
  {
    avatar: 'icons/icon-192.png',
    captura: 'icons/icon-512.png',
    texto: 'Bienvenido a La Cuevita. Aquí ves los productos disponibles.'
  },
  {
    avatar: 'icons/icon-192.png',
    captura: 'icons/icon-512.png',
    texto: 'Toca una categoría o busca para filtrar lo que necesitas.'
  },
  {
    avatar: 'icons/icon-192.png',
    captura: 'icons/icon-512.png',
    texto: 'Toca un producto, elige la cantidad y agrégalo al pedido.'
  },
  {
    avatar: 'icons/icon-192.png',
    captura: 'icons/icon-512.png',
    texto: 'Envía tu pedido por WhatsApp o SMS. ¡Funciona sin internet!'
  }
];

let pasoActual = 0;

function mostrarTutorial() {
  if (localStorage.getItem(TUTORIAL_KEY)) return;
  const modal = document.getElementById('tutorial-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  renderizarPaso();
}

function renderizarPaso() {
  const p = PASOS[pasoActual];
  const avatar = document.getElementById('tutorial-avatar');
  const captura = document.getElementById('tutorial-captura');
  const texto = document.getElementById('tutorial-texto');
  if (avatar) avatar.src = p.avatar;
  if (captura) captura.src = p.captura;
  if (texto) texto.textContent = p.texto;
}

const btnNext = document.getElementById('tutorial-next');
if (btnNext) {
  btnNext.onclick = () => {
    pasoActual++;
    if (pasoActual >= PASOS.length) {
      const modal = document.getElementById('tutorial-modal');
      if (modal) modal.classList.add('hidden');
      localStorage.setItem(TUTORIAL_KEY, '1');
    } else {
      renderizarPaso();
    }
  };
}

const btnSkip = document.getElementById('tutorial-skip');
if (btnSkip) {
  btnSkip.onclick = () => {
    const modal = document.getElementById('tutorial-modal');
    if (modal) modal.classList.add('hidden');
    localStorage.setItem(TUTORIAL_KEY, '1');
  };
}

mostrarTutorial();
