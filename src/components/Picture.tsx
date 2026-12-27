import { useEffect, useState } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { CloseButton } from '@/components/base/buttons/close-button';
import { api } from '../api';

/** A screenshot inside a note. A click shows it large. */
export function Picture({ name, label }: { name: string; label: string }) {
  const [address, setAddress] = useState('');
  const [missing, setMissing] = useState(false);
  const [large, setLarge] = useState(false);

  useEffect(() => {
    let current = true;
    let made = '';
    api.image(name).then(
      (image) => {
        if (current) setAddress((made = URL.createObjectURL(image)));
      },
      () => current && setMissing(true),
    );
    return () => {
      current = false;
      URL.revokeObjectURL(made);
    };
  }, [name]);

  if (missing) return <span className="text-body-2-regular text-text-secondary">This picture is missing.</span>;
  if (!address) return null;
  return (
    // clicks in the large view must not start editing the note
    <span onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="my-1 block max-w-full overflow-hidden rounded-2xl border outline-none hover:border-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
        aria-label={`Show large: ${label}`}
        onClick={() => setLarge(true)}
      >
        <img src={address} alt={label} draggable={false} className="block max-h-[70vh] max-w-full" />
      </button>
      <ModalOverlay
        isOpen={large}
        onOpenChange={setLarge}
        isDismissable
        className="fixed inset-0 z-100 flex items-center justify-center bg-black/80 p-10"
      >
        <Modal className="relative">
          <Dialog aria-label={label} className="outline-none">
            <img
              src={address}
              alt={label}
              draggable={false}
              className="max-h-[calc(100vh-5rem)] max-w-[calc(100vw-5rem)] rounded-xl bg-background-full object-contain"
            />
            <CloseButton
              aria-label="Close"
              className="absolute top-2 right-2 bg-background-full"
              onClick={() => setLarge(false)}
            />
          </Dialog>
        </Modal>
      </ModalOverlay>
    </span>
  );
}
