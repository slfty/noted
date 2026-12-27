import {
  RiAddLine,
  RiComputerLine,
  RiKeyboardLine,
  RiPaletteLine,
  RiQuillPenLine,
  RiSparklingLine,
  RiSubtractLine,
  type RemixiconComponentType,
} from '@remixicon/react';
import { type KeyboardEvent, useEffect, useState } from 'react';
import { SettingsCard, SettingsRow, SettingsSectionLabel } from '@/components/application/settings/settings-rows';
import { Button } from '@/components/base/buttons/button';
import { Kbd } from '@/components/base/kbd/kbd';
import { Modal, ModalHeader } from '@/components/base/modal/modal';
import { SegmentedControl, SegmentedControlItem } from '@/components/base/segmented-control/segmented-control';
import { Switch } from '@/components/base/switch/switch';
import { TooltipTrigger } from '@/components/base/tooltip/tooltip';
import { api, errorText } from '../api';
import {
  type Accent,
  accents,
  changeSettings,
  defaults,
  resizeText,
  type Settings,
  textSizes,
  useSettings,
} from '../lib/settings';
import { Choice } from './Choice';
import { NavRow } from './NavRow';
import { Scroll } from './Scroll';
import { TipText } from './Tip';

export type SettingsTab = 'general' | 'look' | 'writing' | 'ai' | 'keys';

interface Props {
  tab: SettingsTab;
  onClose: () => void;
  onResetColumns: () => void;
  onUpdate: () => Promise<void>;
  onError: (message: string) => void;
}

const tabs: { id: SettingsTab; label: string; icon: RemixiconComponentType }[] = [
  { id: 'general', label: 'General', icon: RiComputerLine },
  { id: 'look', label: 'Appearance', icon: RiPaletteLine },
  { id: 'writing', label: 'Writing', icon: RiQuillPenLine },
  { id: 'ai', label: 'AI', icon: RiSparklingLine },
  { id: 'keys', label: 'Shortcuts', icon: RiKeyboardLine },
];

const shortcuts: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Everywhere',
    keys: [
      ['Command palette', 'Ctrl K'],
      ['New note', 'Ctrl N'],
      ['Edit the open note', 'Ctrl Enter'],
      ['Duplicate the open note', 'Ctrl D'],
      ['Show or hide projects', 'Ctrl Shift B'],
      ['Settings', 'Ctrl ,'],
      ['Text size', 'Ctrl + / - / 0'],
    ],
  },
  {
    title: 'In the note list',
    keys: [
      ['Next or previous note', 'Up / Down'],
      ['Select several notes', 'Ctrl Click'],
      ['Move to trash', 'Delete'],
    ],
  },
  {
    title: 'While writing',
    keys: [
      ['Add a screenshot', 'Ctrl V'],
      ['Heading', 'Ctrl H'],
      ['Bold', 'Ctrl B'],
      ['Italic', 'Ctrl I'],
      ['Strikethrough', 'Ctrl Shift X'],
      ['Code', 'Ctrl E'],
      ['Code block', 'Ctrl Shift E'],
      ['Link', 'Ctrl Shift K'],
      ['Link to another note', '[['],
      ['Numbered list', 'Ctrl Shift 7'],
      ['Bullet list', 'Ctrl Shift 8'],
      ['Checklist', 'Ctrl Shift 9'],
      ['Move a list item in or out', 'Tab / Shift Tab'],
      ['Finish writing', 'Ctrl Enter'],
    ],
  },
];

const colorNames: Record<Accent, string> = {
  black: 'Black and white',
  blue: 'Blue',
  violet: 'Violet',
  pink: 'Pink',
  orange: 'Orange',
  teal: 'Teal',
};

function ColorChoice({ value, onChange }: { value: Accent; onChange: (value: Accent) => void }) {
  return (
    <SegmentedControl
      aria-label="Color"
      selectedKeys={[value]}
      onSelectionChange={(keys) => onChange([...keys][0] as Accent)}
    >
      {(Object.keys(accents) as Accent[]).map((accent) => (
        <TooltipTrigger key={accent} delay={400}>
          <SegmentedControlItem id={accent} aria-label={colorNames[accent]} className="h-7 px-1.5">
            <span
              className="size-4 rounded-full bg-text-primary"
              style={{ background: accents[accent] ?? undefined }}
            />
          </SegmentedControlItem>
          <TipText label={colorNames[accent]} />
        </TooltipTrigger>
      ))}
    </SegmentedControl>
  );
}

const keyName = (code: string) => code.replace(/^(Key|Digit)/, '');

