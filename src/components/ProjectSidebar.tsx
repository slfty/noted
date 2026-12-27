import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiBugLine,
  RiDeleteBinLine,
  RiFolderAddLine,
  RiForbidLine,
  RiLayoutLeftLine,
  RiLinksLine,
  RiMoreLine,
  RiPaletteLine,
  RiPencilLine,
  RiSearchLine,
  RiSettings3Line,
  RiShareLine,
  RiSideBarFill,
} from '@remixicon/react';
import { type DragEvent, type FormEvent, useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { Kbd } from '@/components/base/kbd/kbd';
import { cx } from '@/utils/cx';
import logo from '../../src-tauri/icons/128x128.png';
import { group, place, placeSection, stepTarget } from '../lib/sections';
import { useSettings } from '../lib/settings';
import { type Access, accessLabels, type Project, type ProjectColor, projectColors, type Section } from '../types';
import { ButtonMenu, type MenuEntry, RightClickMenu } from './Menu';
import { NavRow } from './NavRow';
import { dotIcons, folderIcons } from './ProjectIcon';
import { Scroll } from './Scroll';

const projectType = 'application/x-noted-project';
const sectionType = 'application/x-noted-section';
/** Stands for the projects without a section. */
const OTHERS = '';

/** Where something would land: in front of a project or section, or at the end of a section. */
interface Spot {
  section: string;
  before?: string;
}

interface Props {
  projects: Project[];
  sections: Section[];
  onSections: (sections: Section[]) => void;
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
  /** The findings of all projects are open. */
  findings: boolean;
  /** Missing when security research is off. */
  onFindings?: () => void;
  floating: boolean;
  /** Only icons fit. */
  folded: boolean;
  onToggle: () => void;
  onSetup: () => void;
  onSettings: () => void;
  onOpenTrash: () => void;
}

export function ProjectSidebar({
  projects,
  sections,
  onSections,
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
  findings,
  onFindings,
  floating,
  folded,
  onToggle,
  onSetup,
  onSettings,
  onOpenTrash,
}: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  /** The section that gets a name right now. A new one can start with a project. */
  const [naming, setNaming] = useState<{ id?: string; project?: string } | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const { aiEdits } = useSettings();
  const { groups, others } = group(sections, projects);
  const toReview = (project: Project) => project.pending + (aiEdits ? project.changed : 0);

  const label = (text: string) => folded && text;

  function rename(id: string) {
    if (folded) onToggle();
    setRenaming(id);
  }

  function nameSection(what: { id?: string; project?: string }) {
    if (folded) onToggle();
    setNaming(what);
  }

  const change = (id: string, part: Partial<Section>) =>
    onSections(sections.map((section) => (section.id === id ? { ...section, ...part } : section)));

  function addSection(name: string, project?: string) {
    const added = { id: crypto.randomUUID(), name: name.trim(), folded: false, projects: [] };
    const next = [...sections, added];
    onSections(project ? place(next, project, added.id) : next);
  }

  /** Two menu entries that move something one step. */
  function steps(ids: string[], id: string, move: (before?: string) => void): MenuEntry[] {
    const up = stepTarget(ids, id, -1);
    const down = stepTarget(ids, id, 1);
    return [
      ...(up === null ? [] : [{ label: 'Move up', icon: RiArrowUpLine, run: () => move(up) }]),
      ...(down === null ? [] : [{ label: 'Move down', icon: RiArrowDownLine, run: () => move(down) }]),
    ];
  }

  const menuOf = (section: Section): MenuEntry[] => [
    { label: 'Rename', icon: RiPencilLine, run: () => nameSection({ id: section.id }) },
    ...steps(
      sections.map(({ id }) => id),
      section.id,
      (before) => onSections(placeSection(sections, section.id, before)),
    ),
    { label: 'New section', icon: RiFolderAddLine, run: () => nameSection({}) },
    'line',
    {
      label: 'Remove section, keep projects',
      icon: RiDeleteBinLine,
      run: () => onSections(sections.filter((item) => item !== section)),
    },
  ];

  /** Where a dragged project or section would land. The upper half of a row or section is in front of it. */
  function spotAt(event: DragEvent, section: string, projectsHere: Project[]): Spot | null {
    const lower = (element: Element) => {
      const { top, height } = element.getBoundingClientRect();
      return event.clientY > top + height / 2;
    };
    const { types } = event.dataTransfer;
    if (types.includes(sectionType)) {
      const at = sections.findIndex(({ id }) => id === section);
      const before = at < 0 ? undefined : sections[lower(event.currentTarget) ? at + 1 : at]?.id;
      return before ? { section: before, before } : { section: OTHERS };
    }
    if (!types.includes(projectType)) return null;
    const row = (event.target as Element).closest<HTMLElement>('[data-project]');
    if (!section || !row) return { section };
    const at = projectsHere.findIndex(({ id }) => id === row.dataset.project);
    return { section, before: projectsHere[lower(row) ? at + 1 : at]?.id };
  }

  const dropOn = (section: string, projectsHere: Project[]) => ({
    onDragOver(event: DragEvent) {
      const next = spotAt(event, section, projectsHere);
      if (!next) return;
      event.preventDefault();
      setSpot(next);
    },
    onDragLeave(event: DragEvent) {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSpot(null);
    },
    onDrop(event: DragEvent) {
      const to = spotAt(event, section, projectsHere);
      if (!to) return;
      event.preventDefault();
      setSpot(null);
      const moved = event.dataTransfer.getData(sectionType);
      const project = event.dataTransfer.getData(projectType);
      if (moved) onSections(placeSection(sections, moved, to.before));
      else if (project) onSections(place(sections, project, section || null, to.before));
    },
  });

  function drag(event: DragEvent, type: string, id: string) {
    event.dataTransfer.setData(type, id);
    event.dataTransfer.effectAllowed = 'move';
  }

  const menu = (project: Project, inside?: { section: Section; projects: Project[] }): MenuEntry[] => [
    { label: 'Rename', icon: RiPencilLine, run: () => rename(project.id) },
    {
      label: 'Section',
      icon: RiLayoutLeftLine,
      items: [
        { label: 'None', checked: !inside, run: () => onSections(place(sections, project.id, null)) },
        ...sections.map((section) => ({
          label: section.name,
          checked: section === inside?.section,
          run: () => section !== inside?.section && onSections(place(sections, project.id, section.id)),
        })),
        'line',
        { label: 'New section', icon: RiAddLine, run: () => nameSection({ project: project.id }) },
      ],
    },
    ...(inside
      ? steps(
          inside.projects.map(({ id }) => id),
          project.id,
          (before) => onSections(place(sections, project.id, inside.section.id, before)),
        )
      : []),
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

  const row = (project: Project, inside?: { section: Section; projects: Project[] }) => (
    <li
      key={project.id}
      data-project={project.id}
      className={cx(
        'group/project relative rounded-2lg',
        inside && spot?.before === project.id && 'shadow-[0_-2px_0_var(--color-border-button-active)]',
      )}
    >
      {renaming === project.id ? (
        <NameField
          start={project.name}
          onSave={(name) => onRename(project.id, name)}
          onClose={() => setRenaming(null)}
        />
      ) : (
        <>
          <RightClickMenu entries={menu(project, inside)}>
            <NavRow
              icon={folderIcons[project.color]}
              selected={project.id === current && !findings}
              folded={label(project.name)}
              className="pr-9"
              draggable
              onDragStart={(event) => drag(event, projectType, project.id)}
              onDragEnd={() => setSpot(null)}
              onClick={() => onOpen(project.id)}
              onDoubleClick={() => rename(project.id)}
            >
              <span className="truncate">{project.name}</span>
            </NavRow>
          </RightClickMenu>
          {!folded && toReview(project) > 0 && (
            <Chip
              variant="caption"
              className="pointer-events-none absolute top-1.5 right-1.5 min-w-6 group-focus-within/project:opacity-0 group-hover/project:opacity-0"
              title={`${toReview(project)} to review`}
            >
              {toReview(project)}
            </Chip>
          )}
          {!folded && (
            <ButtonMenu entries={menu(project, inside)}>
              <Button
                variant="ghost"
                size="xs"
                iconOnly
                leadingIcon={RiMoreLine}
                className={cx(
                  'absolute top-1.5 right-1.5 opacity-0 group-hover/project:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100',
                  project.id === current && !findings && 'text-on-accent hover:bg-on-accent/20 active:bg-on-accent/30',
                )}
                aria-label={`Actions for ${project.name}`}
              />
            </ButtonMenu>
          )}
        </>
      )}
    </li>
  );

  return (
    <nav
      className={cx(
        'flex h-full flex-col bg-background-secondary-default',
        floating && 'overflow-hidden rounded-3xl border border-border-button-white p-[3px] shadow-sidebar',
      )}
      aria-label="Projects"
    >
      <div
        className={cx(
          'flex shrink-0 items-center gap-2 text-body-semibold',
          folded ? 'justify-center py-3' : 'h-14 px-4',
        )}
        data-tauri-drag-region
      >
        {!folded && (
          <>
            <img src={logo} alt="" className="size-5" />
            Noted
          </>
        )}
        {floating && (
          <Button
            variant="ghost"
            size="small"
            iconOnly
            leadingIcon={RiSideBarFill}
            className={cx(!folded && '-mr-2 ml-auto')}
            aria-label={folded ? 'Unfold the sidebar' : 'Fold the sidebar'}
            aria-expanded={!folded}
            title={`${folded ? 'Unfold' : 'Fold'} the sidebar (Ctrl+Shift+B)`}
            onClick={onToggle}
          />
        )}
      </div>
      <div className="grid gap-2 px-2 pb-4">
        {floating ? (
          <NavRow
            icon={RiSearchLine}
            folded={label('Search')}
            className="rounded-full bg-background-tertiary-default"
            title="Search and commands (Ctrl+K)"
            onClick={onSearch}
          >
            Search <Kbd className="ml-auto px-1.5">Ctrl K</Kbd>
          </NavRow>
        ) : (
          <Button
            variant="secondary"
            leadingIcon={RiSearchLine}
            className="w-full justify-start text-text-secondary *:last:flex-1"
            title="Search and commands (Ctrl+K)"
            onClick={onSearch}
          >
            Search <Kbd className="ml-auto px-1.5">Ctrl K</Kbd>
          </Button>
        )}
        {onFindings && projects.length > 0 && (
          <NavRow icon={RiBugLine} selected={findings} folded={label('Findings')} onClick={onFindings}>
            Findings
          </NavRow>
        )}
      </div>
      <Scroll className="px-2" surface="from-background-secondary-default">
        {groups.map((inside) => {
          const { section, projects: own } = inside;
          const waiting = own.reduce((sum, project) => sum + toReview(project), 0);
          return (
            <section
              key={section.id}
              aria-label={section.name}
              className={cx(
                'mb-3 rounded-2lg ring-2 ring-transparent ring-inset',
                folded && 'border-b border-border-button-default pb-2',
                spot?.section === section.id && !spot.before && 'ring-border-button-active',
                spot?.before === section.id && 'shadow-[0_-2px_0_var(--color-border-button-active)]',
              )}
              {...dropOn(section.id, own)}
            >
              {naming?.id === section.id ? (
                <NameField
                  label="Section name"
                  start={section.name}
                  onSave={async (name) => {
                    change(section.id, { name: name.trim() });
                    return true;
                  }}
                  onClose={() => setNaming(null)}
                />
              ) : (
                !folded && (
                  <div className="group/section flex items-center">
                    <RightClickMenu entries={menuOf(section)}>
                      <button
                        type="button"
                        draggable
                        aria-expanded={!section.folded}
                        className="flex min-w-0 flex-1 items-center gap-1 rounded-lg px-2 py-1 text-start text-body-2-medium text-text-tertiary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                        onClick={() => change(section.id, { folded: !section.folded })}
                        onDragStart={(event) => drag(event, sectionType, section.id)}
                        onDragEnd={() => setSpot(null)}
                      >
                        <span className="truncate">{section.name}</span>
                        {section.folded ? (
                          <RiArrowRightSLine className="size-4 shrink-0" aria-hidden />
                        ) : (
                          <RiArrowDownSLine className="size-4 shrink-0" aria-hidden />
                        )}
                        {section.folded && waiting > 0 && (
                          <Chip variant="caption" className="ml-auto min-w-6" title={`${waiting} to review`}>
                            {waiting}
                          </Chip>
                        )}
                      </button>
                    </RightClickMenu>
                    <ButtonMenu entries={menuOf(section)}>
                      <Button
                        variant="ghost"
                        size="xs"
                        iconOnly
                        leadingIcon={RiMoreLine}
                        className="mr-1.5 opacity-0 group-hover/section:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
                        aria-label={`Actions for the section ${section.name}`}
                      />
                    </ButtonMenu>
                  </div>
                )
              )}
              {/* there is no room to unfold a section between icons */}
              {(folded || !section.folded) && (
                <ul className="grid grid-cols-1 gap-1">
                  {own.map((project) => row(project, inside))}
                  {!own.length && !folded && (
                    <li className="px-2 py-1.5 text-body-2-regular text-text-tertiary">Drag projects here</li>
                  )}
                </ul>
              )}
            </section>
          );
        })}
        {naming && !naming.id && (
          <div className="mb-3">
            <NameField
              label="Section name"
              onSave={async (name) => {
                addSection(name, naming.project);
                return true;
              }}
              onClose={() => setNaming(null)}
            />
          </div>
        )}
        {!folded && (
          <div className="flex items-center justify-between pr-1.5 pb-1">
            <h2 className="px-2 text-body-2-medium text-text-tertiary">Projects</h2>
            {projects.length > 0 && (
              <Button
                variant="ghost"
                size="xs"
                iconOnly
                leadingIcon={RiFolderAddLine}
                aria-label="New section"
                title="New section"
                onClick={() => nameSection({})}
              />
            )}
          </div>
        )}
        <ul
          className={cx(
            'grid grid-cols-1 gap-1 rounded-2lg ring-2 ring-transparent ring-inset',
            spot?.section === OTHERS && 'ring-border-button-active',
          )}
          {...dropOn(OTHERS, others)}
        >
          {others.map((project) => row(project))}
          <li>
            {creating ? (
              <NameField onSave={onCreate} onClose={() => onCreating(false)} />
            ) : (
              <NavRow icon={RiAddLine} folded={label('New project')} onClick={() => onCreating(true)}>
                New project
              </NavRow>
            )}
          </li>
        </ul>
      </Scroll>
      <div className="grid shrink-0 gap-1 p-2">
        <NavRow icon={RiLinksLine} folded={label('Connect AI')} onClick={onSetup}>
          Connect AI
        </NavRow>
        <NavRow icon={RiDeleteBinLine} folded={label('Trash')} onClick={onOpenTrash}>
          Trash
        </NavRow>
        <NavRow icon={RiSettings3Line} folded={label('Settings')} onClick={onSettings}>
          Settings
        </NavRow>
      </div>
    </nav>
  );
}

interface NameFieldProps {
  label?: string;
  start?: string;
  onSave: (name: string) => Promise<boolean>;
  onClose: () => void;
}

function NameField({ label = 'Project name', start = '', onSave, onClose }: NameFieldProps) {
  const [name, setName] = useState(start);

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (name.trim() === start || (name.trim() && (await onSave(name)))) onClose();
  }

  return (
    <form onSubmit={save}>
      <InputBase
        autoFocus
        aria-label={label}
        placeholder={label}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onFocus={(event) => event.target.select()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
        onBlur={() => (start && name.trim() ? void save() : !name.trim() && onClose())}
      />
    </form>
  );
}
