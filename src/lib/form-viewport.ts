// Ref callback: mobile keyboards may resize only the visual viewport.
export function trackFormViewport(element: HTMLDivElement | null) {
  const viewport = window.visualViewport;
  if (!element || !viewport) return;

  const update = () => {
    element.style.setProperty('--form-viewport-height', `${viewport.height}px`);
    element.style.setProperty('--form-viewport-top', `${viewport.offsetTop}px`);
  };
  update();
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  return () => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
  };
}