/** Press the button, then the new keys. */
function ShortcutButton({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [waiting, setWaiting] = useState(false);

  function keyDown(event: KeyboardEvent) {
    if (!waiting) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return setWaiting(false);
    if (['Control', 'Shift', 'Alt', 'AltGraph', 'Meta'].includes(event.key)) return;
    if (!event.ctrlKey && !event.altKey) return;
    const held = [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift'].filter(Boolean);
    setWaiting(false);
    onChange([...held, keyName(event.code)].join('+'));
  }

  return (
    <Button
      variant="secondary"
      size="small"
      className="min-w-44"
      aria-label={`Quick note shortcut, ${value}`}
      onClick={() => setWaiting(true)}
      onBlur={() => setWaiting(false)}
      onKeyDown={keyDown}
    >
      {waiting ? 'Press the new keys' : value.replaceAll('+', ' ')}
    </Button>
  );
}

export function SettingsDialog({ tab: start, onClose, onResetColumns, onUpdate, onError }: Props) {
  const settings = useSettings();
  const [tab, setTab] = useState(start);
  const [startup, setStartup] = useState(false);
  const [version, setVersion] = useState('');
  const [looking, setLooking] = useState(false);
  const report = (error: unknown) => onError(errorText(error));

  useEffect(() => {
    api.startsWithWindows().then(setStartup, () => {});
    api.setup().then(
      (setup) => setVersion(setup.version),
      () => {},
    );
  }, []);

  async function changeStartup(enabled: boolean) {
    try {
      await api.setStartWithWindows(enabled);
      setStartup(enabled);
    } catch (error) {
      report(error);
    }
  }

  async function lookForUpdate() {
    setLooking(true);
    await onUpdate();
    setLooking(false);
  }

  async function changeShortcut(shortcut: string) {
    try {
      await api.setShortcut(shortcut);
      changeSettings({ shortcut });
    } catch (error) {
      report(error);
    }
  }

  async function changeBackground(background: boolean) {
    try {
      await api.setBackground(background);
      changeSettings({ background });
    } catch (error) {
      report(error);
    }
  }

  type Switches =
    | 'research'
    | 'formatBar'
    | 'smartPaste'
    | 'spelling'
    | 'wordCount'
    | 'aiEdits'
    | 'updates'
    | 'mascot'
    | 'puffAi'
    | 'puffWrites';
  const toggle = (key: Switches, label: string) => (
    <Switch aria-label={label} isSelected={!!settings[key]} onChange={(on) => changeSettings({ [key]: on })} />
  );

  function resetLook() {
    const { theme, accent, sidebar, font, textSize, pageWidth }: Settings = defaults;
    changeSettings({ theme, accent, sidebar, font, textSize, pageWidth });
    onResetColumns();
  }

  return (
    <Modal isOpen size="xl" className="gap-0 py-0" onOpenChange={(open) => !open && onClose()}>
      <ModalHeader title="Settings" className="pt-4 pb-1" />
      <div className="flex h-[min(480px,70vh)]">
        <nav aria-label="Settings" className="grid w-48 shrink-0 content-start gap-1 p-2">
          {tabs.map(({ id, label, icon }) => (
            <NavRow key={id} icon={icon} selected={id === tab} onClick={() => setTab(id)}>
              {label}
            </NavRow>
          ))}
        </nav>
        <Scroll key={tab} className="pt-2 pr-4 pb-4 pl-2">
          {tab === 'general' && (
            <SettingsCard className="*:border-b-0">
              <SettingsRow
                label="Security research"
                description="Track vulnerabilities, write bug reports and import requests."
              >
                {toggle('research', 'Security research')}
              </SettingsRow>
              <SettingsRow label="Start with Windows" description="Open Noted when you sign in.">
                <Switch aria-label="Start with Windows" isSelected={startup} onChange={changeStartup} />
              </SettingsRow>
              <SettingsRow
                label="Keep running when closed"
                description="Quick notes keep working. Find Noted next to the clock."
              >
                <Switch
                  aria-label="Keep running when closed"
                  isSelected={settings.background}
                  onChange={changeBackground}
                />
              </SettingsRow>
              <SettingsRow
                label="Quick note shortcut"
                description="Works in every app. Click, then press the new keys."
              >
                <ShortcutButton value={settings.shortcut} onChange={changeShortcut} />
              </SettingsRow>
              <SettingsRow label="Look for updates" description="Asks GitHub now and then. You decide when to install.">
                {toggle('updates', 'Look for updates')}
              </SettingsRow>
              <SettingsRow label="Version" description={version && `You have Noted ${version}.`}>
                <Button variant="secondary" size="small" disabled={looking} onClick={lookForUpdate}>
                  Check now
                </Button>
              </SettingsRow>
              <SettingsRow label="Notes folder" description="Your notes are Markdown files on this computer.">
                <Button variant="secondary" size="small" onClick={() => api.openFolder().catch(report)}>
                  Open folder
                </Button>
              </SettingsRow>
            </SettingsCard>
          )}

          {tab === 'look' && (
            <SettingsCard className="*:border-b-0">
              <SettingsRow label="Theme">
                <Choice
                  label="Theme"
                  value={settings.theme}
                  options={{ system: 'Same as Windows', light: 'Light', dark: 'Dark' }}
                  onChange={(theme) => changeSettings({ theme })}
                />
              </SettingsRow>
              <SettingsRow label="Color" description="For buttons, switches, links and the open project.">
                <ColorChoice value={settings.accent} onChange={(accent) => changeSettings({ accent })} />
              </SettingsRow>
              <SettingsRow label="Sidebar" description="The floating one folds to icons instead of hiding.">
                <Choice
                  label="Sidebar"
                  value={settings.sidebar}
                  options={{ simple: 'Simple', floating: 'Floating' }}
                  onChange={(sidebar) => changeSettings({ sidebar })}
                />
              </SettingsRow>
              <SettingsRow label="Note font">
                <Choice
                  label="Note font"
                  value={settings.font}
                  options={{ sans: 'Sans', serif: 'Serif', mono: 'Mono' }}
                  onChange={(font) => changeSettings({ font })}
                />
              </SettingsRow>
              <SettingsRow label="Text size">
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="small"
                    iconOnly
                    leadingIcon={RiSubtractLine}
                    aria-label="Smaller text"
                    disabled={settings.textSize <= textSizes.min}
                    onClick={() => resizeText(-1)}
                  />
                  <output className="w-12 text-center text-body-medium tabular-nums">{settings.textSize} px</output>
                  <Button
                    variant="secondary"
                    size="small"
                    iconOnly
                    leadingIcon={RiAddLine}
                    aria-label="Larger text"
                    disabled={settings.textSize >= textSizes.max}
                    onClick={() => resizeText(1)}
                  />
                </div>
              </SettingsRow>
              <SettingsRow label="Page width" description="How wide a line of text can get.">
                <Choice
                  label="Page width"
                  value={settings.pageWidth}
                  options={{ normal: 'Normal', wide: 'Wide', full: 'Full width' }}
                  onChange={(pageWidth) => changeSettings({ pageWidth })}
                />
              </SettingsRow>
              <SettingsRow label="Reset" description="Go back to the original look and column sizes.">
                <Button variant="secondary" size="small" onClick={resetLook}>
                  Reset appearance
                </Button>
              </SettingsRow>
            </SettingsCard>
          )}

          {tab === 'writing' && (
            <SettingsCard className="*:border-b-0">
              <SettingsRow label="Formatting bar" description="Buttons for bold, lists, code and more.">
                {toggle('formatBar', 'Formatting bar')}
              </SettingsRow>
              <SettingsRow label="Smart paste" description="Format requests, code and logs when you paste them.">
                {toggle('smartPaste', 'Smart paste')}
              </SettingsRow>
              <SettingsRow label="Check spelling" description="Underline words that may be wrong.">
                {toggle('spelling', 'Check spelling')}
              </SettingsRow>
              <SettingsRow label="Word count">{toggle('wordCount', 'Word count')}</SettingsRow>
            </SettingsCard>
          )}

          {tab === 'ai' && (
            <SettingsCard className="*:border-b-0">
              <SettingsRow label="Show AI edits" description="Point out which notes an AI wrote or changed.">
                {toggle('aiEdits', 'Show AI edits')}
              </SettingsRow>
              <SettingsRow label="Show Puff" description="The helper in the corner that searches your notes.">
                {toggle('mascot', 'Show Puff')}
              </SettingsRow>
              <SettingsRow label="Chat window" description="Puff as a blue cloud, or a normal panel.">
                <Choice
                  label="Chat window"
                  value={settings.puffStyle}
                  options={{ cloud: 'Cloud', panel: 'Normal panel' }}
                  onChange={(puffStyle) => changeSettings({ puffStyle })}
                />
              </SettingsRow>
              <SettingsRow
                label="Puff uses Claude Code"
                description="Puff can then answer you. Your question and notes from shared projects go to Anthropic. Never from private ones."
              >
                {toggle('puffAi', 'Puff uses Claude Code')}
              </SettingsRow>
              {settings.puffAi && (
                <>
                  <SettingsRow
                    label="Let Puff change things"
                    description="Write and change notes and create projects, when you ask for it. The AI access of a project still counts."
                  >
                    {toggle('puffWrites', 'Let Puff change things')}
                  </SettingsRow>
                  <SettingsRow label="Model" description="Larger models are slower and use more of your plan.">
                    <Choice
                      label="Model"
                      value={settings.puffModel}
                      options={{ auto: 'Automatic', haiku: 'Haiku', sonnet: 'Sonnet', opus: 'Opus' }}
                      onChange={(puffModel) => changeSettings({ puffModel })}
                    />
                  </SettingsRow>
                  <SettingsRow label="Answers">
                    <Choice
                      label="Answers"
                      value={settings.puffLength}
                      options={{ short: 'Short', detailed: 'Detailed' }}
                      onChange={(puffLength) => changeSettings({ puffLength })}
                    />
                  </SettingsRow>
                </>
              )}
            </SettingsCard>
          )}

          {tab === 'keys' &&
            shortcuts.map(({ title, keys }) => (
              <section key={title} className="grid gap-2 pb-5">
                <SettingsSectionLabel>{title}</SettingsSectionLabel>
                <SettingsCard className="*:border-b-0">
                  {keys.map(([label, combination]) => (
                    <SettingsRow key={label} label={label}>
                      <Kbd className="px-2">{combination}</Kbd>
                    </SettingsRow>
                  ))}
                </SettingsCard>
              </section>
            ))}
        </Scroll>
      </div>
    </Modal>
  );
}
