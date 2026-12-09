/** True only in the Electron / Capacitor build, never in the hosted web version. */
export const isNativeApp = import.meta.env.VITE_NATIVE_BUILD === "1";
