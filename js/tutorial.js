// LA CUEVITA — Tutorial interactivo «¿Cómo comprar?»
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const TUTORIAL_SEEN_KEY = 'cuevita_tutorial_visto_v1';

  const PASOS = [
    {
      titulo: 'Buscar productos',
      texto: 'Usa el buscador o las categorías para encontrar lo que necesitas. También puedes ver las promociones destacadas.',
      img: 'img/tutorial/01-buscar.webp'
    },
    {
      titulo: 'Ver un producto',
      texto: 'Toca un producto para ver sus fotografías, el precio y si está disponible.',
      img: 'img/tutorial/02-producto.webp'
    },
    {
      titulo: 'Añadir al pedido',
      texto: 'Elige la cantidad con los botones − y + y pulsa «Agregar al pedido».',
      img: 'img/tutorial/03-carrito.webp'
    },
    {
      titulo: 'Revisar el pedido',
      texto: 'En «Ver pedido» puedes comprobar los productos, las cantidades y el total.',
      img: 'img/tutorial/04-revisar.webp'
    },
    {
      titulo: 'Completar tus datos',
      texto: 'Escribe tu nombre y teléfono. Si eliges mensajería, indica municipio y dirección.',
      img: 'img/tutorial/05-datos.webp'
    },
    {
      titulo: 'Elegir la entrega',
      texto: 'Puedes recibir por mensajería o recoger en el local. El coste de envío se coordina según el municipio.',
      img: 'img/tutorial/06-entrega.webp'
    },
    {
      titulo: 'Enviar el pedido',
      texto: 'Al confirmar se abre WhatsApp con el resumen. La Cuevita te responderá para coordinar la entrega.',
      img: 'img/tutorial/07-enviar.webp'
    },
    {
      titulo: 'Si no tienes internet',
      texto: 'Puedes ver el catálogo guardado y preparar tu pedido. Para enviarlo necesitas conexión. Si el catálogo es antiguo, las existencias aparecen como «Pendiente de confirmar».',
      img: 'img/tutorial/08-offline.webp'
    }
  ];

  let idx = 0;
  const modal = $('tutorial-modal');
  if (!modal) return;

  function render() {
    const paso = PASOS[idx];
    const step = $('tutorial-step');
    if (!step) return;
    step.replaceChildren();

    const h = document.createElement('h2');
    h.id = 'tutorial-title';
    h.textContent = paso.titulo;

    const p = document.createElement('p');
    p.textContent = paso.texto;

    step.append(h, p);

    if (paso.img) {
      const img = document.createElement('img');
      img.src = paso.img;
      img.alt = paso.titulo;
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove(), { once: true });
      step.append(img);
    }

    const progressText = $('tutorial-progress-text');
    const progressFill = $('tutorial-progress-fill');
    if (progressText) progressText.textContent = `Paso ${idx + 1} de ${PASOS.length}`;
    if (progressFill) progressFill.style.width = `${((idx + 1) / PASOS.length) * 100}%`;

    const prev = $('tutorial-prev');
    const next = $('tutorial-next');
    if (prev) prev.disabled = idx === 0;
    if (next) next.textContent = idx === PASOS.length - 1 ? 'Terminar' : 'Siguiente →';
  }

  function abrir() {
    idx = 0;
    render();
    modal.classList.remove('hidden');
  }

  function cerrar() {
    modal.classList.add('hidden');
    try { localStorage.setItem(TUTORIAL_SEEN_KEY, '1'); } catch (_) {}
  }

  $('tutorial-prev')?.addEventListener('click', () => {
    if (idx > 0) { idx--; render(); }
  });
  $('tutorial-next')?.addEventListener('click', () => {
    if (idx < PASOS.length - 1) { idx++; render(); }
    else cerrar();
  });
  $('tutorial-close')?.addEventListener('click', cerrar);
  $('tutorial-exit')?.addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });

  $('tutorial-fab')?.addEventListener('click', abrir);
  $('cuevitaTutorialBtn')?.addEventListener('click', () => {
    document.getElementById('cuevitaCloseBtn')?.click();
    abrir();
  });

  // Primera visita: abrir automáticamente una sola vez
  try {
    if (!localStorage.getItem(TUTORIAL_SEEN_KEY)) {
      setTimeout(abrir, 900);
    }
  } catch (_) {}
})();