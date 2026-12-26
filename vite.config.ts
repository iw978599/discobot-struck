import { defineConfig, type Plugin } from 'vite';
import { build } from 'esbuild';
import { resolve } from 'node:path';

const root = import.meta.dirname;
// The audio thread's code must be one file of its own.
const worklet = (): Plugin => ({ name: 'struck-worklet', buildStart: async () => { await build({ entryPoints: [resolve(root, 'src/sound/worklet.ts')], outfile: resolve(root, 'public/struck.js'), bundle: true, format: 'iife', target: 'es2020', minify: true, logLevel: 'warning' }); } });
export default defineConfig({ base: '/discobot-struck/', plugins: [worklet()], build: { target: 'es2022' }, server: { port: 3400 } });
