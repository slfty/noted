import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { api, errorText } from '../api';
import type { Handoff } from '../types';

interface Props {
  project: string;
  isPrivate: boolean;
  ids: string[];
  onClose: () => void;
  onSent: () => void;
  onError: (message: string) => void;
}

export function SendDialog({ project, isPrivate, ids, onClose, onSent, onError }: Props) {
  const [handoff, setHandoff] = useState<Handoff | null>(null);

  // only once, so the preview does not change while someone reads it
  useEffect(() => {
    api.preview(project, ids).then(setHandoff, (error) => {
      onError(errorText(error));
      onClose();
    });
  }, []);

  async function send() {
    if (!handoff) return;
    try {
      await api.send(project, handoff.text);
      onSent();
    } catch (error) {
      onError(errorText(error));
    }
  }

  const masked = handoff?.masked
    ? `${handoff.masked} ${handoff.masked === 1 ? 'secret was' : 'secrets were'} hidden.`
    : 'No secrets were recognized.';

  return (
    <Modal isOpen size="lg" onOpenChange={(open) => !open && onClose()}>
      <ModalHeader title="Send to AI" description={`${masked} Check the text, because unusual ones can be missed.`} />
      <ModalBody>
        <pre
          className="h-[44vh] min-h-32 overflow-auto rounded-2xl bg-background-secondary-default p-4 whitespace-pre-wrap text-text-primary wrap-anywhere select-text"
          tabIndex={0}
        >
          {handoff?.text ?? 'Preparing'}
        </pre>
      </ModalBody>
      <ModalFooter>
        <p className="mr-auto text-body-2-regular text-text-secondary">
          {isPrivate
            ? 'Paste it into a chat. Connected AIs can’t read it, because this project is private.'
            : 'Paste it into a chat, or tell a connected AI to read your sent notes.'}
        </p>
        <Button disabled={!handoff} onClick={send}>
          Copy
        </Button>
      </ModalFooter>
    </Modal>
  );
}
