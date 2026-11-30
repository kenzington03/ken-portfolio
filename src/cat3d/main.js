// /cat3d.html: try the 3D cat inside a mock Work window.
import { createBlackCat, CLIPS } from '../components/Cat3D/catEngine3d.js';

const bar = document.getElementById('clips');
const buttons = [];
const cat = createBlackCat({ container: document.getElementById('stage') });
window.__cat = cat;

const press = (b) => buttons.concat(document.getElementById('wander')).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
for (const n of CLIPS) {
  const b = document.createElement('button');
  b.textContent = n.replaceAll('_', ' ');
  b.onclick = () => { cat.play(n); press(b); };
  bar.appendChild(b); buttons.push(b);
}
document.getElementById('wander').onclick = (e) => { cat.wander(); press(e.currentTarget); };
document.getElementById('theme').onclick = () => document.getElementById('win').classList.toggle('dark');
let furOn = true;
document.getElementById('fur').onclick = (e) => { furOn = !furOn; cat.setFur(furOn); e.currentTarget.textContent = `Fur: ${furOn ? 'on' : 'off'}`; };
