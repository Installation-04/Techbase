import React, { useRef, useEffect, useImperativeHandle, forwardRef, useState } from 'react';
import { Button } from './ui';

const WIDTH = 600;
const HEIGHT = 300;

// Signature canvas for touch, pen and mouse (Pointer Events). The drawing surface is always
// white with dark ink so the exported PNG reads the same in light and dark mode (and stays far
// under the server's 64 kB limit). Exposes clear() and toDataURL() through the ref.
//
// Phone use: the pad is 2:1 and as wide as the screen, has its own « Effacer » and a « Plein écran »
// mode (same canvas, so nothing drawn is lost when switching); in portrait it suggests turning the phone.
const SignaturePad = forwardRef(function SignaturePad({ onChange, label = 'Signature du client' }, ref) {
  const canvasRef = useRef(null);
  const doneRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [empty, setEmpty] = useState(true);
  const [full, setFull] = useState(false);
  const [portrait, setPortrait] = useState(false);

  const reset = () => {
    const ctx = canvasRef.current.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
  };

  useEffect(reset, []);

  useEffect(() => {
    const mq = window.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
    if (!mq) return undefined;
    const update = () => setPortrait(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (!full) return undefined;
    doneRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setFull(false); } };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [full]);

  const clear = () => {
    reset();
    setEmpty(true);
    onChange?.(true);
  };

  useImperativeHandle(ref, () => ({
    clear,
    isEmpty: () => empty,
    toDataURL: () => canvasRef.current.toDataURL('image/png'),
  }));

  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * HEIGHT,
    };
  };

  const start = (e) => {
    e.preventDefault();
    canvasRef.current.setPointerCapture?.(e.pointerId);
    drawing.current = true;
    last.current = point(e);
    // A tap leaves a dot.
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.arc(last.current.x, last.current.y, 1.75, 0, Math.PI * 2);
    ctx.fillStyle = '#111827';
    ctx.fill();
    if (empty) {
      setEmpty(false);
      onChange?.(false);
    }
  };

  const move = (e) => {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const end = () => { drawing.current = false; };

  return (
    <div
      className={full ? 'fixed inset-0 z-[80] flex flex-col gap-2 bg-surface-raised p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]' : 'space-y-2'}
      {...(full ? { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Signature en plein écran' } : {})}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-fg">{label}</span>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon="x" onClick={clear} disabled={empty}>Effacer</Button>
          {full
            ? <Button ref={doneRef} size="sm" icon="check" onClick={() => setFull(false)}>Terminé</Button>
            : <Button variant="secondary" size="sm" onClick={() => setFull(true)} aria-label="Signer en plein écran">Plein écran</Button>}
        </div>
      </div>

      <div className={full ? 'flex min-h-0 flex-1 items-center justify-center' : ''}>
        <div
          className="relative rounded-control border-2 border-dashed border-line-strong bg-white"
          style={full
            ? { width: `min(100%, calc((100dvh - 9rem) * ${WIDTH / HEIGHT}))`, aspectRatio: `${WIDTH} / ${HEIGHT}` }
            : { aspectRatio: `${WIDTH} / ${HEIGHT}`, maxHeight: '40dvh', width: `min(100%, calc(40dvh * ${WIDTH / HEIGHT}))`, marginInline: 'auto' }}
        >
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            onPointerDown={start}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onPointerLeave={end}
            aria-label="Zone de signature"
            className="block h-full w-full rounded-control"
            style={{ touchAction: 'none' }}
          />
          {empty && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center text-base text-gray-500">
              Signez ici avec le doigt
            </span>
          )}
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-gray-300" />
        </div>
      </div>

      {portrait && !full && (
        <p className="text-sm text-fg-muted">Astuce : en « Plein écran » et téléphone tenu à l’horizontale, la zone de signature est bien plus grande.</p>
      )}
      {portrait && full && (
        <p className="text-sm text-fg-muted text-center">Tournez le téléphone en mode paysage pour signer plus à l’aise.</p>
      )}
    </div>
  );
});

export default SignaturePad;
