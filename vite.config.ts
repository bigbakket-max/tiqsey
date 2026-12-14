import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin, type PluginOption } from 'vite';

function finalizeTargetBundle(sourceFileName: string | null, outDir: string, isAdminBuild: boolean): Plugin {
  return {
    name: 'finalize-target-bundle',
    closeBundle() {
      const targetDir = path.resolve(__dirname, outDir);
      if (!fs.existsSync(targetDir)) return;

      if (sourceFileName) {
        const from = path.resolve(targetDir, sourceFileName);
        const to = path.resolve(targetDir, 'index.html');
        if (fs.existsSync(from)) {
          fs.renameSync(from, to);
        }
      }

      // Never ship unreferenced chat upload screenshots into production builds
      const unusedUploadDir = path.resolve(targetDir, 'assets', 'aistudio');
      if (fs.existsSync(unusedUploadDir)) {
        fs.rmSync(unusedUploadDir, { recursive: true, force: true });
      }

      if (isAdminBuild) {
        // Admin bundle must not inherit public _redirects or .htaccess that block /admin or /secure-panel
        fs.writeFileSync(path.resolve(targetDir, '_redirects'), '/* /index.html 200\n', 'utf8');
        fs.writeFileSync(
          path.resolve(targetDir, '.htaccess'),
          [
            '<IfModule mod_rewrite.c>',
            '  RewriteEngine On',
            '  RewriteBase /',
            '  RewriteCond %{REQUEST_FILENAME} !-f',
            '  RewriteRule ^assets/ - [R=404,L]',
            '  RewriteRule ^index\\.html$ - [L]',
            '  RewriteCond %{REQUEST_FILENAME} !-f',
            '  RewriteCond %{REQUEST_FILENAME} !-d',
            '  RewriteCond %{REQUEST_FILENAME} !-l',
            '  RewriteRule . /index.html [L]',
            '</IfModule>',
            '',
            '<IfModule mod_headers.c>',
            '  <FilesMatch "\\.(js|css|woff2|woff|ttf|png|jpg|jpeg|webp|avif|svg|ico)$">',
            '    Header set Cache-Control "public, max-age=31536000, immutable"',
            '  </FilesMatch>',
            '  <FilesMatch "^index\\.html$">',
            '    Header set Cache-Control "no-store, no-cache, must-revalidate"',
            '    Header set CDN-Cache-Control "no-store"',
            '  </FilesMatch>',
            '</IfModule>',
            '',
          ].join('\n'),
          'utf8'
        );
        fs.writeFileSync(
          path.resolve(targetDir, 'robots.txt'),
          'User-agent: *\nDisallow: /\n',
          'utf8'
        );
        const adminSitemap = path.resolve(targetDir, 'sitemap.xml');
        if (fs.existsSync(adminSitemap)) {
          fs.rmSync(adminSitemap, { force: true });
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const buildTarget = (process.env.BUILD_TARGET || env.BUILD_TARGET || '').trim().toLowerCase();
  const isAdminBuild = buildTarget === 'admin';
  const isPublicBuild = buildTarget === 'public';

  const outDir = isAdminBuild ? 'dist-admin' : isPublicBuild ? 'dist-public' : 'dist';
  const entryHtml = isAdminBuild ? 'admin.html' : isPublicBuild ? 'public.html' : 'index.html';

  const plugins: PluginOption[] = [
    react(),
    tailwindcss(),
    finalizeTargetBundle(
      isAdminBuild ? 'admin.html' : isPublicBuild ? 'public.html' : null,
      outDir,
      isAdminBuild
    ),
  ];

  return {
    plugins,
    define: {
      // Only expose public, browser-safe Supabase URL and publishable/anon key.
      // Never expose SUPABASE_SERVICE_ROLE_KEY, ADMIN_PASSWORD, or GEMINI_API_KEY to the frontend.
      ...(env.VITE_SUPABASE_URL || env.SUPABASE_URL
        ? { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.VITE_SUPABASE_URL || env.SUPABASE_URL) }
        : {}),
      ...(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY
        ? { 'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY) }
        : {}),
    },
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2020',
      cssCodeSplit: true,
      rollupOptions: {
        input: path.resolve(__dirname, entryHtml),
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/scheduler/') ||
              id.includes('/node_modules/react-router')
            ) {
              return 'vendor-react';
            }
            if (id.includes('/node_modules/motion/') || id.includes('/node_modules/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('/node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (id.includes('/node_modules/lucide-react/')) {
              return 'vendor-lucide';
            }
            if (id.includes('/node_modules/recharts/') || id.includes('/node_modules/d3-')) {
              return 'vendor-recharts';
            }
            if (id.includes('/node_modules/@tiptap/') || id.includes('/node_modules/prosemirror')) {
              return 'vendor-tiptap';
            }
            if (
              id.includes('/node_modules/react-markdown/') ||
              id.includes('/node_modules/remark-') ||
              id.includes('/node_modules/rehype-') ||
              id.includes('/node_modules/micromark') ||
              id.includes('/node_modules/mdast') ||
              id.includes('/node_modules/hast') ||
              id.includes('/node_modules/unist')
            ) {
              return 'vendor-markdown';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },

    esbuild: {
      target: 'es2020',
    },
    optimizeDeps: {
      entries: [entryHtml],
      include: ['react', 'react-dom', 'react-router-dom'],
      esbuildOptions: {
        target: 'es2020',
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: [
                '**/dist/**',
                '**/dist-admin/**',
                '**/dist-public/**',
                '**/bookings.db*',
                '**/uploads/**',
              ],
            },
    },
  };
});
