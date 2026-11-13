import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import React from "react";
import { createRoot } from "react-dom/client";
import AuthGate from "./components/AuthGate.jsx";
import "./style.css";
import "./responsive.css";

const theme = createTheme({
  direction: "rtl",
  typography: {
    fontFamily: '"Cairo", "Tahoma", "Arial", sans-serif',
    fontSize: 16,
    button: { fontSize: "1rem", fontWeight: 700, textTransform: "none" },
  },
  components: {
    MuiTable: { styleOverrides: { root: { borderCollapse: "collapse", minWidth: 900 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { border: "1px solid #d5dbe3", padding: "14px 16px", fontSize: "1rem", whiteSpace: "nowrap" },
        head: { fontWeight: 800, backgroundColor: "#f1f5f9" },
      },
    },
    MuiButton: { styleOverrides: { root: { borderRadius: 8, minHeight: 40, paddingInline: 16 } } },
  },
});

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthGate />
    </ThemeProvider>
  </React.StrictMode>
);