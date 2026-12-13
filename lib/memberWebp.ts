// Some browsers silently export PNG when asked for WebP.
export async function memberWebp(canvas: HTMLCanvasElement, quality: number) {
  const native = await new Promise<Blob | null>(resolve =>
    canvas.toBlob(resolve, 'image/webp', quality)
  ).catch(() => null);
  if (native?.type === 'image/webp') return native;

  try {
    const { default: encode } = await import('@jsquash/webp/encode.js');
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const bytes = await encode(pixels, { quality: Math.round(quality * 100) });
    return new Blob([bytes], { type: 'image/webp' });
  } catch {
    throw new Error('浏览器无法完成图片编码，请刷新后重试或换一个浏览器。');
  }
}
