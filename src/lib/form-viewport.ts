// Ref callback: mobile keyboards may resize only the visual viewport.
export function trackFormViewport(element: HTMLElement | null) {
  const viewport = window.visualViewport;
  if (!element || !viewport) return;

  const update = () => {
    element.style.setProperty('--form-viewport-height', `${viewport.height}px`);
    element.style.setProperty('--form-viewport-top', `${viewport.offsetTop}px`);
  };
  let frame: number | undefined;
  const resize = () => {
    update();
    if (frame !== undefined) cancelAnimationFrame(frame);
    // Reveal the active field after layout adjusts around the keyboard.
    frame = requestAnimationFrame(() => {
      frame = undefined;
      const focused = element.ownerDocument.activeElement;
      if (focused && element.contains(focused)) {
        focused.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  };
  update();
  viewport.addEventListener('resize', resize);
  viewport.addEventListener('scroll', update);
  return () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', resize);
    viewport.removeEventListener('scroll', update);
  };
}
