// Reordering by dragging a handle, with a finger or a mouse. The up and down
// buttons do the same without dragging.
const EDGE = 90; // how near the top or bottom of the screen starts scrolling
const SCROLL_STEP = 8;

// onStart runs before anything is measured, so it may change the layout.
export function dragToReorder({ handle, row, list, onStart = () => {}, onEnd = () => {}, onMove }) {
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || list.children.length < 2) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    onStart();

    const rows = [...list.children];
    const from = rows.indexOf(row);
    const boxes = rows.map((each) => {
      const { top, height } = each.getBoundingClientRect();
      return { top: top + window.scrollY, height, middle: top + window.scrollY + height / 2 };
    });
    const grip = handle.getBoundingClientRect();
    const gripY = grip.top + grip.height / 2 + window.scrollY;
    // How far the others move to make room: the row and the gap next to it.
    const [first, second] = from > 0 ? [from - 1, from] : [from, from + 1];
    const room = boxes[from].height + boxes[second].top - boxes[first].top - boxes[first].height;
    let pointerY = event.clientY;
    let to = from;
    let frame = 0;

    const moveRow = (each, distance) => { each.style.transform = distance ? `translateY(${distance}px)` : ''; };
    function draw() {
      if (pointerY < EDGE) window.scrollBy(0, -SCROLL_STEP);
      else if (pointerY > window.innerHeight - EDGE) window.scrollBy(0, SCROLL_STEP);
      const shift = pointerY + window.scrollY - gripY;
      const top = boxes[from].top + shift;
      const bottom = top + boxes[from].height;
      to = boxes.filter(({ middle }, index) =>
        (index < from && top > middle) || (index > from && bottom > middle)).length;
      rows.forEach((each, index) => {
        if (index === from) moveRow(each, shift);
        else if (index > from && index <= to) moveRow(each, -room);
        else moveRow(each, index < from && index >= to ? room : 0);
      });
      frame = requestAnimationFrame(draw);
    }

    const follow = (moved) => { pointerY = moved.clientY; };
    function finish({ type }) {
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove', follow);
      ['pointerup', 'pointercancel'].forEach((name) => handle.removeEventListener(name, finish));
      rows.forEach((each) => moveRow(each, 0));
      list.classList.remove('sorting');
      row.classList.remove('dragged');
      onEnd();
      if (type === 'pointerup' && to !== from) onMove(from, to);
    }
    list.classList.add('sorting');
    row.classList.add('dragged');
    handle.addEventListener('pointermove', follow);
    ['pointerup', 'pointercancel'].forEach((name) => handle.addEventListener(name, finish));
    draw();
  });
}
