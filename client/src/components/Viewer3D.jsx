import { useEffect, useRef, useState } from 'react';

/*
  360° view of a product's 3D model (GLB). model-viewer is loaded only when a product has a model,
  so normal pages never download it. The metal colour follows the selected finish.
*/
export default function Viewer3D({ model, options }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hint, setHint] = useState(true);

  const url = (model.switchBy && model.byValue?.[options[model.switchBy]]) || model.url;
  const rgb = model.colourBy ? model.colours?.[options[model.colourBy]] : null;

  useEffect(() => { import('@google/model-viewer').then(() => setReady(true)); }, []);

  // paint the metal whenever the model or finish changes
  useEffect(() => {
    const mv = ref.current;
    if (!mv) return;
    const paint = () => {
      const mats = mv.model?.materials || [];
      const metal = mats.find((m) => m.name === (model.material || 'metal')) || (mats.length === 1 ? mats[0] : null);
      if (metal && rgb) {
        metal.pbrMetallicRoughness.setBaseColorFactor([...rgb, 1]);
        metal.pbrMetallicRoughness.setRoughnessFactor(model.roughness ?? 0.14);
      }
      setLoaded(true);
    };
    if (mv.loaded) paint();
    mv.addEventListener('load', paint);
    return () => mv.removeEventListener('load', paint);
  }, [ready, url, rgb, model.material, model.roughness]);

  useEffect(() => { setLoaded(false); }, [url]);

  return (
    <div className={`v3d ${loaded ? 'is-loaded' : ''}`}>
      {ready && (
        <model-viewer
          ref={ref}
          src={url}
          camera-controls=""
          auto-rotate=""
          auto-rotate-delay="0"
          rotation-per-second="18deg"
          interaction-prompt="none"
          shadow-intensity="0.6"
          shadow-softness="1"
          camera-orbit="28deg 74deg auto"
          field-of-view="24deg"
          min-field-of-view="8deg"
          max-field-of-view="30deg"
          environment-image={model.environment || 'neutral'}
          tone-mapping="neutral"
          exposure={String(model.exposure ?? 1.2)}
          touch-action="pan-y"
          alt="360° view of the product"
          onPointerDown={() => setHint(false)}
          style={{ width: '100%', height: '100%', background: 'transparent' }}
        />
      )}
      {!loaded && <div className="v3d__loading"><span /></div>}
      <p className={`v3d__hint ${hint ? '' : 'is-hidden'}`}>Drag to rotate · Pinch or scroll to zoom</p>
    </div>
  );
}
