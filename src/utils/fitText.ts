// Makes text a little smaller until it fits its box, so the box never has to grow.
const SMALLEST = 0.6;

export function fitText(node: HTMLElement, _text: string) {
  const fit = () => {
    const box = node.parentElement;
    if (!box) return;
    let size = 1;
    do {
      node.style.fontSize = `${size}em`;
      size -= 0.08;
    } while (size >= SMALLEST && (node.offsetHeight > box.clientHeight || node.scrollWidth > node.clientWidth + 1));
  };
  const watch = new ResizeObserver(fit);
  if (node.parentElement) watch.observe(node.parentElement);
  fit();
  return { update: fit, destroy: () => watch.disconnect() };
}
