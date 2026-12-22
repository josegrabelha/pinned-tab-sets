// Height of the popup.
//
// The browser makes the popup as tall as <body>.  Here <body> follows the size
// of its content, with an animation, whatever the reason of the change.  The
// minimum height is in css (body): it leaves room for the menus and
// dialogs, so that they open over the content without resizing the popup.

const DURATION = 180;

export function followHeight(app) {
  const { body } = document;
  let animated = false;

  new ResizeObserver(() => {
    const { paddingTop, paddingBottom } = getComputedStyle(body);
    const height = app.offsetHeight + parseFloat(paddingTop) + parseFloat(paddingBottom);
    body.style.height = `${Math.ceil(height)}px`;
  }).observe(app);

  return {
    // Called once the first content is ready, so that the popup opens with its
    // final size.  Firefox resizes popups in visible steps: no animation there.
    animate() {
      if (animated || /firefox/i.test(navigator.userAgent)) return;
      animated = true;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        body.style.transition = `${getComputedStyle(body).transition}, height ${DURATION}ms ease-out`;
      }));
    }
  };
}
