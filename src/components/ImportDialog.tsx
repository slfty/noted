import { RiSearchLine } from '@remixicon/react';
import { useState } from 'react';
import { Chip } from '@/components/base/badges/chip';
import { Button } from '@/components/base/buttons/button';
import { Checkbox } from '@/components/base/checkbox/checkbox';
import { InputBase } from '@/components/base/input/input';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@/components/base/modal/modal';
import { isAsset, type SavedRequest } from '../lib/requests';

interface Props {
  requests: SavedRequest[];
  /** Where the notes go. */
  project: string;
  onImport: (requests: SavedRequest[]) => Promise<unknown>;
  onClose: () => void;
}

const longestList = 300;

/** Picks which requests of a file become notes. */
export function ImportDialog({ requests, project, onImport, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [assets, setAssets] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<SavedRequest>>(new Set());
  const [busy, setBusy] = useState(false);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = requests.filter((request) => {
    const text = `${request.method} ${request.url} ${request.status}`.toLowerCase();
    return (assets || !isAsset(request)) && words.every((word) => text.includes(word));
  });
  const hidden = requests.filter(isAsset).length;
  const all = found.length > 0 && found.every((request) => chosen.has(request));
  const some = found.some((request) => chosen.has(request));

  function choose(some: SavedRequest[], on: boolean) {
    const next = new Set(chosen);
    for (const request of some) on ? next.add(request) : next.delete(request);
    setChosen(next);
  }

  async function add() {
    setBusy(true);
    // in the order of the file, not of the clicks
    await onImport(requests.filter((request) => chosen.has(request)));
    setBusy(false);
  }

  return (
    <Modal isOpen size="xl" isDismissable={!busy} onOpenChange={(open) => !open && !busy && onClose()}>
      <ModalHeader
        title="Import requests"
        description={`Each one becomes a note in ${project}. They can contain cookies and passwords.`}
      />
      <ModalBody className="grid gap-3">
        <InputBase
          leadingIcon={RiSearchLine}
          aria-label="Search requests"
          placeholder="Search by address, method or status"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 px-3">
          <Checkbox isSelected={all} isIndeterminate={some && !all} onChange={(on) => choose(found, on)}>
            {`Select all ${found.length}`}
          </Checkbox>
          {hidden > 0 && (
            <Checkbox isSelected={assets} onChange={setAssets}>
              Show pictures, styles and scripts
            </Checkbox>
          )}
        </div>
        <ul aria-label="Requests" className="h-[45vh] overflow-y-auto rounded-2xl bg-background-secondary-default p-1.5">
          {found.slice(0, longestList).map((request, index) => {
            const { host, pathname, search } = URL.parse(request.url) ?? { host: '', pathname: request.url, search: '' };
            return (
              <li key={index} className="rounded-2lg px-3 py-2 hover:bg-background-secondary-hover">
                <Checkbox
                  className="flex w-full [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1"
                  isSelected={chosen.has(request)}
                  onChange={(on) => choose([request], on)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Chip variant="caption" className="font-mono">
                      {request.method}
                    </Chip>
                    <span className="min-w-0 flex-1 truncate" title={request.url}>
                      <span className="text-text-secondary">{host}</span>
                      {pathname}
                      {search}
                    </span>
                    <span className="text-text-secondary tabular-nums">{request.status || ''}</span>
                  </span>
                </Checkbox>
              </li>
            );
          })}
          {found.length > longestList && (
            <li className="px-3 py-2 text-body-2-regular text-text-secondary">
              {found.length - longestList} more. Search to find them.
            </li>
          )}
          {found.length === 0 && (
            <li className="px-3 py-2 text-body-2-regular text-text-secondary">No requests match.</li>
          )}
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={busy || chosen.size === 0} onClick={add}>
          {busy ? 'Importing' : chosen.size === 1 ? 'Import 1 request' : `Import ${chosen.size} requests`}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
