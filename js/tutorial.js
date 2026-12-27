const TUTORIAL_KEY = 'tutorial_visto';

const PASOS = [
  {
    avatar: 'icons/avatar1.png',
    captura: 'icons/paso1.png',
    texto: 'Bienvenido a La Cuevita. Aquí ves los productos disponibles.'
  },
  {
    avatar: 'icons/avatar2.png',
    captura: 'icons/paso2.png',
    texto: 'Toca una categoría para filtrar lo que buscas.'
  },
  {
    avatar: 'icons/avatar3.png',
    captura: 'icons/paso3.png',
    texto: 'Cambia el modo de pantalla según la luz del sol.'
  }
];

let pasoActual = 0;

function mostrarTutorial() {
  if (localStorage.getItem(TUTORIAL_KEY)) return;
  const modal = document.getElementById('tutorial-modal');
  modal.classList.remove('hidden');
  renderizarPaso();
}

function renderizarPaso() {
  const p = PASOS[pasoActual];
  document.getElementById('tutorial-avatar').src = p.avatar;
  document.getElementById('tutorial-captura').src = p.captura;
  document.getElementById('tutorial-texto').textContent = p.texto;
}

document.getElementById('tutorial-next').onclick = () => {
  pasoActual++;
  if (pasoActual >= PASOS.length) {
    document.getElementById('tutorial-modal').classList.add('hidden');
    localStorage.setItem(TUTORIAL_KEY, '1');
  } else {
    renderizarPaso();
  }
};

document.getElementById('tutorial-skip').onclick = () => {
  document.getElementById('tutorial-modal').classList.add('hidden');
  localStorage.setItem(TUTORIAL_KEY, '1');
};

mostrarTutorial();