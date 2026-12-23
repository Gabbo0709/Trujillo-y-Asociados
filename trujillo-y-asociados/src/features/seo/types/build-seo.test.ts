import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

const SITE_ORIGIN = 'https://www.abogadostrujilloyasociados.com.mx';
const ROUTES = [
  { route: '/', file: 'dist/index.html' },
  { route: '/nuestra-firma/', file: 'dist/nuestra-firma/index.html' },
  { route: '/asesoria-trabajadores/', file: 'dist/asesoria-trabajadores/index.html' },
  { route: '/asesoria-empresas/', file: 'dist/asesoria-empresas/index.html' },
  { route: '/contacto/', file: 'dist/contacto/index.html' },
] as const;

function readRequiredFile(relPath: string): string {
  const fullPath = path.resolve(process.cwd(), relPath);
  expect(
    fs.existsSync(fullPath),
    `Falta ${relPath}. Ejecuta astro build antes de vitest.`
  ).toBe(true);
  return fs.readFileSync(fullPath, 'utf-8');
}

describe('Integridad del build estático SEO en dist/', () => {
  test('cada página tiene canonical absoluto con trailing slash coincidente con sitemap-0.xml y og:image absoluto', () => {
    const sitemapXml = readRequiredFile('dist/sitemap-0.xml');
    const sitemapLocs = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1]);

    for (const { route, file } of ROUTES) {
      const html = readRequiredFile(file);
      const expectedCanonical = `${SITE_ORIGIN}${route}`;

      const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
      expect(canonicalMatch, `${route} debe incluir link canonical`).not.toBeNull();
      expect(canonicalMatch![1]).toBe(expectedCanonical);
      expect(sitemapLocs, `${expectedCanonical} debe figurar en dist/sitemap-0.xml`).toContain(expectedCanonical);

      const ogImageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
      expect(ogImageMatch, `${route} debe incluir property="og:image"`).not.toBeNull();
      expect(ogImageMatch![1]).toMatch(/^https:\/\/www\.abogadostrujilloyasociados\.com\.mx\//);

      const internalLinks = [...html.matchAll(/<a\b[^>]*href="(\/[^"#?]*)(?:[#?][^"]*)?"/gi)]
        .map((m) => m[1])
        .filter((href) => href !== '/' && !/\.[a-z0-9]+$/i.test(href));

      for (const href of internalLinks) {
        expect(href.endsWith('/'), `${route} contiene enlace interno sin trailing slash: "${href}"`).toBe(true);
      }
    }
  });

  test('public/seo/og-image.png mide exactamente 1200x630 y pesa menos de 150 KB', () => {
    const ogPath = path.resolve(process.cwd(), 'public/seo/og-image.png');
    expect(fs.existsSync(ogPath), 'Falta public/seo/og-image.png').toBe(true);

    const buf = fs.readFileSync(ogPath);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    expect(width).toBe(1200);
    expect(height).toBe(630);
    expect(buf.byteLength).toBeLessThan(150 * 1024);
  });
});
