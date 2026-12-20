import { classics } from './study.js';

export function setupClassics(select) {
  const level = document.getElementById('classic-level');
  function draw() {
    const buttons = classics.filter(([, , grade]) => !level.value || grade === level.value)
      .map(([index, composer, grade, title]) => {
        const button = document.createElement('button');
        const detail = document.createElement('small');
        button.textContent = title;
        detail.textContent = composer + ' · ' + grade;
        button.append(detail);
        button.onclick = () => select(index);
        return button;
      });
    document.getElementById('classics').replaceChildren(...buttons);
  }
  level.onchange = draw;
  draw();
}

export function moveCursor(svg, beat, meter, half, hidden) {
  const cursor = svg.querySelector('.play-cursor');
  if (!cursor) return;
  cursor.setAttribute('visibility', hidden ? 'hidden' : 'visible');
  if (hidden) return;
  const split = cursor.ownerSVGElement.viewBox.baseVal.height === 348;
  const second = half < 0 && beat % meter.pageLength >= meter.bar;
  const x = 125 + (beat % meter.bar) * 292 / meter.bar + (second && !split ? 300 : 0);
  cursor.setAttribute('transform', 'translate(' + x + ' ' + (second && split ? 174 : 0) + ')');
}

// Add feedback to the attack once, including when several noteheads share a stem.
export function paintMarks(svg, notes, first, marks) {
  svg.querySelectorAll('.study-mark').forEach(label => label.remove());
  svg.querySelectorAll('[data-attack]').forEach(group => {
    const note = notes[first + Number(group.dataset.attack)];
    const reasons = marks.get(note?.beat);
    group.classList.toggle('bad-pitch', Boolean(reasons?.has('음')));
    group.classList.toggle('bad-rhythm', Boolean(reasons && !reasons.has('음')));
    if (!reasons) return;
    const symbol = group.querySelector('.score-note');
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('class', 'study-mark');
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('y', '20');
    label.setAttribute('transform', symbol.getAttribute('transform'));
    label.textContent = [...reasons].slice(0, 2).join('');
    group.append(label);
  });
}
