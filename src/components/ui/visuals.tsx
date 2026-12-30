import Image from 'next/image';

const paths = {
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  back: 'M20 12H5m6-6-6 6 6 6',
  box: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5M12 12v9m-4-15.75 8 4.5',
  check: 'm5 12 4 4L19 6',
  chevron: 'm6 9 6 6 6-6',
  clipboard: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v5H9zM8 13h8m-8 4h6',
  overview: 'M4 4h7v7H4zm9 0h7v4h-7zm0 6h7v10h-7zm-9 3h7v7H4z',
  pin: 'M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  scan: 'M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4m3-3h10',
  switch: 'M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 20v-1a7 5 0 0 1 14 0v1',
  wallet: 'M20 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2m-4-8h5v8h-5a4 4 0 0 1 0-8Zm0 4h1',
  warehouse: 'M3 21V8l9-5 9 5v13M3 21h18m-14 0V10h10v11M7 14h10m-10 4h10',
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

export function Brand({ sidebar = false }: { sidebar?: boolean }) {
  return (
    <span className={`brand${sidebar ? ' brand-sidebar' : ''}`}>
      {!sidebar && <Image className="brand-light" src="/brand/wordmark-light.svg" alt="StorageViewr" width={794} height={132} unoptimized />}
      <Image className="brand-dark" src="/brand/wordmark-dark.svg" alt="StorageViewr" width={794} height={132} unoptimized />
    </span>
  );
}

export function ProgressBar({ value, total, label }: { value: number; total: number; label: string }) {
  return <progress className="progress-bar" aria-label={label} value={value} max={total} />;
}
