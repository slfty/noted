import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { api, errorText } from '../api';
import { aiApps } from '../lib/connect';
import type { Setup } from '../types';
import { Choice } from './Choice';
import { CopyButton } from './CopyButton';

interface Props {
  onClose: () => void;
  onError: (message: string) => void;
}

const names = Object.fromEntries(aiApps.map(({ id, name }) => [id, name]));

export function SetupDialog({ onClose, onError }: Props) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [id, setId] = useState(aiApps[0].id);
  const app = aiApps.find((item) => item.id === id)!;
  const text = setup ? app.text(setup.program) : '';

  useEffect(() => {
    api.setup().then(setSetup, (error) => onError(errorText(error)));
  }, [onError]);

  return (
    <Modal isOpen size="lg" onOpenChange={(open) => !open && onClose()}>
      <ModalHeader title="Connect AI" description="Noted works with every AI app that supports local MCP servers." />
      <ModalBody className="grid gap-4">
        <Choice label="AI app" className="w-60" value={id} options={names} onChange={setId} />
        <p>{app.how}</p>
        <div className="relative">
          <pre className="max-h-[40vh] overflow-auto rounded-2xl bg-background-secondary-default p-4 pr-12 whitespace-pre-wrap text-text-primary wrap-anywhere select-text">
            {text}
          </pre>
          <CopyButton key={id} className="absolute top-3 right-3" text={() => text} />
        </div>
        <ul className="grid list-disc gap-1.5 pl-4">
          <li>Projects are private until you change “AI access” under “Where was I?”.</li>
          <li>With edit access, an AI can write, change and trash notes. You can undo all of it.</li>
          <li>Recognized secrets are hidden before an AI reads anything.</li>
          <li>AI websites can't reach it, because it only runs on this computer.</li>
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button onClick={onClose}>Done</Button>
      </ModalFooter>
    </Modal>
  );
}
