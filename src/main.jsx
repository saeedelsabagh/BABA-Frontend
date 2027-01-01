import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import { Moon, Sun } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import AuthGate from "./components/AuthGate.jsx";
import { installButtonActionGuard } from "./buttonActionGuard.jsx";
import "./style.css";
import "./responsive.css";

const initialMode = (() => {
  try {
    return localStorage.getItem("baba.theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
})();
document.documentElement.dataset.theme = initialMode;

function makeTheme(mode) {
  const dark = mode === "dark";
  return createTheme({
    direction: "rtl",
    palette: {
      mode,
      primary: { main: dark ? "#84b3ff" : "#2459d6" },
      background: { default: dark ? "#0b1424" : "#f4f6fa", paper: dark ? "#152238" : "#ffffff" },
      text: { primary: dark ? "#e7effb" : "#17243a", secondary: dark ? "#aec0d7" : "#697991" },
    },
    typography: {
      fontFamily: '"Cairo", "Tahoma", "Arial", sans-serif',
      fontSize: 16,
      button: { fontSize: "1rem", fontWeight: 700, textTransform: "none" },
    },
    components: {
      MuiTable: { styleOverrides: { root: { borderCollapse: "collapse", minWidth: 900 } } },
      MuiTableCell: {
        styleOverrides: {
          root: {
            border: dark ? "1px solid #34465e" : "1px solid #d5dbe3",
            padding: "14px 16px",
            fontSize: "1rem",
            whiteSpace: "nowrap",
          },
          head: { fontWeight: 800, backgroundColor: dark ? "#1e3048" : "#f1f5f9" },
        },
      },
      MuiButton: { styleOverrides: { root: { borderRadius: 8, minHeight: 40, paddingInline: 16 } } },
    },
  });
}

function Root() {
  const [mode, setMode] = useState(initialMode);
  const theme = useMemo(() => makeTheme(mode), [mode]);

  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
    try {
      localStorage.setItem("baba.theme", mode);
    } catch {
      // The choice still works for this tab when storage is unavailable.
    }
  }, [mode]);

  const nextLabel = mode === "dark" ? "الوضع الفاتح" : "الوضع الداكن";
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthGate />
      <button
        type="button"
        className="theme-toggle"
        onClick={() => setMode((current) => current === "dark" ? "light" : "dark")}
        aria-label={nextLabel}
        aria-pressed={mode === "dark"}
        title={nextLabel}
      >
        {mode === "dark" ? <Sun size={19} /> : <Moon size={19} />}
        <span>{nextLabel}</span>
      </button>
    </ThemeProvider>
  );
}

installButtonActionGuard();
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
