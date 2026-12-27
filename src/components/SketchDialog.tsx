import {
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiArrowRightUpLine,
  RiCircleLine,
  RiCursorLine,
  RiDeleteBinLine,
  RiEraserLine,
  RiPencilLine,
  RiSquareLine,
  RiSubtractLine,
  RiText,
  type RemixiconComponentType,
} from '@remixicon/react';
import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { Modal } from '@/components/base/modal/modal';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { TooltipTrigger } from '@/components/base/tooltip/tooltip';
import { api, errorText } from '../api';
import {
  fontSize,
  fromSvg,
  type Ink,
  moveShape,
  outline,
  type Point,
  type Shape,
  size,
  type Tool,
  toSvg,
} from '../lib/sketch';
import { DrawnShape } from './SketchPicture';
import { Tip, TipText } from './Tip';

type Mode = Tool | 'move' | 'erase';

const modes: { mode: Mode; label: string; icon: RemixiconComponentType; key: string }[] = [
  { mode: 'pen', label: 'Pen', icon: RiPencilLine, key: 'p' },
  { mode: 'line', label: 'Line', icon: RiSubtractLine, key: 'l' },
  { mode: 'arrow', label: 'Arrow', icon: RiArrowRightUpLine, key: 'a' },
  { mode: 'box', label: 'Box', icon: RiSquareLine, key: 'b' },
  { mode: 'circle', label: 'Circle', icon: RiCircleLine, key: 'c' },
  { mode: 'text', label: 'Text', icon: RiText, key: 't' },
  { mode: 'move', label: 'Move', icon: RiCursorLine, key: 'm' },
  { mode: 'erase', label: 'Eraser', icon: RiEraserLine, key: 'e' },
];

const inks: { ink: Ink; label: string; look: string }[] = [
  { ink: 'ink', label: 'Black', look: 'bg-text-primary' },
  { ink: 'red', label: 'Red', look: 'bg-dead-end' },
  { ink: 'amber', label: 'Amber', look: 'bg-next' },
  { ink: 'green', label: 'Green', look: 'bg-worked' },
  { ink: 'blue', label: 'Blue', look: 'bg-[light-dark(#2563eb,#60a5fa)]' },
];

const widths = [
  { width: 2, label: 'Thin' },
  { width: 4, label: 'Medium' },
  { width: 8, label: 'Thick' },
];

const cursors: Partial<Record<Mode, string>> = { text: 'cursor-text', move: 'cursor-default', erase: 'cursor-cell' };

interface Props {
  /** The sketch to change, or null for a new one. */
  id: string | null;
  onSaved: (id: string) => void;
  onClose: () => void;
  onError: (message: string) => void;
}

