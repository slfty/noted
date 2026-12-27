import { toast } from '@/components/base/toast/toast';
import { api, errorText } from '../api';

const id = 'update';
/** Another id, because pressing a button closes its own message. */
const progress = 'update-progress';
/** Asked once per start, so "Later" really means later. */
let asked = '';

async function install(save: () => Promise<unknown>) {
  toast('Downloading the update', { id: progress, duration: Infinity, dismissible: false });
  try {
    await api.downloadUpdate();
    await save();
    await api.installUpdate();
  } catch (error) {
    toast.error('The update did not work', { id: progress, description: errorText(error) });
  }
}

/** Looks for a new version and asks before installing it. */
export async function findUpdate(save: () => Promise<unknown>) {
  const version = await api.checkUpdate();
  if (!version || version === asked) return;
  asked = version;
  toast(`Noted ${version} is available`, {
    id,
    description: 'Your notes are saved first. Then Noted updates and opens again.',
    duration: Infinity,
    actions: [{ label: 'Later', variant: 'secondary' }, { label: 'Update now', variant: 'primary', onClick: () => void install(save) }],
  });
}

/** Asks again even after "Later", and says so when there is nothing new. */
export async function findUpdateNow(save: () => Promise<unknown>) {
  asked = '';
  try {
    await findUpdate(save);
    if (!asked) toast('You have the newest version.', { id });
  } catch (error) {
    toast.error('Could not look for updates', { id, description: errorText(error) });
  }
}
