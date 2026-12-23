import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';

const ROUTES = [
  { route: '/', file: 'dist/index.html' },
  { route: '/nuestra-firma/', file: 'dist/nuestra-firma/index.html' },
  { route: '/asesoria-trabajadores/', file: 'dist/asesoria-trabajadores/index.html' },
  { route: '/asesoria-empresas/', file: 'dist/asesoria-empresas/index.html' },
  { route: '/contacto/', file: 'dist/contacto/index.html' },
] as const;

function readDistFile(relPath: string): string {
  const fullPath = path.resolve(process.cwd(), relPath);
  expect(
    fs.existsSync(fullPath),
    `Falta el artefacto compilado ${relPath}. Ejecuta astro build antes de vitest.`
  ).toBe(true);
  return fs.readFileSync(fullPath, 'utf-8');
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

describe('Metadatos SEO y jerarquía semántica en las 5 rutas de dist/', () => {
  test('todas las rutas declaran lang="es-MX", SkipToContent, robots y títulos/descripciones únicos en rango', () => {
    const titles = new Map<string, string>();
    const descriptions = new Map<string, string>();

    for (const { route, file } of ROUTES) {
      const html = readDistFile(file);

      expect(html, `${route} debe declarar <html lang="es-MX">`).toContain('<html lang="es-MX"');
      expect(html, `${route} debe incluir meta robots index, follow`).toContain('content="index, follow"');
      expect(html, `${route} debe incluir SkipToContent`).toContain('href="#main-content"');
      expect(html, `${route} debe incluir texto SkipToContent`).toContain('Saltar al contenido principal');

      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
      expect(titleMatch, `${route} debe incluir <title>`).not.toBeNull();
      const title = decodeHtmlEntities(titleMatch![1].trim());
      expect(
        title.length,
        `${route} <title> debe medir entre 50 y 60 chars (actual: ${title.length} -> "${title}")`
      ).toBeGreaterThanOrEqual(50);
      expect(
        title.length,
        `${route} <title> debe medir entre 50 y 60 chars (actual: ${title.length} -> "${title}")`
      ).toBeLessThanOrEqual(60);
      expect(title, `${route} <title> no debe empezar con "Inicio |"`).not.toMatch(/^Inicio\s*\|/i);
      expect(titles.has(title), `<title> duplicado entre ${titles.get(title)} y ${route}`).toBe(false);
      titles.set(title, route);

      const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
      expect(descMatch, `${route} debe incluir meta description`).not.toBeNull();
      const description = decodeHtmlEntities(descMatch![1].trim());
      expect(
        description.length,
        `${route} meta description debe medir entre 140 y 160 chars (actual: ${description.length})`
      ).toBeGreaterThanOrEqual(140);
      expect(
        description.length,
        `${route} meta description debe medir entre 140 y 160 chars (actual: ${description.length})`
      ).toBeLessThanOrEqual(160);
      expect(
        descriptions.has(description),
        `meta description duplicada entre ${descriptions.get(description)} y ${route}`
      ).toBe(false);
      descriptions.set(description, route);
    }
  });

  test('cada página tiene exactamente un <h1> y no presenta saltos en la jerarquía de encabezados', () => {
    for (const { route, file } of ROUTES) {
      const html = readDistFile(file);
      const headings = [...html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => ({
        level: Number(m[1][1]),
        tag: m[1].toUpperCase(),
        text: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      }));

      const h1s = headings.filter((h) => h.level === 1);
      expect(h1s.length, `${route} debe tener exactamente un <h1> (actual: ${h1s.length})`).toBe(1);
      expect(headings[0].level, `${route} debe iniciar jerarquía en <h1> (actual: ${headings[0].tag})`).toBe(1);

      const h2s = headings.filter((h) => h.level === 2);
      for (const h2 of h2s) {
        expect(
          h2.text.toLowerCase(),
          `${route} no debe duplicar exactamente el texto del <h1> en un <h2>`
        ).not.toBe(h1s[0].text.toLowerCase());
      }

      for (let i = 1; i < headings.length; i++) {
        const prev = headings[i - 1];
        const curr = headings[i];
        expect(
          curr.level,
          `${route} presenta salto de encabezado ${prev.tag} -> ${curr.tag} ("${curr.text}")`
        ).toBeLessThanOrEqual(prev.level + 1);
      }
    }
  });
});
