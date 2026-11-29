// Apply the saved theme before first paint (no flash). Mirrors src/theme.ts.
// Kept as a separate file because the CSP (ADR-6) only allows script-src 'self'.
try {
  var t = localStorage.getItem('gc-theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
