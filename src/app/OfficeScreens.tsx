import { QgLogo } from '@/ui/QgLogo';
import { signOut } from './actions';

function Screen({ message, retry }: { message: string; retry?: boolean }) {
  return (
    <main className="qg-missing">
      <div className="hq-card">
        <QgLogo size={48} />
        <p role="alert">{message}</p>
        {retry && (
          // rechargement complet voulu (relance les lectures serveur), pas une navigation client
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a className="cbtn" href="/">
            Recharger
          </a>
        )}
        <form action={signOut}>
          <button type="submit" className="cbtn ghost">
            Se déconnecter
          </button>
        </form>
      </div>
    </main>
  );
}

/** Compte connecté sans ligne `accounts` (ou ligne invalide). */
export function AccountMissing() {
  return <Screen message="Ce compte n’est rattaché à aucun agent du QG. Demande à Maxime de créer ta ligne dans « accounts »." />;
}

/** Lecture Supabase en échec : rien n'est affiché à partir de données incomplètes. */
export function ReadError() {
  return <Screen message="Lecture impossible, réessaie dans un instant." retry />;
}
