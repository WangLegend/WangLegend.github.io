// Keep Astro's CLI state inside the project permissions; no global settings change.
process.env.ASTRO_TELEMETRY_DISABLED = '1';
await import(new URL('./bin/astro.mjs', import.meta.resolve('astro/package.json')));
