import { useEffect, useState } from 'react';
import { api } from '../api';
import { fontSize, fromSvg, outline, type Shape, size } from '../lib/sketch';

const colors = {
  ink: 'var(--color-text-primary)',
  red: 'var(--dead-end)',
  amber: 'var(--next)',
  green: 'var(--worked)',
  blue: 'light-dark(#2563eb, #60a5fa)',
};

export function DrawnShape({ shape }: { shape: Shape }) {
  const color = colors[shape.ink];
  if (shape.tool === 'text') {
    const [x, y] = shape.points[0];
    return (
      <text x={x} y={y} fontSize={fontSize(shape)} style={{ fill: color }}>
        {shape.text}
      </text>
    );
  }
  return (
    <path
      d={outline(shape)}
      fill="none"
      strokeWidth={shape.width}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: color }}
    />
  );
}

/** A sketch inside a note. A click opens it for drawing. */
export function SketchPicture({ id, onEdit }: { id: string; onEdit?: (id: string) => void }) {
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api.sketch(id).then(
      (svg) => setShapes(fromSvg(svg)),
      () => setMissing(true),
    );
  }, [id]);

  if (missing) return <span className="text-body-2-regular text-text-secondary">This sketch is missing.</span>;
  return (
    <button
      type="button"
      className="my-1 block w-full overflow-hidden rounded-2xl border bg-background-full transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring enabled:hover:border-border-button-hover"
      aria-label="Edit sketch"
      disabled={!onEdit}
      onClick={() => onEdit?.(id)}
    >
      <svg viewBox={`0 0 ${size.width} ${size.height}`} className="block w-full">
        {shapes?.map((shape, index) => (
          <DrawnShape key={index} shape={shape} />
        ))}
      </svg>
    </button>
  );
}
