
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import "../../styles/Auth.css";

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    identifier: "",
    password: ""
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await login(form.identifier, form.password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-logo">HX</div>
        <p className="brand-label">HELLO XERO'S</p>
        <h1>Connect.<br />Chat. Call.</h1>
        <p className="brand-description">
          Your world, your people, all in one place.
        </p>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <p className="auth-eyebrow">WELCOME BACK</p>
          <h2>Sign in</h2>
          <p className="auth-subtitle">
            Continue your conversations with your people.
          </p>

          <form onSubmit={handleSubmit}>
            <label>Username or Email</label>
            <input
              type="text"
              name="identifier"
              placeholder="Enter username or email"
              value={form.identifier}
              onChange={handleChange}
              required
            />

            <label>Password</label>
            <input
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              required
            />

            {error && <p className="auth-error">{error}</p>}

            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="auth-switch">
            Don't have an account? <Link to="/signup">Create account</Link>
          </p>
        </div>
      </section>
    </main>
  );
}

export default Login;
