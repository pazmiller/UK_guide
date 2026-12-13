import { memberWebp } from './memberWebp';

async function preview(url: string, avatar: boolean) {
  const image = new window.Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, (avatar ? 192 : 960) / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  for (const factor of [1, 0.75, 0.5, 0.25]) {
    canvas.width = Math.max(1, Math.round(image.width * scale * factor));
    canvas.height = Math.max(1, Math.round(image.height * scale * factor));
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await memberWebp(canvas, 0.78);
    const src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (src.startsWith('data:image/webp;') && src.length <= (avatar ? 32000 : 119990)) return src;
  }
  throw new Error('Image unavailable');
}


export type Sharing = { listed:boolean; share_background:boolean; share_art:boolean; share_reviews:boolean };
export const defaults: Sharing = { listed:true, share_background:true, share_art:true, share_reviews:false };
type Photos = { avatar: {url:string}; background: {url:string}; art: {url:string}[] };

export async function cardImages(gallery: Photos, options: Pick<Sharing,'share_art'|'share_background'>) {
  return {
    card_avatar: gallery.avatar.url ? await preview(gallery.avatar.url,true) : null,
    card_background: options.share_background && gallery.background.url ? await preview(gallery.background.url,false) : null,
    card_art: options.share_art ? await Promise.all(gallery.art.filter(slot => slot.url).map(slot => preview(slot.url,false))) : [],
  };
}
