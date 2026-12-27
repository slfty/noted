import type { Project, Section } from '../types';

export interface Group {
  section: Section;
  projects: Project[];
}

/** Puts the projects under their sections. The others keep the order they came in. */
export function group(sections: Section[], projects: Project[]): { groups: Group[]; others: Project[] } {
  const left = new Map(projects.map((project) => [project.id, project]));
  const groups = sections.map((section) => ({
    section,
    projects: section.projects.flatMap((id) => {
      const project = left.get(id);
      left.delete(id);
      return project ?? [];
    }),
  }));
  return { groups, others: [...left.values()] };
}

function insert<T>(list: T[], item: T, before: number) {
  return before < 0 ? [...list, item] : [...list.slice(0, before), item, ...list.slice(before)];
}

/** Moves a project into a section, in front of another project or to the end. Without a section it leaves the one it is in. */
export function place(sections: Section[], project: string, to: string | null, before?: string): Section[] {
  if (project === before) return sections;
  return sections.map((section) => {
    const projects = section.projects.filter((id) => id !== project);
    if (section.id !== to) return projects.length === section.projects.length ? section : { ...section, projects };
    return { ...section, projects: insert(projects, project, before ? projects.indexOf(before) : -1) };
  });
}

/** Moves a section in front of another one, or to the end. */
export function placeSection(sections: Section[], id: string, before?: string): Section[] {
  const moving = sections.find((section) => section.id === id);
  if (!moving || id === before) return sections;
  const others = sections.filter((section) => section !== moving);
  return insert(others, moving, before ? others.findIndex((section) => section.id === before) : -1);
}

/** What an item has to go in front of to move one step. Undefined is the end, null means it can't move that way. */
export function stepTarget(ids: string[], id: string, step: 1 | -1): string | undefined | null {
  const at = ids.indexOf(id);
  if (at < 0 || !(at + step in ids)) return null;
  return ids[step < 0 ? at - 1 : at + 2];
}
