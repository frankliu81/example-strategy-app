import type { UserConfigExport } from 'vite';

/** `port` must match the module's `url` in shell/public/modules.manifest.json. */
export declare function moduleViteConfig(opts: { name: string; port: number }): UserConfigExport;
