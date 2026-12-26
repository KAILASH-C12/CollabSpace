import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { BrandLogo } from "../components/BrandLogo";
import { useAuthStore } from "../store/authStore";

export function AuthPage() {
  const location = useLocation();
  const isRegister = location.pathname === "/register";
  const navigate = useNavigate();
  const { register, login, status, error, clearError, token } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
  });

  useEffect(() => {
    clearError();
  }, [isRegister, clearError]);

  useEffect(() => {
    if (token) {
      const destination = location.state?.from?.pathname || "/workspace";
      navigate(destination, { replace: true });
    }
  }, [token, navigate, location.state]);

  function update(event) {
    setValues((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function submit(event) {
    event.preventDefault();
    const success = isRegister ? await register(values) : await login(values);
    if (success) {
      const destination = location.state?.from?.pathname || "/workspace";
      navigate(destination, { replace: true });
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-visual" aria-label="HangClub introduction">
        <BrandLogo className="auth-brand" />
        <div className="auth-visual-copy">
          <p className="auth-kicker">One shared space</p>
          <h1>Where teams do their best work together.</h1>
          <p>
            Organize conversations, stay in sync, and keep momentum across every
            project.
          </p>
        </div>
        <div className="presence-preview" aria-hidden="true">
          <span className="presence-avatar avatar-indigo">AK</span>
          <span className="presence-avatar avatar-blue">JM</span>
          <span className="presence-avatar avatar-rose">SL</span>
          <span className="presence-count">8 online</span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <BrandLogo className="auth-brand" />
        </div>
        <form className="auth-card" onSubmit={submit}>
          <div className="auth-heading">
            <p className="auth-kicker">
              {isRegister ? "Create your account" : "Welcome back"}
            </p>
            <h2>{isRegister ? "Join HangClub" : "Sign in to your workspace"}</h2>
          </div>

          {error && (
            <div className="form-alert" role="alert">
              <span aria-hidden="true">!</span>
              {error}
            </div>
          )}

          {isRegister && (
            <label className="field">
              <span>Full name</span>
              <input
                name="name"
                type="text"
                autoComplete="name"
                value={values.name}
                onChange={update}
                placeholder="Alex Morgan"
                minLength={2}
                maxLength={80}
                required
              />
            </label>
          )}

          <label className="field">
            <span>Email address</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={update}
              placeholder="you@company.com"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <span className="password-control">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                value={values.password}
                onChange={update}
                placeholder={isRegister ? "At least 8 characters" : "Enter your password"}
                minLength={isRegister ? 8 : 1}
                maxLength={72}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
          </label>

          <button className="primary-button" type="submit" disabled={status === "loading"}>
            {status === "loading" ? (
              <>
                <span className="spinner spinner-dark" />
                {isRegister ? "Creating account..." : "Signing in..."}
              </>
            ) : isRegister ? (
              "Create account"
            ) : (
              "Sign in"
            )}
          </button>

          <p className="auth-switch">
            {isRegister ? "Already have an account?" : "New to HangClub?"}{" "}
            <Link to={isRegister ? "/login" : "/register"}>
              {isRegister ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
