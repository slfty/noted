import { RiCheckboxBlankLine, RiCloseLine, RiSubtractLine } from '@remixicon/react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Button } from '@/components/base/buttons/button';
import { inApp } from '../api';

const shape = 'h-9 w-11 rounded-none';

export function WindowButtons() {
  if (!inApp) return null;
  const app = getCurrentWindow();
  return (
    <div className="fixed top-0 right-0 z-10 flex">
      <Button
        variant="ghost"
        size="small"
        iconOnly
        leadingIcon={RiSubtractLine}
        className={shape}
        aria-label="Minimize"
        onClick={() => app.minimize()}
      />
      <Button
        variant="ghost"
        size="xs"
        iconOnly
        leadingIcon={RiCheckboxBlankLine}
        className={shape}
        aria-label="Maximize"
        onClick={() => app.toggleMaximize()}
      />
      <Button
        variant="ghost"
        size="small"
        iconOnly
        leadingIcon={RiCloseLine}
        className={`${shape} hover:bg-red-600 hover:text-white`}
        aria-label="Close"
        onClick={() => app.close()}
      />
    </div>
  );
}
