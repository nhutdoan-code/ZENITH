import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="container empty-state">
      <h1 style={{ fontSize: 72, margin: 0 }}>404</h1>
      <p>This page doesn't exist.</p>
      <Link to="/" className="btn btn-primary">
        Back to home
      </Link>
    </div>
  );
}
