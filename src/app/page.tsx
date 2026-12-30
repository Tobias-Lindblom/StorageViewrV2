import { redirect } from 'next/navigation';
import { activeSession, demoEnabled } from '@/modules/inventory/demo-server';
import { Brand, Icon } from '@/components/ui/visuals';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  if (await activeSession()) redirect('/demo');
  return (
    <main className="landing" id="main">
      <div className="landing-content">
        <Brand />
        {demoEnabled() ? (
          <>
            <span className="badge">Demo · exempeldata</span>
            <h1>Prova inventering</h1>
            <p className="muted intro">Välj en testroll för att prova arbetet i Huvudlagret.</p>
            <form className="role-grid" action="/demo/session" method="post">
              <button className="card role-card" name="role" value="staff">
                <span className="icon-tile"><Icon name="box" /></span>
                <strong>Personal</strong>
                <span>Verifiera en plats, räkna artiklar och kontrollera kvittot.</span>
                <Icon name="arrow" />
              </button>
              <button className="card role-card" name="role" value="admin">
                <span className="icon-tile"><Icon name="overview" /></span>
                <strong>Administratör</strong>
                <span>Följ inventeringens framsteg och växla till lagerarbete.</span>
                <Icon name="arrow" />
              </button>
            </form>
          </>
        ) : <><h1>StorageViewr</h1><p className="muted">Demon är avstängd.</p></>}
      </div>
    </main>
  );
}
