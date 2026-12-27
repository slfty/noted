import { RiArrowRightSLine } from '@remixicon/react';
import { useEffect, useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { LinkButton } from '@/components/base/buttons/link-button';
import { api, errorText } from '../api';
import { dayText } from '../lib/dates';
import { groupFindings, isFinding, isUnanswered } from '../lib/findings';
import { type Note, type Project, reportLabels, severityLabels } from '../types';
import { Choice } from './Choice';
import { SeverityChip } from './FindingPicker';
import { ListRow } from './ListRow';
import { Page } from './Page';
import { StatusIcon } from './StatusPicker';

/** The findings of every project. */
export async function loadFindings(projects: Project[]) {
  const notes = await Promise.all(projects.map(({ id }) => api.notes(id)));
  return notes.flat().filter((note) => !note.pending && isFinding(note));
}

const everything = { project: 'all', weakness: 'all', severity: 'all', report: 'all' };
type Filter = typeof everything;

// kept while the app runs, so coming back from a note shows the same list
let last: Filter = everything;

interface Props {
  projects: Project[];
  onOpen: (note: Note) => void;
  onError: (message: string) => void;
}

/** Every vulnerability in one list. What still needs a report comes first. */
export function Findings({ projects, onOpen, onError }: Props) {
  const [findings, setFindings] = useState<Note[] | null>(null);
  const [filter, setFilter] = useState(last);

  useEffect(() => {
    let current = true;
    loadFindings(projects).then(
      (found) => current && setFindings(found),
      (error) => onError(errorText(error)),
    );
    return () => void (current = false);
  }, [projects]);

  function change(part: Partial<Filter>) {
    last = { ...filter, ...part };
    setFilter(last);
  }

  if (!findings) return null;

  const names = Object.fromEntries(projects.map(({ id, name }) => [id, name]));
  const types = [...new Set(findings.map((note) => note.weakness).filter(Boolean))].sort();
  const matches = (key: keyof Filter, value: string) => filter[key] === 'all' || filter[key] === (value || 'none');
  const shown = findings.filter(
    (note) =>
      matches('project', note.project) &&
      matches('weakness', note.weakness) &&
      matches('severity', note.severity) &&
      matches('report', note.report),
  );
  const filtered = Object.values(filter).some((value) => value !== 'all');
  const { '': open, ...sent } = reportLabels;

  return (
    <Page>
      <h1 className="text-title-1-semibold">Findings</h1>
      <p className="mt-1 text-body-regular text-text-secondary">Every vulnerability from all your projects.</p>

      {findings.length === 0 ? (
        <p className="max-w-[52ch] pt-6 text-body-regular text-text-secondary">
          Nothing here yet. Open a note and pick a vulnerability under its title. It then shows up here.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 pt-5">
          {projects.length > 1 && (
            <Choice
              label="Project"
              value={filter.project}
              options={{ all: 'All projects', ...names }}
              onChange={(project) => change({ project })}
            />
          )}
          <Choice
            label="Type"
            value={filter.weakness}
            options={{ all: 'All types', ...Object.fromEntries(types.map((type) => [type, type])) }}
            onChange={(weakness) => change({ weakness })}
          />
          <Choice
            className="w-36"
            label="Severity"
            value={filter.severity}
            options={{ all: 'Any severity', ...severityLabels, none: 'No severity' }}
            onChange={(severity) => change({ severity })}
          />
          <Choice
            className="w-36"
            label="Report"
            value={filter.report}
            options={{ all: 'Any report', none: open, ...sent }}
            onChange={(report) => change({ report })}
          />
        </div>
      )}

      {findings.length > 0 && shown.length === 0 && (
        <p className="pt-6 text-body-regular text-text-secondary">No findings match. </p>
      )}
      {filtered && findings.length > 0 && (
        <LinkButton size="small" className="mt-3" onClick={() => change(everything)}>
          Show all
        </LinkButton>
      )}

      {groupFindings(shown).map(({ report, notes }) => (
        <section key={report}>
          <h2 className="flex items-center gap-2 pt-7 pb-2.5 text-body-semibold">
            {reportLabels[report]} <Chip variant="caption">{notes.length}</Chip>
          </h2>
          <ul className="grid gap-1.5">
            {notes.map((note) => (
              <li key={`${note.project}/${note.id}`}>
                <ListRow
                  className="gap-3 rounded-xl bg-background-secondary-default px-4 py-3 hover:bg-background-secondary-hover"
                  onClick={() => onOpen(note)}
                >
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate">{note.title}</span>
                      <StatusIcon status={note.status} />
                    </span>
                    <span className="truncate text-body-2-regular text-text-secondary">
                      {[
                        note.weakness,
                        projects.length > 1 && names[note.project],
                        note.reported && `Sent ${dayText(note.reported)}`,
                        note.bounty,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  {isUnanswered(note) && <Chip variant="caption">No answer yet</Chip>}
                  <SeverityChip severity={note.severity} />
                  <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
                </ListRow>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}
