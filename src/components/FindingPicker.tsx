import { RiAlarmWarningLine, RiBugLine, RiExternalLinkLine, RiFlagLine, RiMailSendLine } from '@remixicon/react';
import { useState } from 'react';
import { Chip, type ChipColor } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { InputBase } from '@/components/base/input/input';
import { Select, SelectItem } from '@/components/base/select/select';
import { cx } from '@/utils/cx';
import { openLink } from '../api';
import { dayText } from '../lib/dates';
import { isFinding, isUnanswered, reportChange } from '../lib/findings';
import { type Note, type Report, reportLabels, type Severity, severityLabels, weaknesses } from '../types';
import { type Details, ReportDetails } from './ReportDetails';
import { Tip } from './Tip';
import { quiet } from './Toolbar';

type Finding = Pick<Note, 'weakness' | 'severity' | 'report'> & Details;

export const reportColors: Record<Report, string> = {
  '': 'text-foreground-icon-secondary',
  reported: 'text-next',
  confirmed: 'text-next',
  fixed: 'text-worked',
  declined: 'text-dead-end',
  duplicate: 'text-dead-end',
};

const severityChips: Record<Exclude<Severity, ''>, ChipColor> = {
  critical: 'rose',
  high: 'orange',
  medium: 'yellow',
  low: 'neutral',
};

const severityColors: Record<Severity, string> = {
  '': 'text-foreground-icon-secondary',
  critical: 'text-status-rose-text',
  high: 'text-status-orange-text',
  medium: 'text-status-yellow-text',
  low: 'text-foreground-icon-secondary',
};

export function SeverityChip({ severity }: { severity: Severity }) {
  if (!severity) return null;
  return (
    <Chip variant="caption" color={severityChips[severity]}>
      {severityLabels[severity]}
    </Chip>
  );
}

interface Props {
  value: Finding;
  onChange: (change: Partial<Finding>) => void;
}

/** What kind of vulnerability a note is about, how bad it is, and what happened to the report. */
export function FindingPicker({ value, onChange }: Props) {
  const [details, setDetails] = useState(false);
  const { severity, report, reported, report_link } = value;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <WeaknessPicker value={value.weakness} onChange={(weakness) => onChange({ weakness })} />
      {isFinding(value) && (
        <>
          <Select
            className="*:h-9"
            triggerClassName={quiet}
            aria-label="Severity"
            selectedKey={severity || 'none'}
            onSelectionChange={(key) => onChange({ severity: key === 'none' ? '' : (key as Severity) })}
            renderValue={
              <>
                <RiAlarmWarningLine className={cx('size-4', severityColors[severity])} aria-hidden />
                {severity ? severityLabels[severity] : 'Severity'}
              </>
            }
          >
            {[
              <SelectItem key="none" id="none">
                None
              </SelectItem>,
              ...Object.entries(severityLabels).map(([key, label]) => (
                <SelectItem key={key} id={key}>
                  {label}
                </SelectItem>
              )),
            ]}
          </Select>
          <Select
            className="*:h-9"
            triggerClassName={quiet}
            aria-label="Report"
            selectedKey={report || 'open'}
            onSelectionChange={(key) => {
              const next = key === 'open' ? '' : (key as Report);
              if (next !== report) onChange(reportChange(next, value));
            }}
            renderValue={
              <>
                <RiFlagLine className={cx('size-4', reportColors[report])} aria-hidden />
                {reportLabels[report]}
              </>
            }
          >
            {(Object.keys(reportLabels) as Report[]).map((key) => (
              <SelectItem key={key} id={key || 'open'}>
                {reportLabels[key]}
              </SelectItem>
            ))}
          </Select>
        </>
      )}
      {report && (
        <Tip label={isUnanswered(value) ? 'No answer yet. Time to ask again.' : 'Link, day and bounty'}>
          <Button
            variant="secondary"
            size="small"
            leadingIcon={RiMailSendLine}
            className={cx('h-9', quiet, isUnanswered(value) && 'text-next')}
            onClick={() => setDetails(true)}
          >
            {reported ? `Sent ${dayText(reported)}` : 'Add details'}
          </Button>
        </Tip>
      )}
      {report && report_link && (
        <Tip label="Open the report">
          <Button
            variant="secondary"
            size="small"
            iconOnly
            leadingIcon={RiExternalLinkLine}
            className={cx('size-9', quiet)}
            aria-label="Open the report"
            onClick={() => openLink(report_link)}
          />
        </Tip>
      )}
      {details && (
        <ReportDetails
          value={value}
          waiting={report === 'reported'}
          onSave={(change) => {
            setDetails(false);
            onChange(change);
          }}
          onClose={() => setDetails(false)}
        />
      )}
    </div>
  );
}

function WeaknessPicker({ value, onChange }: { value: string; onChange: (weakness: string) => void }) {
  const [typing, setTyping] = useState(false);
  const own = value && !weaknesses.includes(value) ? [value] : [];

  function save(name: string) {
    setTyping(false);
    if (name.trim()) onChange(name.trim());
  }

  if (typing) {
    return (
      <InputBase
        autoFocus
        className="w-44"
        aria-label="Your own type"
        placeholder="Your own type"
        maxLength={40}
        onBlur={(event) => save(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') save(event.currentTarget.value);
          if (event.key === 'Escape') setTyping(false);
        }}
      />
    );
  }
  return (
    <Select
      className="*:h-9"
      triggerClassName={quiet}
      aria-label="Vulnerability"
      selectedKey={value || 'none'}
      onSelectionChange={(key) => {
        if (key === 'own') setTyping(true);
        else onChange(key === 'none' ? '' : String(key));
      }}
      renderValue={
        <>
          <RiBugLine className="size-4 text-foreground-icon-secondary" aria-hidden />
          {value || 'Vulnerability'}
        </>
      }
    >
      {[
        <SelectItem key="none" id="none">
          None
        </SelectItem>,
        ...[...own, ...weaknesses].map((name) => (
          <SelectItem key={name} id={name}>
            {name}
          </SelectItem>
        )),
        <SelectItem key="own" id="own">
          Something else
        </SelectItem>,
      ]}
    </Select>
  );
}
