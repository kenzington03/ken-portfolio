import { createSitCat } from '../components/Desktop/sitcat/sitCatEngine.js';

const canvas = document.getElementById('cat');
const cat = createSitCat({ canvas });
window.__cat = cat;
if (!cat) document.querySelector('main').textContent = 'WebGL2 is not available here.';
else {
  let carried = false;
  addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    const cx = r.left + r.width * 0.3;
    const cy = r.top + r.height * 0.15;
    cat.look((e.clientX - cx) / (innerWidth * 0.5), (e.clientY - cy) / (innerHeight * 0.5));
  });
  document.querySelector('aside').addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'poke') cat.poke();
    if (a === 'blink') cat.blink();
    if (a === 'slow') cat.blink(true);
    if (a === 'ear') { cat.flickEar(0); cat.flickEar(1); }
    if (a === 'swish') cat.swish(1.3);
    if (a === 'whisk') cat.twitchWhiskers();
    if (a === 'purr') cat.purr(6);
    if (a === 'startle') cat.startle();
    if (a === 'drop') cat.drop();
    if (a === 'carry') { carried = !carried; cat.carry(carried); }
    if (a === 'bg') document.body.classList.toggle('light');
  });
  canvas.addEventListener('click', () => cat.poke());
}
