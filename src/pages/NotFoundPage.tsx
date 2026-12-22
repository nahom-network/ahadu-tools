import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { usePalette } from '../context/PaletteContext';

export function NotFoundPage() {
  const { openPalette } = usePalette();
  return (
    <section className="notfound">
      <div className="container notfound-inner">
        <span className="tag tag--lime">
          <Compass size={13} aria-hidden="true" /> Wrong drawer
        </span>
        <p className="notfound-code" aria-hidden="true">
          404
        </p>
        <h1>This tool isn’t on the bench.</h1>
        <p className="notfound-copy">
          The page you were looking for doesn’t exist, moved, or may have been a mistyped link. The shelf is still
          fully stocked.
        </p>
        <div className="notfound-actions">
          <Link to="/" className="btn btn--primary">
            <ArrowLeft size={17} aria-hidden="true" /> Back to Ahadu
          </Link>
          <button type="button" className="btn btn--outline" onClick={openPalette}>
            Find a tool
          </button>
        </div>
      </div>
    </section>
  );
}
