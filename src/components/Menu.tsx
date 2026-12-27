import { RiCheckLine, type RemixiconComponentType } from '@remixicon/react';
import type { ReactElement } from 'react';
import { Menu, MenuTrigger, Popover, Pressable } from 'react-aria-components';
import {
  ContextMenu,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSubmenu,
  ContextMenuTrigger,
} from '@/components/base/context-menu/context-menu';
import {
  MENU_ITEMS_CONTAINER,
  MENU_POPOVER_COMPACT,
  MENU_POPOVER_SURFACE,
} from '@/components/base/dropdown/menu-styles';
import { cx } from '@/utils/cx';
import { afterClosing } from '../lib/afterClosing';

export interface MenuItem {
  label: string;
  icon?: RemixiconComponentType;
  shortcut?: string;
  danger?: boolean;
  checked?: boolean;
  run?: () => void;
  /** Opens a second menu instead. */
  items?: MenuEntry[];
}

export type MenuEntry = MenuItem | 'line';

const showEntries = (entries: MenuEntry[]): ReactElement[] =>
  entries.map((entry, index) => {
    if (entry === 'line') return <ContextMenuSeparator key={index} />;
    const { label, icon, shortcut, danger, checked, run, items } = entry;
    if (items) {
      return (
        <ContextMenuSubmenu key={label} label={label} icon={icon}>
          {showEntries(items)}
        </ContextMenuSubmenu>
      );
    }
    return (
      <ContextMenuItem
        key={label}
        icon={icon}
        shortcut={shortcut}
        variant={danger ? 'danger' : 'default'}
        aria-label={checked ? `${label}, selected` : undefined}
        textValue={label}
        onAction={afterClosing(run)}
      >
        <span className="flex items-center justify-between gap-4">
          {label}
          {checked && <RiCheckLine className="size-4" aria-hidden />}
        </span>
      </ContextMenuItem>
    );
  });

interface MenuProps {
  entries: MenuEntry[];
  /** The button that opens the menu, or the area to right-click. */
  children: ReactElement<Record<string, unknown>, string>;
}

export function ButtonMenu({ entries, children }: MenuProps) {
  return (
    <MenuTrigger>
      <Pressable>{children}</Pressable>
      <Popover placement="bottom end" offset={4} className={cx(MENU_POPOVER_SURFACE, MENU_POPOVER_COMPACT, 'min-w-52')}>
        <Menu className={MENU_ITEMS_CONTAINER}>{showEntries(entries)}</Menu>
      </Popover>
    </MenuTrigger>
  );
}

export function RightClickMenu({ entries, children }: MenuProps) {
  return (
    <ContextMenuTrigger>
      {children}
      <ContextMenu>{showEntries(entries)}</ContextMenu>
    </ContextMenuTrigger>
  );
}
