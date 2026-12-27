import { type ComponentProps, memo, type MouseEvent, type ReactNode, useMemo, useRef } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { cx } from '@/utils/cx';
import { toast } from '@/components/base/toast/toast';
import { api, errorText, openLink } from '../api';
import { toggleTask } from '../lib/format';
import { remarkNotes } from '../lib/links';
import { remarkPaths } from '../lib/paths';
import { pictureName } from '../lib/pictures';
import { sketchId } from '../lib/sketch';
import { CopyButton } from './CopyButton';
import { NoteLink } from './NoteLinks';
import { Picture } from './Picture';
import { SketchPicture } from './SketchPicture';

function CodeBox({ children }: { children?: ReactNode }) {
  const box = useRef<HTMLPreElement>(null);
  return (
    <div className="group/code relative">
      <pre ref={box}>{children}</pre>
      <CopyButton
        label="Copy code"
        className="absolute top-2 right-2 opacity-0 transition-opacity group-hover/code:opacity-100 focus-visible:opacity-100"
        text={() => box.current!.textContent.replace(/\n$/, '')}
      />
    </div>
  );
}

const basics: Components = {
  pre: ({ children }) => <CodeBox>{children}</CodeBox>,
  a: ({ href = '', children, ...props }) => {
    const { 'data-path': path, 'data-note': note } = props as { 'data-path'?: string; 'data-note'?: string };
    if (note) return <NoteLink title={note} />;
    return (
      <a
        href={href}
        data-path={path}
        title={path ? 'Show in folder' : href}
        onClick={(event) => {
          event.preventDefault();
          if (path) api.showFile(path).catch((error) => toast.error(errorText(error)));
          else openLink(href);
        }}
      >
        {children}
      </a>
    );
  },
  // the line tells which task was clicked
  li: ({ node, ...props }: ComponentProps<'li'> & { node?: { position?: { start: { line: number } } } }) => (
    <li data-line={node?.position?.start.line} {...props} />
  ),
};

interface Props {
  text: string;
  className?: string;
  /** Makes checklists clickable. */
  onChange?: (text: string) => void;
  onSketch?: (id: string) => void;
}

export const Markdown = memo(function Markdown({ text, className, onChange, onSketch }: Props) {
  const components = useMemo<Components>(
    () => ({
      ...basics,
      input: ({ checked }) => (
        <input
          type="checkbox"
          checked={checked ?? false}
          disabled={!onChange}
          aria-label={checked ? 'Done' : 'To do'}
          readOnly
        />
      ),
      // loading a remote image would tell its server that the note was opened
      img: ({ src, alt }) => {
        const id = sketchId(String(src ?? ''));
        if (id) return <SketchPicture id={id} onEdit={onSketch} />;
        const picture = pictureName(String(src ?? ''));
        if (picture) return <Picture name={picture} label={alt || 'Screenshot'} />;
        return (
          <span className="text-body-2-regular text-text-secondary">Image not loaded: {alt || String(src ?? '')}</span>
        );
      },
    }),
    [onChange, onSketch],
  );

  function click(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!onChange || !(target instanceof HTMLInputElement)) return;
    const line = target.closest<HTMLElement>('[data-line]')?.dataset.line;
    if (line) onChange(toggleTask(text, Number(line)));
  }

  return (
    <div className={cx('markdown', className)} onClick={click}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkPaths, remarkNotes]} rehypePlugins={[rehypeHighlight]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
