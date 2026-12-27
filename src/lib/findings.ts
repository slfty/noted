import { getLocalTimeZone, today } from '@internationalized/date';
import { type Note, type Report, reportLabels, type Severity, severityLabels } from '../types';

/** How long to wait for an answer before asking again. */
const patience = 14;

export const isFinding = (note: Pick<Note, 'weakness' | 'severity' | 'report'>) =>
  !!(note.weakness || note.severity || note.report);

const now = () => today(getLocalTimeZone());

/** A sent report that should have had an answer by now. */
export const isUnanswered = (note: Pick<Note, 'report' | 'remind'>, day = now().toString()) =>
  note.report === 'reported' && !!note.remind && note.remind <= day;

/** A new report state, with the days that go with it. */
export function reportChange(report: Report, note: Pick<Note, 'reported'>): Partial<Note> {
  if (report !== 'reported') return { report, remind: '' };
  return { report, reported: note.reported || now().toString(), remind: now().add({ days: patience }).toString() };
}

/** One line for lists, like "High XSS, reported". */
export function findingText({ weakness, severity, report }: Pick<Note, 'weakness' | 'severity' | 'report'>) {
  const name = [severity && severityLabels[severity], weakness].filter(Boolean).join(' ');
  return [name, reportLabels[report].toLowerCase()].filter(Boolean).join(', ');
}

const severities = Object.keys(severityLabels) as Severity[];
/** Unknown ones come last. */
const rank = ({ severity }: Note) => (severity ? severities.indexOf(severity) : severities.length);

/** Groups findings by what happened to the report. Those still to report come first, the worst on top. */
export function groupFindings(notes: Note[]) {
  const sorted = notes.toSorted((a, b) => rank(a) - rank(b) || b.created.localeCompare(a.created));
  return (Object.keys(reportLabels) as Report[])
    .map((report) => ({ report, notes: sorted.filter((note) => note.report === report) }))
    .filter((group) => group.notes.length > 0);
}
