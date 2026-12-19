let readingPrefetched = false;

export function prefetchReadingProgram(): void {
  if (readingPrefetched || typeof document === 'undefined') return;
  readingPrefetched = true;
  const assets: Array<{ href: string; as?: string; crossOrigin?: string; warmFetch?: boolean }> = [
    { href: '/reading-program.html', as: 'document', warmFetch: true },
    { href: '/reading-tailwind.css', as: 'style', warmFetch: true },
    { href: '/noor-bayan-data.js', as: 'script', warmFetch: true },
    { href: '/fonts/KFGQPC-Hafs.ttf?v=4', as: 'font', crossOrigin: 'anonymous', warmFetch: true },
    { href: '/fonts/KFGQPC-Hafs-Red.ttf?v=3', as: 'font', crossOrigin: 'anonymous', warmFetch: true },
    { href: '/fonts/NotoNaskhArabic-Bold.ttf', as: 'font', crossOrigin: 'anonymous' },
    { href: '/fonts/NotoNaskhArabic-Regular.ttf', as: 'font', crossOrigin: 'anonymous' },
    { href: '/fonts/AmiriQuranColored.ttf', as: 'font', crossOrigin: 'anonymous' },
    { href: '/fonts/Amiri-Regular.ttf', as: 'font', crossOrigin: 'anonymous' },
    { href: '/fonts/Amiri-Bold.ttf', as: 'font', crossOrigin: 'anonymous' },
  ];
  for (const asset of assets) {
    if (!document.head.querySelector(`link[rel="prefetch"][href="${asset.href}"]`)) {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = asset.href;
      if (asset.as) link.as = asset.as;
      if (asset.crossOrigin) link.crossOrigin = asset.crossOrigin;
      document.head.appendChild(link);
    }
    if (asset.warmFetch && typeof fetch === 'function') {
      void fetch(asset.href, { credentials: 'same-origin' }).catch(() => undefined);
    }
  }
}
