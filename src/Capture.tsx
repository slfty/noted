import { RiCircleFill } from '@remixicon/react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Select, SelectItem } from '@/components/base/select/select';
import { api, errorText, inApp, subscribe } from './api';
import { insertBlock, PasteArea } from './components/PasteArea';
import { StatusPicker } from './components/StatusPicker';
import { savePictures } from './lib/pictures';
import { splitTitle } from './lib/text';
import type { NoteDraft, Project } from './types';

const emptyDraft: Omit<NoteDraft, 'project'> = { body: '', kind: 'note', status: 'none' };

export function Capture() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState(() => localStorage.getItem('project') ?? '');
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    async function load() {
      try {
        const found = await api.projects();
        const last = localStorage.getItem('project');
        setProjects(found);
        setProject(found.some((item) => item.id === last) ? last! : (found[0]?.id ?? ''));
        input.current?.focus();
      } catch (reason) {
        setError(errorText(reason));
      }
    }
    void load();
    return subscribe('capture-opened', load);
  }, []);

  async function addPictures(files: File[]) {
    try {
      const links = await savePictures(files);
      if (input.current) insertBlock(input.current, links);
    } catch (reason) {
      setError(errorText(reason));
    }
  }

  function hide() {
    setError('');
    if (inApp) void getCurrentWindow().hide();
  }

  async function save() {
    if (!project || !draft.body.trim()) return;
    try {
      await api.save({ ...draft, ...splitTitle(draft.body), project });
      setDraft(emptyDraft);
      hide();
    } catch (reason) {
      setError(errorText(reason));
    }
  }

  return (
    <main className="flex h-full flex-col border">
      <header className="px-3 pt-2.5" data-tauri-drag-region>
        <Select
          size="sm"
          className="w-max"
          triggerClassName="border-transparent bg-transparent shadow-none"
          aria-label="Project"
          placeholder="No project yet"
          selectedKey={project || null}
          onSelectionChange={(id) => setProject(String(id))}
        >
          {projects.map((item) => (
            <SelectItem key={item.id} id={item.id} textValue={item.name}>
              <span className="flex items-center gap-2">
                {item.color && (
                  <RiCircleFill data-color={item.color} className="size-2.5 text-(--project)" aria-hidden />
                )}
                {item.name}
              </span>
            </SelectItem>
          ))}
        </Select>
      </header>
      <form
        className="@container flex min-h-0 flex-1 flex-col px-4 pt-1.5 pb-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-2">
          <PasteArea
            autoFocus
            inputRef={input}
            label="Quick note"
            placeholder={projects.length ? 'Write a quick note' : 'Create a project in Noted first'}
            value={draft.body}
            onChange={(body) => setDraft((old) => ({ ...old, body }))}
            onKind={(kind) => setDraft((old) => ({ ...old, kind }))}
            onPictures={addPictures}
            onSubmit={save}
            onCancel={hide}
          />
        </div>
        {error && (
          <p className="text-body-2-regular text-text-error-primary" role="alert">
            {error}
          </p>
        )}
        <footer className="flex items-center justify-between pt-2.5">
          <StatusPicker value={draft.status} onChange={(status) => setDraft((old) => ({ ...old, status }))} />
          <Button type="submit" size="small" title="Ctrl+Enter" disabled={!project || !draft.body.trim()}>
            Add note
          </Button>
        </footer>
      </form>
    </main>
  );
}
