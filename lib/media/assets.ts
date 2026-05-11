import * as FileSystem from 'expo-file-system/legacy';
import type { ImagePickerAsset } from 'expo-image-picker';

export const ATTACHMENT_DIR = `${FileSystem.documentDirectory ?? ''}attachments/`;

export async function persistMediaAsset(asset: ImagePickerAsset) {
  await FileSystem.makeDirectoryAsync(ATTACHMENT_DIR, { intermediates: true });
  const extension = guessExtension(asset.uri, asset.mimeType, asset.type);
  const filename = `${asset.type ?? 'media'}_${Date.now()}${extension}`;
  const destination = `${ATTACHMENT_DIR}${filename}`;
  await FileSystem.copyAsync({ from: asset.uri, to: destination });
  const info = await FileSystem.getInfoAsync(destination, { size: true });

  return {
    localPath: destination,
    byteSize: typeof info.size === 'number' ? info.size : null,
  };
}

function guessExtension(uri: string, mimeType?: string | null, type?: string | null) {
  if (mimeType?.includes('mp4') || uri.includes('.mp4')) return '.mp4';
  if (mimeType?.includes('mov') || uri.includes('.mov')) return '.mov';
  if (mimeType?.includes('quicktime')) return '.mov';
  if (mimeType?.includes('jpeg') || mimeType?.includes('jpg')) return '.jpg';
  if (mimeType?.includes('png')) return '.png';
  if (uri.includes('.png')) return '.png';
  if (uri.includes('.jpg') || uri.includes('.jpeg')) return '.jpg';
  if (type === 'video') return '.mp4';
  return '.jpg';
}
