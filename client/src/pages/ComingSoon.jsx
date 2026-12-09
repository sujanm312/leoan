import { Link } from 'react-router-dom';

export default function ComingSoon() {
  return (
    <div className="coming-soon">
      <p className="eyebrow">LEON</p>
      <h1 className="display">This page could not be found</h1>
      <p>The link may be old, or the page has moved.</p>
      <Link className="btn btn-outline-dark" to="/">Back to Home</Link>
    </div>
  );
}
