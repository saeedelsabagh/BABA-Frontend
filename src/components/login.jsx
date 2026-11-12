import { MuiInput } from "./MuiControls.jsx";
import { Button } from "@mui/material";

import { useState } from "react";

export default function Login() {
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();

    // واجهة تسجيل الدخول فقط، من غير ربط بالـ Backend حاليًا
    console.log("Login form submitted");
  };

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <div className="login-logo">B</div>
          <h1>BABA</h1>
          <p>Welcome back!</p>
        </div>

        <div className="login-heading">
          <h2>Sign in to your account</h2>
          <p>Enter your details to continue.</p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label htmlFor="email">Email address</label>
            <MuiInput
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="login-field">
            <div className="login-password-label">
              <label htmlFor="password">Password</label>
              <Button
                className="login-forgot"
                type="button"
                onClick={() => alert("استعادة كلمة المرور غير متاحة حاليًا.")}
              >
                Forgot password?
              </Button>
            </div>

            <div className="login-password-input">
              <MuiInput
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />

              <Button
                type="button"
                className="login-show-password"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </Button>
            </div>
          </div>

          <label className="login-remember">
            <MuiInput type="checkbox" name="remember" />
            <span>Remember me</span>
          </label>

          <Button className="login-submit" type="submit">
            Sign In
          </Button>
        </form>

        <div className="login-footer">
          <span>© {new Date().getFullYear()} BABA. All rights reserved.</span>
        </div>
      </section>
    </main>
  );
}
