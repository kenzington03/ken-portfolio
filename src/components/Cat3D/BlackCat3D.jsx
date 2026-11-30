import { useEffect, useRef } from 'react';
import { createBlackCat } from './catEngine3d.js';

// The 3D black cat, living inside whatever box you put it in (e.g. the Work window body).
// It fills its parent, never blocks clicks on the content underneath, pauses off screen,
// and keeps still (sits) for people who prefer reduced motion.
//
//   <div style={{ position: 'relative' }}>
//     ...window content...
//     <BlackCat3D />
//   </div>
//
// Props: clip (force one animation, e.g. "Sleep_Curl"), catWidth (share of the box width,
// default 0.34), maxCatPx (default 260), fur (default true), style / className for the layer.
export default function BlackCat3D({ clip, catWidth, maxCatPx, fur = true, style, className }) {
  const boxRef = useRef(null);
  const catRef = useRef(null);

  useEffect(() => {
    if (!boxRef.current) return undefined;
    const cat = createBlackCat({
      container: boxRef.current, catWidth, maxCatPx, fur,
      onReady: (c) => { if (clip) c.play(clip); },
    });
    catRef.current = cat;
    return () => { cat.destroy(); catRef.current = null; };
  }, [catWidth, maxCatPx, fur]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const cat = catRef.current; if (!cat) return;
    if (clip) cat.play(clip); else cat.wander();
  }, [clip]);

  return (
    <div
      ref={boxRef}
      className={className}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 5, ...style }}
    />
  );
}
