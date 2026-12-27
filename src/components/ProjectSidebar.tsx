import {
  RiAddLine,
  RiDeleteBinLine,
  RiForbidLine,
  RiLinksLine,
  RiMoreLine,
  RiPaletteLine,
  RiPencilLine,
  RiSearchLine,
  RiSettings3Line,
  RiShareLine,
} from '@remixicon/react';
import { type FormEvent, useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { Kbd } from '@/components/base/kbd/kbd';
import { cx } from '@/utils/cx';
import logo from '../../src-tauri/icons/128x128.png';
import { useSettings } from '../lib/settings';
import { type Access, accessLabels, type Project, type ProjectColor, projectColors } from '../types';
import { ButtonMenu, type MenuEntry, RightClickMenu } from './Menu';
import { NavRow } from './NavRow';
import { dotIcons, folderIcons } from './ProjectIcon';
import { Scroll } from './Scroll';

interface Props {
  projects: Project[];
  current: string | null;
  creating: boolean;
  onCreating: (creating: boolean) => void;
  onOpen: (id: string) => void;
  onCreate: (name: string) => Promise<boolean>;
  onSearch: () => void;
  onRename: (id: string, name: string) => Promise<boolean>;
  onColor: (id: string, color: ProjectColor) => void;
  onAccess: (id: string, access: Access) => void;
  onTrash: (project: Project) => void;
  onSetup: () => void;
  onSettings: () => void;
  onOpenTrash: () => void;
}

export function ProjectSidebar({
  projects,
  current,
  creating,
  onCreating,
  onOpen,
  onCreate,
  onSearch,
  onRename,
  onColor,
  onAccess,
  onTrash,
  onSetup,
  onSettings,
  onOpenTrash,
}: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const { aiEdits } = useSettings();
  const toReview = (project: Project) => project.pending + (aiEdits ? project.changed : 0);

  const menu = (project: Project): MenuEntry[] => [
    { label: 'Rename', icon: RiPencilLine, run: () => setRenaming(project.id) },
    {
      label: 'Color',
      icon: RiPaletteLine,
      items: (Object.keys(projectColors) as ProjectColor[]).map((color) => ({
        label: projectColors[color],
        icon: color ? dotIcons[color] : RiForbidLine,
        checked: project.color === color,
        run: () => onColor(project.id, color),
      })),
    },
    {
      label: 'AI access',
      icon: RiShareLine,
      items: (Object.keys(accessLabels) as Access[]).map((access) => ({
        label: accessLabels[access],
        checked: project.access === access,
        run: () => onAccess(project.id, access),
      })),
    },
    'line',
    { label: 'Move to trash', icon: RiDeleteBinLine, danger: true, run: () => onTrash(project) },
  ];

  return (
    <nav className="flex h-full flex-col bg-background-secondary-default" aria-label="Projects">
      <div className="flex h-14 shrink-0 items-center gap-2 px-4 text-body-semibold" data-tauri-drag-region>
        <img src={logo} alt="" className="size-5" />
        Noted
      </div>
      <div className="px-2 pb-4">
        <Button
          variant="secondary"
          leadingIcon={RiSearchLine}
          className="w-full justify-start text-text-secondary *:last:flex-1"
          title="Search and commands (Ctrl+K)"
          onClick={onSearch}
        >
          Search <Kbd className="ml-auto px-1.5">Ctrl K</Kbd>
        </Button>
      </div>
      <Scroll className="px-2" surface="from-background-secondary-default">
        <h2 className="px-2 pb-1.5 text-body-2-medium text-text-tertiary">Projects</h2>
        <ul className="grid grid-cols-1 gap-1">
          {projects.map((project) => (
            <li key={project.id} className="group/project relative">
              {renaming === project.id ? (
                <NameField
                  start={project.name}
                  onSave={(name) => onRename(project.id, name)}
                  onClose={() => setRenaming(null)}
                />
              ) : (
                <>
                  <RightClickMenu entries={menu(project)}>
                    <NavRow
                      icon={folderIcons[project.color]}
                      selected={project.id === current}
                      className="pr-9"
                      onClick={() => onOpen(project.id)}
                      onDoubleClick={() => setRenaming(project.id)}
                    >
                      <span className="truncate">{project.name}</span>
                    </NavRow>
                  </RightClickMenu>
                  {toReview(project) > 0 && (
                    <Chip
                      variant="caption"
                      className="pointer-events-none absolute top-1.5 right-1.5 min-w-6 group-focus-within/project:opacity-0 group-hover/project:opacity-0"
                      title={`${toReview(project)} to review`}
                    >
                      {toReview(project)}
                    </Chip>
                  )}
                  <ButtonMenu entries={menu(project)}>
                    <Button
                      variant="ghost"
                      size="xs"
                      iconOnly
                      leadingIcon={RiMoreLine}
                      className={cx(
                        'absolute top-1.5 right-1.5 opacity-0 group-hover/project:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100',
                        project.id === current && 'text-on-accent hover:bg-on-accent/20 active:bg-on-accent/30',
                      )}
                      aria-label={`Actions for ${project.name}`}
                    />
                  </ButtonMenu>
                </>
              )}
            </li>
          ))}
          <li>
            {creating ? (
              <NameField onSave={onCreate} onClose={() => onCreating(false)} />
            ) : (
              <NavRow icon={RiAddLine} onClick={() => onCreating(true)}>
                New project
              </NavRow>
            )}
          </li>
        </ul>
      </Scroll>
      <div className="grid shrink-0 gap-1 p-2">
        <NavRow icon={RiLinksLine} onClick={onSetup}>
          Connect AI
        </NavRow>
        <NavRow icon={RiDeleteBinLine} onClick={onOpenTrash}>
          Trash
        </NavRow>
        <NavRow icon={RiSettings3Line} onClick={onSettings}>
          Settings
        </NavRow>
      </div>
    </nav>
  );
}

interface NameFieldProps {
  start?: string;
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}

function NameField({ start = '', onSave, onClose }: NameFieldProps) {
  const [name, setName] = useState(start);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (name.trim() === start || (name.trim() && (await onSave(name)))) onClose();
  }

  return (
    <form onSubmit={save}>
      <InputBase
        autoFocus
        aria-label="Project name"
        placeholder="Project name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
        onBlur={() => (start && name.trim() ? void save() : !name.trim() && onClose())}
      />
    </form>
  );
}
