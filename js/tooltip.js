// Tooltips for the elements that have a data-tip attribute.
//
// The ones of the browser (title) take about a second to show, do not follow the
// theme and do not appear with the keyboard.

const DELAY = 300;
const GAP = 8;       // between the element and the tooltip
const MARGIN = 6;    // to the edges of the popup

export function setupTooltips() {
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.setAttribute('aria-hidden', 'true'); // the elements have their own label
  tip.hidden = true;
  document.body.append(tip);

  let target = null;
  let timer = 0;
  let hiddenAt = 0;

  function hide() {
    clearTimeout(timer);
    if (!tip.hidden) hiddenAt = performance.now();
    tip.hidden = true;
    target = null;
  }

  function show() {
    if (!target?.isConnected || !target.dataset.tip) return;
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const box = target.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const above = box.top - GAP - height >= MARGIN;
    const center = box.left + box.width / 2;
    const left = Math.max(MARGIN, Math.min(center - width / 2, window.innerWidth - MARGIN - width));
    tip.classList.toggle('below', !above);
    tip.style.top = `${above ? box.top - GAP - height : box.bottom + GAP}px`;
    tip.style.left = `${left}px`;
    // The arrow points to the element even when the tooltip had to be moved
    tip.style.setProperty('--arrow', `${center - left}px`);
  }

  function aim(element, delay) {
    if (element === target) return;
    // Going from one element to the next one changes the text at once
    const recent = !tip.hidden || performance.now() - hiddenAt < 150;
    hide();
    // Not while its own menu is open
    if (!element || element.getAttribute('aria-expanded') === 'true') return;
    target = element;
    if (recent || !delay) show();
    else timer = setTimeout(show, delay);
  }

  const find = (event) => event.target.closest?.('[data-tip]') || null;

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'touch') aim(find(event), DELAY);
  });
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('focusin', (event) => {
    const element = find(event);
    if (element?.matches(':focus-visible')) aim(element, DELAY);
  });
  document.addEventListener('focusout', hide);
  for (const name of ['pointerdown', 'keydown', 'scroll']) {
    document.addEventListener(name, hide, { capture: true, passive: true });
  }
}
