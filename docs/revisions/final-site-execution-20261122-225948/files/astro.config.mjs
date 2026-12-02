import {defineConfig} from 'astro/config';
import react from '@astrojs/react';
import {base,site} from './src/site.mjs';
export default defineConfig({site,base,publicDir:'.generated/public',outDir:process.env.SITE_OUT_DIR||'./dist',integrations: [react()],output: 'static',trailingSlash:'always',vite:{resolve:{dedupe:['react','react-dom']}}});
