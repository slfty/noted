import { RiFileTextLine, RiFolderLine } from '@remixicon/react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/base/buttons/button';
import { AlertDialog, Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { api, errorText } from '../api';
import type { Project, Trashed } from '../types';

interface Props {
  projects: Project[];
  onClose: () => void;
  onError: (message: string) => void;
}

export function TrashDialog({ projects, onClose, onError }: Props) {
  const [items, setItems] = useState<Trashed[] | null>(null);
  const [asking, setAsking] = useState(false);

  const nameOf = (id: string) => projects.find((project) => project.id === id)?.name ?? id;

  async function run(action?: () => Promise<void>) {
    try {
      await action?.();
      setItems(await api.trashed());
    } catch (error) {
      onError(errorText(error));
    }
  }

  useEffect(() => void run(), []);

  const count = items?.length ?? 0;

  return (
    <Modal isOpen size="lg" onOpenChange={(open) => !open && onClose()}>
      <ModalHeader
        title="Trash"
        description={
          items && !count ? 'The trash is empty.' : 'Deleted notes and projects stay here until you empty it.'
        }
      />
      {count > 0 && (
        <ModalBody>
          <ul className="rounded-2xl bg-background-secondary-default">
            {items!.map((item) => {
              const Icon = item.is_project ? RiFolderLine : RiFileTextLine;
              return (
                <li key={item.key} className="flex items-center gap-3 py-2.5 pr-2.5 pl-4">
                  <Icon className="size-5 shrink-0 text-foreground-icon-secondary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body-medium text-text-primary">{item.title}</p>
                    <p className="truncate text-body-2-regular">
                      {item.is_project ? 'Project with all its notes' : `From ${nameOf(item.project)}`}
                    </p>
                  </div>
                  <Button variant="secondary" size="small" onClick={() => run(() => api.restore(item.key))}>
                    Restore
                  </Button>
                </li>
              );
            })}
          </ul>
        </ModalBody>
      )}
      <ModalFooter>
        {count > 0 && (
          <Button variant="secondary" className="text-text-destructive sm:mr-auto" onClick={() => setAsking(true)}>
            Empty trash
          </Button>
        )}
        <Button onClick={onClose}>Done</Button>
      </ModalFooter>
      <AlertDialog
        isOpen={asking}
        onOpenChange={setAsking}
        title="Delete everything in the trash?"
        description={`${count === 1 ? 'One item is' : `${count} items are`} deleted for good. You can't undo this.`}
        confirmLabel="Delete for good"
        onConfirm={() => run(api.emptyTrash)}
      />
    </Modal>
  );
}
