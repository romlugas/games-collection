// Apply the saved theme and animation level before first paint (no flash). Mirrors src/theme.ts and src/motion.ts.
// Kept as a separate file because the CSP (ADR-6) only allows script-src 'self'.
try {
  var t = localStorage.getItem('gc-theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) {}
try {
  // Full (the default, also when nothing is stored) sets no attribute. The OS preference is not consulted.
  var m = localStorage.getItem('gc.motion');
  if (m === 'reduced' || m === 'off') document.documentElement.setAttribute('data-motion', m);
} catch (e) {}
