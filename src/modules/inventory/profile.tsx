'use client';

import Link from 'next/link';
import { useId, useSyncExternalStore } from 'react';
import { Icon } from '@/components/ui/visuals';
import { removeDemoDrafts } from './drafts';
import type { Role } from './model';
import { themeKey } from './theme';

type Theme = 'system' | 'light' | 'dark';
const themeLabels: Record<Theme, string> = { system: 'Följ systemet', light: 'Ljust', dark: 'Mörkt' };
const themeEvent = 'storageviewr-theme';

function subscribe(notify: () => void) {
  window.addEventListener(themeEvent, notify);
  return () => window.removeEventListener(themeEvent, notify);
}

export function Profile({ role, work, scope }: { role: Role; work: boolean; scope: string }) {
  const settingsId = useId();
  const roleLabel = role === 'admin' ? 'Administratör' : 'Personal';
  const theme = useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme ?? 'system', () => 'system');

  function chooseTheme(value: Theme) {
    if (value === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', value);
    try { localStorage.setItem(themeKey(role), value); } catch { /* The theme still works for this view. */ }
    window.dispatchEvent(new Event(themeEvent));
  }

  return (
    <details className="profile" onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
      <summary className="profile-trigger" aria-controls={settingsId}>
        <span className="avatar" aria-hidden="true"><Icon name="user" /></span>
        <span className="profile-label"><strong>Min profil</strong><small>{roleLabel}</small></span>
        <Icon name="chevron" />
      </summary>
      <div className="profile-menu card" id={settingsId}>
        <div><strong>{role === 'admin' ? 'Demoadministratör' : 'Demopersonal'}</strong><p className="muted">Nordverk AB</p></div>
        {role === 'admin' && <div className="profile-mode"><strong>Arbetsläge</strong>
          <Link className="button secondary" prefetch={false} href={work ? '/demo' : '/demo?mode=work'} onClick={(event) => {
            event.currentTarget.closest('details')?.removeAttribute('open');
          }}><Icon name="switch" />{work ? 'Byt till administration' : 'Byt till lagerarbete'}</Link>
        </div>}
        <fieldset className="theme-options">
          <legend>Utseende</legend>
          {(Object.keys(themeLabels) as Theme[]).map((value) => (
            <label key={value}>
              <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => chooseTheme(value)} />
              {themeLabels[value]}
            </label>
          ))}
        </fieldset>
        <form action="/demo/session" method="post" onSubmit={() => removeDemoDrafts(scope)}>
          <input type="hidden" name="scope" value={scope} />
          <button type="submit" className="button secondary" name="intent" value="end">Avsluta demosession</button>
        </form>
      </div>
    </details>
  );
}
