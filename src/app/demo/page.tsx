import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Brand, Icon, ProgressBar } from '@/components/ui/visuals';
import { demoContext } from '@/modules/inventory/demo-inventory';
import { activeSession, adminSummary, demoEnabled } from '@/modules/inventory/demo-server';
import { Profile } from '@/modules/inventory/profile';
import { themeScript } from '@/modules/inventory/theme';
import { InventoryWorkspace } from '@/modules/inventory/workspace';

export const dynamic = 'force-dynamic';

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (!demoEnabled()) notFound();
  const session = await activeSession();
  if (!session) redirect('/');
  const { mode } = await searchParams;
  if (mode === 'admin' && session.role !== 'admin') notFound();
  const work = session.role === 'staff' || mode === 'work';
  const summary = work ? null : adminSummary(session);
  const progress = session.inventory.progress();
  const activity = session.inventory.activity();
  const percent = Math.round(progress.completed / progress.total * 100);

  return (
    <div className="app-shell">
      <script dangerouslySetInnerHTML={{ __html: themeScript(session.role) }} />
      <a className="skip-link" href="#main">Till innehållet</a>
      <aside className="sidebar">
        <Brand sidebar />
        <div className="nav-current" aria-current="page"><Icon name={work ? 'clipboard' : 'overview'} />{work ? 'Mitt arbete' : 'Översikt'}</div>
        {session.role === 'admin' && <Link className="nav-switch" prefetch={false} href={work ? '/demo' : '/demo?mode=work'}><Icon name="switch" />{work ? 'Byt till administration' : 'Byt till lagerarbete'}</Link>}
      </aside>
      <header className="app-header">
        <Brand />
        <div className="warehouse"><span className="icon-tile"><Icon name="warehouse" /></span><span><strong>{demoContext.warehouse}</strong><small>{demoContext.company}</small></span></div>
        <span className="demo-tag">Demo · exempeldata</span>
        <Profile role={session.role} work={work} scope={session.draftScope} />
      </header>
      <main id="main" className="app-main">
        {summary ? <>
          <header className="page-heading"><h1>Översikt</h1><p className="muted">{demoContext.warehouse} · Administration</p></header>
          <div className="dashboard-grid">
            <section className="card hero dashboard-hero" aria-labelledby="inventory-title">
              <div className="ring" style={{ '--percent': `${percent}%` } as React.CSSProperties}><span>{percent} %</span></div>
              <div className="hero-content">
                <p className="eyebrow">Pågående inventering</p><h2 id="inventory-title">{demoContext.zone}</h2>
                <p>{progress.completed} av {progress.total} platser klara</p>
              </div>
            </section>
            <section className="card metric"><span className="icon-tile"><Icon name="wallet" /></span><h2>Lagervärde</h2><strong>{summary.stockValue}</strong></section>
            <section className="card metric"><span className="icon-tile"><Icon name="box" /></span><h2>Produkter</h2><strong>{summary.productCount}</strong></section>
          </div>
          <div className="overview-details">
            <section className="card detail-card" aria-labelledby="current-inventory">
              <header><h2 id="current-inventory">Inventering i {demoContext.zone}</h2><span className="badge">{progress.nextCode ? 'Pågår' : 'Räknad'}</span></header>
              <div className="detail-body">
                <div className="detail-meta"><strong>{progress.nextCode ? `Nästa plats ${progress.nextCode}` : 'Alla platser är räknade'}</strong><span>{percent} %</span></div>
                <ProgressBar value={progress.completed} total={progress.total} label="Inventeringens framsteg" />
                <Link className="button primary" href="/demo?mode=work" prefetch={false}><Icon name="clipboard" />Öppna lagerarbete<Icon name="arrow" /></Link>
              </div>
            </section>
            <section className="card detail-card" aria-labelledby="activity-title">
              <header><h2 id="activity-title">Räknat i denna session</h2></header>
              <div className="detail-body">
                {activity.length ? <ul className="activity-list">{activity.map((code) => <li key={code}><span className="icon-tile"><Icon name="check" /></span><span><strong>{code}</strong><small>Plats sparad</small></span></li>)}</ul>
                  : <p className="muted">Här visas platser när du har fått ditt första demokvitto.</p>}
              </div>
            </section>
          </div>
        </> : <InventoryWorkspace key={session.draftScope} scope={session.draftScope} initialProgress={progress} />}
      </main>
    </div>
  );
}