export function SketchDialog({ id, onSaved, onClose, onError }: Props) {
  const [mode, setMode] = useState<Mode>('pen');
  const [ink, setInk] = useState<Ink>('ink');
  const [width, setWidth] = useState(4);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [undone, setUndone] = useState<Shape[][]>([]);
  const [history, setHistory] = useState<Shape[][]>([]);
  const [drawing, setDrawing] = useState<Shape | null>(null);
  const [writing, setWriting] = useState<{ point: Point; text: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const board = useRef<SVGSVGElement>(null);
  const moving = useRef<{ index: number; from: Point; before: Shape[] } | null>(null);

  useEffect(() => {
    // so the keys for the tools work right away
    board.current?.focus();
    if (!id) return;
    api.sketch(id).then(
      (svg) => setShapes(fromSvg(svg)),
      (error) => {
        onError(errorText(error));
        onClose();
      },
    );
  }, []);

  function commit(next: Shape[], before = shapes) {
    setHistory((old) => [...old, before]);
    setUndone([]);
    setShapes(next);
  }

  function undo() {
    if (!history.length) return;
    setUndone((old) => [...old, shapes]);
    setShapes(history[history.length - 1]);
    setHistory((old) => old.slice(0, -1));
  }

  function redo() {
    if (!undone.length) return;
    setHistory((old) => [...old, shapes]);
    setShapes(undone[undone.length - 1]);
    setUndone((old) => old.slice(0, -1));
  }

  function pointAt(event: PointerEvent): Point {
    const area = board.current!.getBoundingClientRect();
    return [
      ((event.clientX - area.left) / area.width) * size.width,
      ((event.clientY - area.top) / area.height) * size.height,
    ];
  }

  function press(event: PointerEvent) {
    if (event.button !== 0 || mode === 'erase' || mode === 'move') return;
    const point = pointAt(event);
    if (mode === 'text') {
      // keep the focus for the new text field
      event.preventDefault();
      finishText();
      setWriting({ point, text: '' });
      return;
    }
    board.current?.setPointerCapture(event.pointerId);
    setDrawing({ tool: mode, ink, width, points: [point, point] });
  }

  function drag(event: PointerEvent) {
    const point = pointAt(event);
    if (moving.current) {
      const { index, from, before } = moving.current;
      const moved = moveShape(before[index], point[0] - from[0], point[1] - from[1]);
      setShapes(before.map((shape, at) => (at === index ? moved : shape)));
    } else if (drawing) {
      const points = drawing.tool === 'pen' ? [...drawing.points, point] : [drawing.points[0], point];
      setDrawing({ ...drawing, points });
    }
  }

  function release() {
    if (moving.current) {
      const { before } = moving.current;
      moving.current = null;
      if (before !== shapes) commit(shapes, before);
    }
    if (!drawing) return;
    const [start, end] = [drawing.points[0], drawing.points[drawing.points.length - 1]];
    const tiny = Math.hypot(end[0] - start[0], end[1] - start[1]) < 3;
    // a click makes a dot with the pen, and nothing with other tools
    if (drawing.tool === 'pen' || !tiny) commit([...shapes, drawing]);
    setDrawing(null);
  }

  function erase(index: number) {
    commit(shapes.filter((_, at) => at !== index));
  }

  function finishText() {
    if (writing?.text.trim()) {
      commit([...shapes, { tool: 'text', ink, width, points: [writing.point], text: writing.text.trim() }]);
    }
    setWriting(null);
  }

  async function save() {
    let all = shapes;
    if (writing?.text.trim()) {
      all = [...shapes, { tool: 'text', ink, width, points: [writing.point], text: writing.text.trim() }];
    }
    if (!all.length) return onClose();
    try {
      onSaved(await api.saveSketch(toSvg(all)));
    } catch (error) {
      onError(errorText(error));
    }
  }

  function close() {
    if (history.length && !asking) setAsking(true);
    else onClose();
  }

  function keyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') return;
    // the note behind this window has shortcuts of its own
    event.stopPropagation();
    if (event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 'z' && !event.shiftKey) undo();
      else if (key === 'y' || key === 'z') redo();
      else return;
      event.preventDefault();
      return;
    }
    const found = modes.find((item) => item.key === key);
    if (found) setMode(found.mode);
  }

  const textSize = fontSize({ tool: 'text', ink, width, points: [] });

  return (
    <Modal
      isOpen
      size="xl"
      aria-label="Sketch"
      isDismissable={false}
      className="gap-3 p-4"
      onOpenChange={(open) => !open && close()}
    >
      <div className="contents" onKeyDown={keyDown}>
        <div className="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Drawing tools">
          <SegmentedControl
            aria-label="Tool"
            selectedKeys={[mode]}
            onSelectionChange={(keys) => setMode([...keys][0] as Mode)}
          >
            {modes.map(({ mode, label, icon: Icon, key }) => (
              <TooltipTrigger key={mode} delay={400}>
                <SegmentedControlItem id={mode} aria-label={label} className="px-1.5">
                  <Icon className="size-5" aria-hidden />
                </SegmentedControlItem>
                <TipText label={label} keys={key.toUpperCase()} />
              </TooltipTrigger>
            ))}
          </SegmentedControl>
          <SegmentedControl
            aria-label="Color"
            selectedKeys={[ink]}
            onSelectionChange={(keys) => setInk([...keys][0] as Ink)}
          >
            {inks.map(({ ink, label, look }) => (
              <SegmentedControlItem key={ink} id={ink} aria-label={label} className="h-7 px-1.5">
                <span className={`size-4 rounded-full ${look}`} />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <SegmentedControl
            aria-label="Thickness"
            selectedKeys={[String(width)]}
            onSelectionChange={(keys) => setWidth(Number([...keys][0]))}
          >
            {widths.map(({ width, label }) => (
              <SegmentedControlItem key={width} id={String(width)} aria-label={label} className="h-7 px-1.5">
                <span className="w-4 rounded-full bg-text-primary" style={{ height: width / 1.5 }} />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <div className="ml-auto flex">
            <Tip label="Undo" keys="Ctrl Z">
              <Button
                variant="ghost"
                size="small"
                iconOnly
                leadingIcon={RiArrowGoBackLine}
                aria-label="Undo"
                disabled={!history.length}
                onClick={undo}
              />
            </Tip>
            <Tip label="Redo" keys="Ctrl Y">
              <Button
                variant="ghost"
                size="small"
                iconOnly
                leadingIcon={RiArrowGoForwardLine}
                aria-label="Redo"
                disabled={!undone.length}
                onClick={redo}
              />
            </Tip>
            <Tip label="Clear everything">
              <Button
                variant="ghost"
                size="small"
                iconOnly
                leadingIcon={RiDeleteBinLine}
                aria-label="Clear everything"
                disabled={!shapes.length}
                onClick={() => commit([])}
              />
            </Tip>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[calc(66vh*16/9)] overflow-hidden rounded-2xl border bg-background-full">
          <svg
            ref={board}
            viewBox={`0 0 ${size.width} ${size.height}`}
            tabIndex={-1}
            aria-label="Drawing area"
            className={`block w-full touch-none outline-none select-none ${cursors[mode] ?? 'cursor-crosshair'}`}
            onPointerDown={press}
            onPointerMove={drag}
            onPointerUp={release}
            onPointerCancel={release}
          >
            {shapes.map((shape, index) => (
              <g key={index}>
                <DrawnShape shape={shape} />
                {(mode === 'erase' || mode === 'move') && (
                  <HitArea
                    shape={shape}
                    className={mode === 'move' ? 'cursor-move' : 'cursor-pointer'}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      if (mode === 'erase') return erase(index);
                      board.current?.setPointerCapture(event.pointerId);
                      moving.current = { index, from: pointAt(event), before: shapes };
                    }}
                    onPointerEnter={(event) => mode === 'erase' && event.buttons === 1 && erase(index)}
                  />
                )}
              </g>
            ))}
            {drawing && <DrawnShape shape={drawing} />}
          </svg>
          {writing && (
            <div
              className="absolute w-56"
              style={{
                left: `min(${(writing.point[0] / size.width) * 100}%, 100% - 14rem)`,
                top: `${((writing.point[1] - textSize) / size.height) * 100}%`,
              }}
            >
              <InputBase
                autoFocus
                size="small"
                aria-label="Text in the sketch"
                placeholder="Type, then press Enter"
                value={writing.text}
                onChange={(event) => setWriting({ ...writing, text: event.target.value })}
                onBlur={finishText}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') finishText();
                  if (event.key !== 'Escape') return;
                  event.stopPropagation();
                  setWriting(null);
                }}
              />
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2">
          {asking && <p className="mr-auto text-body-medium">Close without saving your changes?</p>}
          <Button variant="secondary" size="small" onClick={close}>
            {asking ? 'Close without saving' : 'Cancel'}
          </Button>
          <Button size="small" onClick={save}>
            Save sketch
          </Button>
        </div>
      </div>
    </Modal>
  );
}

interface HitAreaProps {
  shape: Shape;
  className: string;
  onPointerDown: (event: PointerEvent) => void;
  onPointerEnter: (event: PointerEvent) => void;
}

/** A wider invisible line, because thin ones are hard to hit. */
function HitArea({ shape, ...props }: HitAreaProps) {
  if (shape.tool === 'text') {
    const height = fontSize(shape);
    const [x, y] = shape.points[0];
    const width = (shape.text?.length ?? 1) * height * 0.6;
    return <rect x={x} y={y - height} width={width} height={height * 1.3} fill="transparent" {...props} />;
  }
  return <path d={outline(shape)} fill="none" stroke="transparent" strokeWidth={shape.width + 16} {...props} />;
}
