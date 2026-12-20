const clamp = (value, max) => Math.min(max, Math.max(0, value));

export function zoomView(view, zoom, anchor) {
  const scale = Math.max(1, Math.min(16, zoom));
  const left = view.left + anchor * (1 / view.scale - 1 / scale);
  return { scale, left: clamp(left, 1 - 1 / scale) };
}

export function snapTime(seconds, bpm, division) {
  if (!division) return Math.max(0, Math.round(seconds * 1000) / 1000);
  const step = 240 / (bpm * division);
  return Math.max(0, Math.round(seconds / step) * step);
}

export function setupTimeline(editor, { gridBpm, selectRange }) {
  const ruler = editor.querySelector('.timeline-ruler');
  const snap = editor.querySelector('#timeline-snap');
  const pan = editor.querySelector('#timeline-pan');
  const plus = editor.querySelector('#zoom-in');
  const minus = editor.querySelector('#zoom-out');
  const fit = editor.querySelector('#zoom-fit');
  let view = { scale: 1, left: 0 };
  let duration = 4;
  let songEnd = 0;
  let drag;

  function draw() {
    const { scale, left } = view;
    const width = duration / scale;
    const division = Number(snap.value);
    const step = division ? 240 / (gridBpm() * division) : width / 4;
    editor.style.setProperty('--view-left', -left * scale * 100 + '%');
    editor.style.setProperty('--view-width', scale * 100 + '%');
    // Thin dense gridlines by a multiple of the beat, keeping them on the grid.
    const stride = Math.max(1, Math.ceil(width / (step * 100)));
    editor.style.setProperty('--grid-step', stride * step / duration * 100 + '%');
    ruler.replaceChildren(...Array.from({ length: 5 }, (_, index) => {
      const mark = document.createElement('span');
      const time = left * duration + index * width / 4;
      mark.textContent = Number(time.toFixed(3)) + '초';
      return mark;
    }));
    pan.disabled = scale === 1;
    pan.max = 1 - 1 / scale;
    pan.value = left;
    pan.setAttribute('aria-valuetext', (left * duration).toFixed(2) + '초부터');
    plus.disabled = scale === 16;
    minus.disabled = scale === 1;
    fit.textContent = Math.round(scale * 100) + '%';
  }

  function zoom(scale, anchor = 0.5) {
    view = zoomView(view, scale, anchor);
    draw();
  }
  plus.onclick = () => zoom(view.scale * 2);
  minus.onclick = () => zoom(view.scale / 2);
  fit.onclick = () => zoom(1);
  pan.oninput = () => { view.left = pan.valueAsNumber; draw(); };
  snap.onchange = draw;
  editor.addEventListener('wheel', event => {
    const lane = event.target.closest('.track-notes, .timeline-ruler');
    if (!lane || event.ctrlKey || event.metaKey || !event.deltaY || drag) return;
    const next = view.scale * (event.deltaY < 0 ? 2 : 0.5);
    if (next < 1 || next > 16) return;
    event.preventDefault();
    const rect = lane.getBoundingClientRect();
    zoom(next, (event.clientX - rect.left) / rect.width);
  }, { passive: false });

  function cancel() {
    if (!drag) return;
    const { lane, id, clips, offset, initial } = drag;
    drag = undefined;
    if (lane.hasPointerCapture(id)) lane.releasePointerCapture(id);
    if (clips) {
      clips.style.transform = '';
      offset.value = initial;
    }
    editor.classList.remove('moving-track', 'drawing-range');
  }

  editor.addEventListener('pointerdown', event => {
    const lane = event.target.closest('.track-notes, .timeline-ruler');
    if (!lane || drag || !event.isPrimary || event.button !== 0 || !editor.classList.contains('can-edit')) return;
    const clips = event.target.closest('.recorded-note')?.parentElement;
    const offset = clips?.closest('.track-row').querySelector('[data-track-offset]');
    const rect = lane.getBoundingClientRect();
    const secondsPerPixel = duration / (view.scale * rect.width);
    const start = view.left * duration + (event.clientX - rect.left) * secondsPerPixel;
    drag = { lane, clips, offset, initial: offset?.valueAsNumber, id: event.pointerId,
      x: event.clientX, start, secondsPerPixel };
    lane.setPointerCapture(event.pointerId);
  });

  function preview(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) < 3 && !drag.moved) return;
    drag.moved = true;
    const delta = dx * drag.secondsPerPixel;
    const align = value => snapTime(value, gridBpm(), Number(snap.value));
    if (drag.clips) {
      editor.classList.add('moving-track');
      const next = align(drag.initial + delta);
      drag.offset.value = next;
      drag.clips.style.transform = 'translateX(' + (next - drag.initial) / duration * 100 + '%)';
    } else {
      const a = clamp(align(drag.start), songEnd);
      const b = clamp(align(drag.start + delta), songEnd);
      drag.from = Math.min(a, b);
      drag.to = Math.max(a, b);
      editor.classList.add('drawing-range');
      editor.style.setProperty('--preview-start', drag.from / duration * 100 + '%');
      editor.style.setProperty('--preview-end', drag.to / duration * 100 + '%');
    }
  }
  editor.addEventListener('pointermove', preview);
  editor.addEventListener('pointerup', event => {
    if (!drag || event.pointerId !== drag.id) return;
    preview(event);
    const { moved, offset, initial, from, to } = drag;
    const next = offset?.valueAsNumber;
    cancel();
    if (!moved) return;
    if (offset && next !== initial) {
      offset.value = next;
      offset.dispatchEvent(new Event('change'));
    } else if (!offset && to - from >= 0.05 - 1e-9) {
      selectRange(from, to);
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    editor.addEventListener(type, event => { if (drag?.id === event.pointerId) cancel(); });
  }
  window.addEventListener('blur', cancel);
  window.addEventListener('keydown', event => { if (event.key === 'Escape') cancel(); });

  return {
    cancel,
    get dragging() { return Boolean(drag); },
    reset() { cancel(); zoom(1); },
    resize(seconds) { duration = seconds; draw(); },
    setEditable(enabled, end) {
      if (!enabled) cancel();
      songEnd = end;
      editor.classList.toggle('can-edit', enabled && end > 0);
      snap.disabled = !enabled;
    },
    follow(position) {
      const ratio = position / duration;
      if (view.scale > 1 && (ratio < view.left || ratio > view.left + 1 / view.scale)) {
        view.left = clamp(ratio - 0.1 / view.scale, 1 - 1 / view.scale);
        draw();
      }
    },
  };
}
