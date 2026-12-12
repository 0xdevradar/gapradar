// Build-time values that Vite replaces, so they need no runtime import.

// Set by Vercel during a build; read for the commit the bundle is built from.
declare const process: { env: Record<string, string | undefined> }

// Defined in vite.config.ts.
declare const __BUILD_ID__: string
