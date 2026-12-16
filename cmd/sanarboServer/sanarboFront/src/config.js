import { Log } from './log/index';

export const APP = 'sanarboFront';
export const APP_TITLE = 'Goéland';
export const VERSION = '2.4.5';
export const BUILD_DATE = '2026-12-16';
// eslint-disable-next-line no-undef
export const DEV = process.env.NODE_ENV === 'development';
// eslint-disable-next-line no-restricted-globals
const url = new URL(location.toString());
// in dev (npm run dev) the backend is another server: VITE_BACKEND_URL from .env.development, which can be
// overridden in .env.development.local (not committed), e.g. VITE_BACKEND_URL='http://localhost:9998'.
// In production the frontend is served by the backend itself.
export const DEV_BACKEND_URL = 'http://localhost:9999';
export const BACKEND_URL = DEV ? (import.meta.env.VITE_BACKEND_URL || DEV_BACKEND_URL) : url.origin;
export const HOME = DEV ? "http://localhost:5173/" : "/";
export const apiRestrictedUrl = `goapi/v1`;
export const getLog = (ModuleName, verbosityDev, verbosityProd) => (
  (DEV) ? new Log(ModuleName, verbosityDev) : new Log(ModuleName, verbosityProd)
);
export const DEFAULT_BASE_LAYER = 'orthophotos_ortho_lidar_2024';