import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { COMPANY_CONFIG } from '@shared/constants/company.config';

const SITE_ORIGIN = 'https://www.abogadostrujilloyasociados.com.mx';
const ROOT_URL = `${SITE_ORIGIN}/`;
const ORG_ID = `${ROOT_URL}#organization`;

const ROUTES = [
  { route: '/', file: 'dist/index.html', internal: false, isService: false },
  { route: '/nuestra-firma/', file: 'dist/nuestra-firma/index.html', internal: true, isService: false },
  { route: '/asesoria-trabajadores/', file: 'dist/asesoria-trabajadores/index.html', internal: true, isService: true },
  { route: '/asesoria-empresas/', file: 'dist/asesoria-empresas/index.html', internal: true, isService: true },
  { route: '/contacto/', file: 'dist/contacto/index.html', internal: true, isService: false },
] as const;

function readGraphNodes(relPath: string): Record<string, any>[] {
  const fullPath = path.resolve(process.cwd(), relPath);
  expect(
    fs.existsSync(fullPath),
    `Falta el artefacto compilado ${relPath}. Ejecuta astro build antes de vitest.`
  ).toBe(true);

  const html = fs.readFileSync(fullPath, 'utf-8');
  const matches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  expect(matches.length, `${relPath} debe contener al menos un bloque JSON-LD`).toBeGreaterThan(0);

  const nodes: Record<string, any>[] = [];
  for (const match of matches) {
    const parsed = JSON.parse(match[1]);
    expect(parsed['@context']).toBe('https://schema.org');
    if (Array.isArray(parsed['@graph'])) {
      nodes.push(...parsed['@graph']);
    } else {
      nodes.push(parsed);
    }
  }
  return nodes;
}

describe('Datos estructurados JSON-LD (@graph) en las 5 rutas de dist/', () => {
  test('cada página incluye LegalService con @id fijo, url raíz, image, logo, hasMap, Roma Norte y openingHoursSpecification', () => {
    for (const { route, file } of ROUTES) {
      const nodes = readGraphNodes(file);
      const legalService = nodes.find((n) => n['@type'] === 'LegalService');
      expect(legalService, `${route} debe incluir @type LegalService dentro de @graph`).toBeDefined();

      expect(legalService!['@id']).toBe(ORG_ID);
      expect(legalService!.url).toBe(ROOT_URL);
      expect(legalService!.image).toBe(`${SITE_ORIGIN}/seo/og-image.png`);
      expect(legalService!.logo).toBe(`${SITE_ORIGIN}/icon-512.png`);
      expect(legalService!.hasMap).toBe(COMPANY_CONFIG.mapsUrl);
      expect(legalService!.name).toBe(COMPANY_CONFIG.name);
      expect(legalService!.legalName).toBe(COMPANY_CONFIG.legalName);
      expect(legalService!.taxID).toBe(COMPANY_CONFIG.taxId);
      expect(legalService!.telephone).toBe(COMPANY_CONFIG.contact.phoneLandline);
      expect(legalService!.address['@type']).toBe('PostalAddress');
      expect(legalService!.address.addressCountry).toBe(COMPANY_CONFIG.address.addressCountry);
      expect(legalService!.address.streetAddress).toContain(COMPANY_CONFIG.address.streetAddress);
      expect(legalService!.address.streetAddress).toContain('Roma Norte');
      expect(legalService!.address.postalCode).toBe(COMPANY_CONFIG.address.postalCode);

      expect(Array.isArray(legalService!.areaServed)).toBe(true);
      const areaNames = legalService!.areaServed.map((area: { name: string }) => area.name);
      expect(areaNames).toContain('Ciudad de México');
      expect(areaNames).toContain('Estado de México');

      expect(legalService!.geo?.['@type']).toBe('GeoCoordinates');
      expect(Array.isArray(legalService!.openingHoursSpecification)).toBe(true);
      expect(legalService!.openingHoursSpecification[0]['@type']).toBe('OpeningHoursSpecification');
      expect(legalService!.openingHoursSpecification[0].opens).toBe('09:00');
      expect(legalService!.openingHoursSpecification[0].closes).toBe('18:00');
      expect(legalService!.openingHoursSpecification[0].dayOfWeek).toEqual([
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
      ]);
      expect(legalService!.openingHours).toBeUndefined();
    }
  });

  test('solo las páginas de servicio incluyen nodo Service vinculado por provider.@id', () => {
    for (const { route, file, isService } of ROUTES) {
      const nodes = readGraphNodes(file);
      const serviceNode = nodes.find((n) => n['@type'] === 'Service');

      if (!isService) {
        expect(serviceNode, `${route} no debe incluir nodo Service`).toBeUndefined();
        continue;
      }

      expect(serviceNode, `${route} debe incluir nodo Service en @graph`).toBeDefined();
      expect(serviceNode!.url).toBe(`${SITE_ORIGIN}${route}`);
      expect(serviceNode!.serviceType).toBeTruthy();
      expect(serviceNode!.provider).toEqual({ '@id': ORG_ID });

      const areaNames = serviceNode!.areaServed.map((area: { name: string }) => area.name);
      expect(areaNames).toContain('Ciudad de México');
      expect(areaNames).toContain('Estado de México');
    }
  });

  test('las 4 rutas internas incluyen BreadcrumbList válido (Inicio -> página actual)', () => {
    for (const { route, file, internal } of ROUTES) {
      const nodes = readGraphNodes(file);
      const breadcrumb = nodes.find((n) => n['@type'] === 'BreadcrumbList');

      if (!internal) {
        expect(breadcrumb, 'La página de inicio no debe incluir BreadcrumbList').toBeUndefined();
        continue;
      }

      expect(breadcrumb, `${route} debe incluir BreadcrumbList`).toBeDefined();
      expect(breadcrumb!.itemListElement.length).toBe(2);
      expect(breadcrumb!.itemListElement[0]).toEqual({
        '@type': 'ListItem',
        position: 1,
        name: 'Inicio',
        item: ROOT_URL,
      });
      expect(breadcrumb!.itemListElement[1].position).toBe(2);
      expect(breadcrumb!.itemListElement[1].item).toBe(`${SITE_ORIGIN}${route}`);
    }
  });
});
