import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// The intro (JourneyC) is a lazy chunk that nearly every visit to / needs at
// once. Without a hint the browser only learns about it after the main script
// has downloaded and run; this asks for it (and what it imports) with the page.
// Only on index.html, and marked data-intro so scripts/prerender.mjs can take
// the hints out of the /work pages, which skip the intro.
function introPreload() {
  return {
    name: 'intro-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.path.endsWith('index.html')) return undefined;
        const entry = Object.values(ctx.bundle).find((c) => c.type === 'chunk' && c.name === 'JourneyC');
        if (!entry) return undefined;
        const js = new Set();
        const css = new Set();
        const walk = (chunk) => {
          if (js.has(chunk.fileName)) return;
          js.add(chunk.fileName);
          chunk.viteMetadata?.importedCss?.forEach((f) => css.add(f));
          chunk.imports.forEach((f) => ctx.bundle[f]?.type === 'chunk' && walk(ctx.bundle[f]));
        };
        walk(entry);
        const fresh = (f) => !html.includes(`/${f}"`);
        return [
          ...[...js].filter(fresh).map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}`, 'data-intro': true }, injectTo: 'head' })),
          ...[...css].filter(fresh).map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `/${f}`, 'data-intro': true }, injectTo: 'head' })),
        ];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), introPreload()],
  build: {
    outDir: 'dist',
    rollupOptions: {
      // The site, plus the iOS 26 simulator page (/ioslab.html, noindex): the
      // phone on its own, with Light / Dark and a way to try every screen.
      input: {
        main: resolve(__dirname, 'index.html'),
        ioslab: resolve(__dirname, 'ioslab.html'),
      },
      output: {
        // React and the animation library in a file of their own: they change
        // far less often than the site, so a returning visitor keeps them
        // cached across deploys.
        manualChunks(id) {
          if (/node_modules\/(react|react-dom|scheduler|framer-motion|motion-dom|motion-utils)\//.test(id)) return 'vendor';
          return undefined;
        },
      },
    },
  },
});
