// Small DOM helpers shared by the views.

export const $ = (id) => document.getElementById(id);

// Create an element: el('div', { class: 'a', title: 'b' }, child, 'text')
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

// An icon from the SVG sprite in popup.html
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'btn-icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

// Show an element of the title bar, sliding from right to left.  Only its
// clipping is animated, so it can be typed into right away.
export function slideOpen(node) {
  if (!node.hidden) return;
  node.hidden = false;
  if (calm.matches) return;
  node.animate(
    [{ clipPath: 'inset(-3px -3px -3px 100%)', opacity: .3 }, { clipPath: 'inset(-3px)', opacity: 1 }],
    { duration: 180, easing: 'ease-out' }
  );
}

export function slideClose(node) {
  if (node.hidden) return Promise.resolve();
  if (calm.matches) {
    node.hidden = true;
    return Promise.resolve();
  }
  const animation = node.animate(
    [{ clipPath: 'inset(-3px)', opacity: 1 }, { clipPath: 'inset(-3px -3px -3px 100%)', opacity: .3 }],
    { duration: 130, easing: 'ease-in' }
  );
  return animation.finished.catch(() => { }).then(() => { node.hidden = true; });
}

export function fadeIn(node) {
  node.hidden = false;
  if (!calm.matches) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
}

export async function fadeOut(node) {
  if (!calm.matches) {
    await node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.catch(() => { });
  }
  node.hidden = true;
}
