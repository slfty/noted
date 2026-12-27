import { expect, test } from 'bun:test';
import type { Project, Section } from '../types';
import { group, place, placeSection, stepTarget } from './sections';

const section = (id: string, ...projects: string[]): Section => ({ id, name: id, folded: false, projects });
const project = (id: string) => ({ id, name: id }) as Project;
const ids = (list: { id: string }[]) => list.map(({ id }) => id).join('');

const sections = [section('1', 'a', 'gone', 'b'), section('2', 'c', 'a')];

test('projects show up once, in the order of their section', () => {
  const { groups, others } = group(sections, ['d', 'c', 'b', 'a', 'e'].map(project));
  expect(groups.map((item) => ids(item.projects))).toEqual(['ab', 'c']);
  expect(ids(others)).toBe('de');
});

test('projects move between sections', () => {
  const lists = (list: Section[]) => list.map((item) => item.projects.join(' '));
  expect(lists(place(sections, 'c', '1', 'b'))).toEqual(['a gone c b', 'a']);
  expect(lists(place(sections, 'd', '2'))).toEqual(['a gone b', 'c a d']);
  expect(lists(place(sections, 'a', null))).toEqual(['gone b', 'c']);
  expect(place(sections, 'a', '1', 'a')).toBe(sections);
});

test('sections move, and nothing gets lost', () => {
  const list = ['1', '2', '3'].map((id) => section(id));
  expect(ids(placeSection(list, '3', '1'))).toBe('312');
  expect(ids(placeSection(list, '1'))).toBe('231');
  expect(placeSection(list, '2', '2')).toBe(list);
  expect(placeSection(list, 'nope')).toBe(list);
});

test('one step up or down', () => {
  const list = ['1', '2', '3'];
  const move = (id: string, step: 1 | -1) => {
    const before = stepTarget(list, id, step);
    return before === null
      ? null
      : ids(
          placeSection(
            list.map((item) => section(item)),
            id,
            before,
          ),
        );
  };
  expect(move('1', 1)).toBe('213');
  expect(move('2', 1)).toBe('132');
  expect(move('3', -1)).toBe('132');
  expect(move('1', -1)).toBeNull();
  expect(move('3', 1)).toBeNull();
});
