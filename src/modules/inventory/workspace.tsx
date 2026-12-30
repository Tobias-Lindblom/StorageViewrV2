'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon, ProgressBar } from '@/components/ui/visuals';
import { emptyDrafts, readDemoDrafts, removeDemoDrafts, writeDemoDrafts } from './drafts';
import type { Draft, Drafts } from './drafts';
import { demoScopeHeader, parseQuantity } from './model';
import type { CountCommand, Location, Progress, Receipt, ReceiptResponse, SaveResult, Simulation, VerifyResult } from './model';

type Screen = { kind: 'home' } | { kind: 'verify' } | { kind: 'expired'; uncertainSave: boolean } | { kind: 'count'; location: Location } |
  { kind: 'recovery'; code: string } | { kind: 'receipt'; receipt: Receipt };
type SaveStatus = 'idle' | 'saving' | 'unknown' | 'checking' | 'missing' | 'conflict' | 'invalid';

class DemoSessionExpired extends Error {}

async function request<T>(scope: string, body: object): Promise<T> {
  const response = await fetch('/demo/api', {
    method: 'POST', headers: { 'Content-Type': 'application/json', [demoScopeHeader]: scope }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) throw new DemoSessionExpired();
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}

const progressText = ({ completed, total }: Progress) => `${completed} av ${total} platser klara`;
const storageWarning = 'Lokal lagring är otillgänglig. Utkast och väntande kvitton kan försvinna vid omladdning eller lägesbyte.';

export function InventoryWorkspace({ initialProgress, scope }: { initialProgress: Progress; scope: string }) {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [progress, setProgress] = useState(initialProgress);
  const [drafts, setDrafts] = useState<Drafts>(emptyDrafts);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [simulation, setSimulation] = useState<Simulation>('normal');
  const draftsRef = useRef(drafts);
  const epoch = useRef(0);
  const busy = useRef(false);
  const focusTarget = useRef<HTMLElement | null>(null);
  const previousScreen = useRef<Screen['kind']>('home');
  const quantityInputs = useRef(new Map<string, HTMLInputElement>());

  function persist(next: Drafts) {
    draftsRef.current = next;
    setDrafts(next);
    try { writeDemoDrafts(scope, next); } catch { setStorageAvailable(false); }
  }

  function setDraft(place: string, draft: Draft) {
    persist({ active: place, byCode: { ...draftsRef.current.byCode, [place]: draft } });
  }

  function openPending(place: string) {
    persist({ ...draftsRef.current, active: place });
    setScreen({ kind: 'recovery', code: place });
    setStatus('unknown');
  }

  function advanceProgress(next: Progress) {
    setProgress((current) => next.completed > current.completed ? next : current);
  }

  function handleExpired(failure: unknown) {
    if (!(failure instanceof DemoSessionExpired)) return false;
    epoch.current++;
    busy.current = true;
    const uncertainSave = Object.values(draftsRef.current.byCode).some((draft) => !!draft.pending);
    const cleared = emptyDrafts();
    draftsRef.current = cleared;
    setDrafts(cleared);
    removeDemoDrafts(scope);
    setScreen({ kind: 'expired', uncertainSave });
    return true;
  }

  async function verify(placeCode: string, acceptRevision = false) {
    if (busy.current) return;
    setError('');
    const normalized = placeCode.trim().toUpperCase();
    const existing = draftsRef.current.byCode[normalized];
    if (existing?.pending) return openPending(normalized);
    const attempt = ++epoch.current;
    busy.current = true;
    setVerifying(true);
    try {
      const result = await request<VerifyResult>(scope, { action: 'verify', code: normalized });
      if (attempt !== epoch.current) return;
      if (result.kind !== 'verified') {
        setError(result.kind === 'completed' ? 'Platsen är redan räknad.' : 'Platskoden finns inte i Huvudlagret, Zon A. Kontrollera koden och försök igen.');
        return;
      }
      const { location } = result;
      const conflict = !acceptRevision && !!existing && (existing.conflict || existing.revision !== location.revision);
      setDraft(location.code, { values: existing?.values ?? {}, revision: conflict ? existing.revision : location.revision, conflict });
      advanceProgress(result.progress);
      setStatus(conflict ? 'conflict' : 'idle');
      setScreen({ kind: 'count', location });
    } catch (failure) {
      if (attempt === epoch.current && !handleExpired(failure)) setError('Det gick inte att verifiera platsen. Försök igen.');
    } finally {
      if (attempt === epoch.current) {
        busy.current = false;
        setVerifying(false);
      }
    }
  }

  const restore = useRef({ persist, verify });
  useEffect(() => {
    function invalidateRequest() { epoch.current++; }
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      try {
        const stored = readDemoDrafts(scope);
        restore.current.persist(stored);
        if (stored.active) {
          setCode(stored.active);
          setScreen({ kind: 'verify' });
          await restore.current.verify(stored.active);
        }
      } catch { setStorageAvailable(false); }
      if (active) setRestoring(false);
    });
    return () => { active = false; invalidateRequest(); };
  }, [scope]);

  useEffect(() => {
    if (restoring) return;
    if (screen.kind !== 'home' || previousScreen.current !== 'home') focusTarget.current?.focus();
    previousScreen.current = screen.kind;
  }, [restoring, screen.kind]);

  function navigate(kind: 'home' | 'verify') {
    epoch.current++;
    busy.current = false;
    persist({ ...draftsRef.current, active: null });
    setVerifying(false);
    setError('');
    setCode('');
    setStatus('idle');
    setSimulation('normal');
    setScreen({ kind });
  }

  function confirm(command: CountCommand, receipt: Receipt | undefined, latestProgress?: Progress) {
    if (!receipt || receipt.operationId !== command.operationId || receipt.code !== command.code) {
      setStatus('unknown');
      return;
    }
    const remaining = { ...draftsRef.current.byCode };
    delete remaining[command.code];
    persist({ active: null, byCode: remaining });
    advanceProgress(latestProgress ?? receipt.progress);
    setStatus('idle');
    setScreen({ kind: 'receipt', receipt });
  }

  async function send(command: CountCommand, fault: Simulation) {
    if (busy.current) return;
    const attempt = ++epoch.current;
    busy.current = true;
    setStatus('saving');
    try {
      const result = await request<SaveResult>(scope, { action: 'save', command, simulation: fault });
      if (attempt !== epoch.current) return;
      if (result.kind === 'saved') return confirm(command, result.receipt);
      const conflict = result.kind === 'conflict';
      setDraft(command.code, { ...draftsRef.current.byCode[command.code], pending: undefined, conflict });
      setStatus(conflict ? 'conflict' : 'invalid');
    } catch (failure) {
      if (attempt === epoch.current && !handleExpired(failure)) setStatus('unknown');
    } finally {
      if (attempt === epoch.current) busy.current = false;
    }
  }

  async function checkReceipt(command: CountCommand) {
    if (busy.current) return;
    const attempt = ++epoch.current;
    busy.current = true;
    setStatus('checking');
    try {
      const result = await request<ReceiptResponse>(scope, { action: 'receipt', operationId: command.operationId });
      if (attempt !== epoch.current) return;
      if (result.kind === 'saved') confirm(command, result.receipt, result.progress);
      else setStatus('missing');
    } catch (failure) {
      if (attempt === epoch.current && !handleExpired(failure)) setStatus('unknown');
    } finally {
      if (attempt === epoch.current) busy.current = false;
    }
  }

  function save(event: FormEvent, location: Location) {
    event.preventDefault();
    const draft = draftsRef.current.byCode[location.code];
    if (busy.current || !draft || draft.pending || draft.conflict) return;
    const quantities: Record<string, number> = {};
    for (const { id } of location.products) {
      const value = parseQuantity(draft.values[id] ?? '');
      if (value === null) return;
      quantities[id] = value;
    }
    const command = { operationId: crypto.randomUUID(), code: location.code, revision: draft.revision, quantities };
    setDraft(location.code, { ...draft, pending: command });
    setSimulation('normal');
    void send(command, simulation);
  }

  if (restoring) return <p role="status" className="muted">Kontrollerar lokalt utkast …</p>;

  if (screen.kind === 'expired') return (
    <div className="task-width">
      <section className="card task-card">
        <h1 tabIndex={-1} ref={(node) => { focusTarget.current = node; }}>Demosessionen har upphört</h1>
        <p className="muted">{screen.uncertainSave && 'Det gick inte att bekräfta om räkningen sparades. '}Gå till startsidan för att fortsätta.</p>
        <form action="/demo/session" method="post">
          <input type="hidden" name="scope" value={scope} />
          <button type="submit" className="button primary" name="intent" value="end">Till demosessionens start<Icon name="arrow" /></button>
        </form>
      </section>
    </div>
  );

  const pendingPlaces = Object.entries(drafts.byCode).filter(([, draft]) => draft.pending);
  if (screen.kind === 'home') return (
    <>
      <header className="page-heading"><h1 tabIndex={-1} ref={(node) => { focusTarget.current = node; }}>Mitt arbete</h1><p className="muted">Huvudlagret · Lagerarbete</p></header>
      <div className="work-grid">
        <section className="card hero work-hero" aria-labelledby="zone-title">
          <div className="eyebrow"><Icon name="clipboard" />Pågående inventering</div>
          <h2 id="zone-title">Zon A</h2>
          <ProgressBar value={progress.completed} total={progress.total} label="Inventeringens framsteg" />
          <div className="progress-meta"><span>{progressText(progress)}</span><strong>{Math.round(progress.completed / progress.total * 100)} %</strong></div>
          {progress.nextCode
            ? <button className="button hero-button" onClick={() => navigate('verify')}><Icon name="scan" />Verifiera nästa plats<Icon name="arrow" /></button>
            : <p role="status" className="complete-label"><Icon name="check" /> Alla platser i Zon A är räknade.</p>}
        </section>
        <section className="card work-aside">
          <span className="icon-tile"><Icon name="pin" /></span>
          <h2>{progress.nextCode ? 'Föreslagen plats' : 'Inventeringen är räknad'}</h2>
          {progress.nextCode && <><strong className="place-code">{progress.nextCode}</strong><p className="muted">Läs av koden på hyllans etikett för att öppna platsen.</p></>}
        </section>
        {pendingPlaces.length > 0 && <section className="card detail-card" aria-labelledby="pending-receipts-title">
          <header><h2 id="pending-receipts-title">Väntande kvitton</h2></header>
          <ul className="detail-body pending-receipts">
            {pendingPlaces.map(([place]) => <li key={place}>
              <button type="button" className="button secondary" onClick={() => openPending(place)}>
                <strong>{place}</strong><span>Öppna kvitto</span><Icon name="arrow" />
              </button>
            </li>)}
          </ul>
        </section>}
      </div>
      {!storageAvailable && <p className="notice" role="status">{storageWarning}</p>}
    </>
  );

  if (screen.kind === 'verify') return (
    <div className="task-width">
      <button className="button back-button" onClick={() => navigate('home')}><Icon name="back" />Mitt arbete</button>
      <section className="card task-card">
        <span className="icon-tile"><Icon name="scan" /></span>
        <h1>Verifiera plats</h1>
        <p className="muted">Ange koden på hyllans etikett i Huvudlagret, Zon A.</p>
        <form className="verify-form" onSubmit={(event) => { event.preventDefault(); void verify(code); }}>
          <label htmlFor="place-code">Platskod</label>
          <input id="place-code" ref={(node) => { focusTarget.current = node; }} value={code} onChange={(event) => { setCode(event.target.value); setError(''); }}
            placeholder={progress.nextCode ?? 'A-01-03'} autoComplete="off" autoCapitalize="characters" maxLength={24} required
            aria-invalid={!!error} aria-describedby={error ? 'place-error' : undefined} />
          {error && <p className="error-text" id="place-error" role="alert">{error}</p>}
          <button type="submit" className="button primary" disabled={verifying}>{verifying ? 'Verifierar …' : 'Verifiera kod'}<Icon name="arrow" /></button>
        </form>
      </section>
    </div>
  );

  if (screen.kind === 'receipt') {
    const receipt = screen.receipt;
    return (
      <div className="task-width">
        <button className="button back-button" onClick={() => navigate('home')}><Icon name="back" />Mitt arbete</button>
        <section className="card task-card receipt-card">
          <span className="receipt-icon"><Icon name="check" /></span>
          <h1 tabIndex={-1} ref={(node) => { focusTarget.current = node; }}>Plats sparad</h1>
          <p>Demokvitto för <strong>{receipt.code}</strong></p>
          <div className="receipt-progress">
            <strong>{progressText(progress)}</strong>
            <ProgressBar value={progress.completed} total={progress.total} label="Inventeringens framsteg" />
          </div>
          <p className="muted">Bokfört saldo är oförändrat.</p>
          {progress.nextCode && <div className="receipt-next"><span>Föreslagen nästa plats</span><strong>{progress.nextCode}</strong></div>}
          <button className="button primary" onClick={() => navigate(progress.nextCode ? 'verify' : 'home')}>
            <Icon name={progress.nextCode ? 'scan' : 'arrow'} />{progress.nextCode ? 'Verifiera nästa plats' : 'Till mitt arbete'}
          </button>
        </section>
      </div>
    );
  }

  const place = screen.kind === 'count' ? screen.location.code : screen.code;
  const draft = drafts.byCode[place];
  const products = screen.kind === 'count' ? screen.location.products : [];
  const count = products.filter(({ id }) => parseQuantity(draft?.values[id] ?? '') !== null).length;
  const pending = draft?.pending;
  const blocked = !!pending || status === 'conflict';

  return (
    <div className="task-width">
      <button className="button back-button" onClick={() => navigate('home')}><Icon name="back" />Mitt arbete</button>
      <section className="card task-card count-card">
        <div className="count-heading">
          <div><p className="muted">Huvudlagret · Zon A</p><h1 tabIndex={-1} ref={(node) => { focusTarget.current = node; }}>{place}</h1></div>
          {screen.kind === 'count' && <span className="badge"><Icon name="check" />Verifierad</span>}
        </div>
        {!storageAvailable && <p className="notice" role="status">{storageWarning}</p>}
        {(status === 'saving' || status === 'checking') && <p className="notice" role="status">{status === 'saving' ? 'Sparar räkningen …' : 'Kontrollerar kvittot …'}</p>}
        {(status === 'unknown' || status === 'missing') && pending && <div className="notice">
          <p role="status"><strong>{status === 'unknown' ? 'Okänt resultat' : 'Inget kvitto hittades'}</strong></p>
          <p>{status === 'unknown' ? 'Kontrollera kvittot för att se om platsen har sparats.' : 'Du kan kontrollera igen eller försöka spara samma räkning.'}</p>
          <button className="button secondary" onClick={() => void checkReceipt(pending)}>Kontrollera kvitto</button>
          {status === 'missing' && <button className="button secondary" onClick={() => void send(pending, 'normal')}>Försök spara igen</button>}
        </div>}
        {status === 'conflict' && <div className="notice">
          <p role="alert"><strong>Platsen har ändrats.</strong> Utkastet finns kvar. Verifiera platsen igen och kontrollera antalen innan du bekräftar.</p>
          <button className="button secondary" disabled={verifying} onClick={() => void verify(place, true)}>{verifying ? 'Verifierar …' : 'Kontrollera platsen igen'}</button>
        </div>}
        {status === 'invalid' && <p role="alert" className="notice">Räkningen kunde inte sparas. Kontrollera antalen och försök igen.</p>}
        {error && <p role="alert" className="error-text">{error}</p>}
        {screen.kind === 'count' && <form onSubmit={(event) => save(event, screen.location)}>
          <div className="count-progress">
            <strong aria-live="polite">{count} av {products.length} räknade</strong>
            <ProgressBar value={count} total={products.length} label="Räknade artiklar på platsen" />
          </div>
          <ul className="products">
            {products.map(({ id, name, image }) => {
              const value = draft?.values[id] ?? '';
              const invalid = !!value && parseQuantity(value) === null;
              return <li key={id}>
                <Image src={`/demo/photo/${image}`} alt="" width={64} height={64} unoptimized />
                <label htmlFor={`quantity-${id}`}><strong>{name}</strong><small>{id}</small></label>
                <input id={`quantity-${id}`} ref={(node) => { if (node) quantityInputs.current.set(id, node); else quantityInputs.current.delete(id); }}
                  type="text" inputMode="numeric" autoComplete="off" aria-label={`Antal ${name} ${id}`} value={value}
                  aria-invalid={invalid} aria-describedby={invalid ? `error-${id}` : undefined} disabled={blocked}
                  onChange={(event) => setDraft(place, { ...draft, values: { ...draft.values, [id]: event.target.value } })} />
                {invalid && <p className="error-text field-error" id={`error-${id}`}>Ange ett heltal från 0 till 9 007 199 254 740 991.</p>}
              </li>;
            })}
          </ul>
          {!pending && <p className="muted draft-label">{count || Object.values(draft?.values ?? {}).some(Boolean)
            ? storageAvailable ? 'Utkast · sparat i den här fliken' : 'Utkast · finns bara i den öppna vyn'
            : 'Räkna faktiskt antal. Ange 0 när artikeln saknas.'}</p>}
          <div className="count-actions">
            <button type="button" className="button secondary" disabled={blocked || count === products.length} onClick={() => {
              const uncounted = products.find(({ id }) => parseQuantity(draft.values[id] ?? '') === null);
              if (uncounted) quantityInputs.current.get(uncounted.id)?.focus();
            }}>Nästa oräknade</button>
            <button type="submit" className="button primary" disabled={blocked || count !== products.length}><Icon name="check" />Bekräfta och spara plats</button>
          </div>
          <details className="simulation">
            <summary>Felsimulering för demon</summary>
            <label htmlFor="demo-effect">Nästa sparförsök</label>
            <select id="demo-effect" value={simulation} disabled={blocked} onChange={(event) => setSimulation(event.target.value as Simulation)}>
              <option value="normal">Normalt svar</option><option value="lost">Tappat svar efter registrering</option>
              <option value="conflict">Ändrad revision</option><option value="late">Fördröjt svar</option>
            </select>
          </details>
        </form>}
      </section>
    </div>
  );
}
