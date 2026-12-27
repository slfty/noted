import { parseDate } from '@internationalized/date';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { CloseButton } from '@/components/base/buttons/close-button';
import { DatePicker } from '@/components/base/date-picker/date-picker';
import { Input } from '@/components/base/input/input';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import type { Note } from '../types';

export type Details = Pick<Note, 'report_link' | 'reported' | 'bounty' | 'remind'>;

interface Props {
  value: Details;
  /** Only a report without an answer needs a reminder. */
  waiting: boolean;
  onSave: (details: Details) => void;
  onClose: () => void;
}

const withScheme = (link: string) => (!link || /^https?:\/\//i.test(link) ? link : `https://${link}`);

/** Where a report is, when it was sent and what it paid. */
export function ReportDetails({ value, waiting, onSave, onClose }: Props) {
  const [link, setLink] = useState(value.report_link);
  const [reported, setReported] = useState(value.reported);
  const [bounty, setBounty] = useState(value.bounty);
  const [remind, setRemind] = useState(value.remind);
  const report_link = withScheme(link.trim());
  const wrong = !!report_link && !URL.canParse(report_link);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!wrong) onSave({ report_link, reported, bounty: bounty.trim(), remind });
  }

  return (
    <Modal isOpen size="sm" onOpenChange={(open) => !open && onClose()}>
      <form className="contents" onSubmit={save}>
        <ModalHeader title="Report details" />
        <ModalBody className="grid gap-4">
          <Input
            label="Link"
            placeholder="https://"
            value={link}
            onChange={setLink}
            isInvalid={wrong}
            errorMessage="This is not a web address."
          />
          <Day label="Sent on" value={reported} onChange={setReported} />
          <Input label="Bounty" placeholder="500 €" maxLength={40} value={bounty} onChange={setBounty} />
          {waiting && <Day label="Remind me on, if nobody answers" value={remind} onChange={setRemind} />}
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={wrong}>
            Save
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function Day({ label, value, onChange }: { label: string; value: string; onChange: (day: string) => void }) {
  return (
    <div className="grid justify-items-start gap-1">
      <span className="text-body-medium text-text-primary">{label}</span>
      <div className="flex items-center gap-1.5">
        <DatePicker
          aria-label={label}
          value={value ? parseDate(value) : null}
          onChange={(day) => onChange(day?.toString() ?? '')}
        />
        {value && <CloseButton aria-label={`Clear: ${label}`} onClick={() => onChange('')} />}
      </div>
    </div>
  );
}
