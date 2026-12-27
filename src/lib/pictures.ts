import { api } from '../api';

const types = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export const pictureTypes = types.join(',');

export const picturesIn = (data: DataTransfer) => [...data.files].filter((file) => types.includes(file.type));

export const pictureLink = (name: string) => `![Screenshot](../.images/${name})`;

export function pictureName(address: string) {
  return address.match(/^\.\.\/\.images\/([\w-]+\.(?:png|jpg|gif|webp))$/)?.[1] ?? null;
}

/** Stores the pictures next to the notes and returns the text that shows them. */
export async function savePictures(files: File[]) {
  const links = [];
  for (const file of files) links.push(pictureLink(await api.saveImage(file)));
  return links.join('\n\n');
}
