export type PageType = "Homepage" | "Contact page";

// ACF field types
export interface AcfLink {
  url?: string;
  title?: string;
  target?: string;
}

export interface AcfImage {
  url?: string;
  alt?: string;
  width?: number;
  height?: number;
}

interface WpMediaAttachment {
  source_url?: string;
  alt_text?: string;
  title?: { rendered?: string };
}

/** Normalize image value: ACF may return Image Array { url, alt } or just the attachment ID (number) via REST. */
function parseAcfImage(value: unknown): AcfImage | number | undefined {
  if (value == null) {
    return undefined;
  }
  if (typeof value === "number") {
    return value;
  }
  if (
    typeof value === "object" &&
    "url" in value &&
    typeof (value as { url?: string }).url === "string"
  ) {
    const o = value as {
      url?: string;
      alt?: string;
      width?: number;
      height?: number;
    };
    return { url: o.url, alt: o.alt, width: o.width, height: o.height };
  }
  if (
    typeof value === "object" &&
    "source_url" in value &&
    typeof (value as WpMediaAttachment).source_url === "string"
  ) {
    const o = value as WpMediaAttachment;
    return { url: o.source_url, alt: o.alt_text ?? o.title?.rendered ?? "" };
  }
  return undefined;
}

async function fetchMediaById(
  baseUrl: string,
  id: number,
): Promise<AcfImage | undefined> {
  const url = `${baseUrl.replace(/\/+$/, "")}/media/${id}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    const data = (await res.json()) as WpMediaAttachment;
    return {
      url: data.source_url,
      alt: data.alt_text ?? data.title?.rendered ?? "",
    };
  } catch {
    return undefined;
  }
}

// Homepage ACF (from acf-export-2026-03-06.json)
export interface HomepageHero {
  title?: string;
  description?: string;
  image?: AcfImage;
  cta?: AcfLink;
}

export interface HomepageOpeningColumn {
  icon?: AcfImage;
  title?: string;
  description?: string;
  cta?: AcfLink | AcfLink[];
}

export interface HomepageOpening {
  title?: string;
  description?: string;
  columns?: HomepageOpeningColumn[];
}

export type ContactDetailType = "Phone number" | "Email address" | "Location";

export interface HomepageContactDetail {
  data_type?: ContactDetailType;
  phone_number?: string;
  email_address?: string;
  location?: string;
}

export interface HomepageContact {
  title?: string;
  description?: string;
  display_details?: boolean;
  details?: HomepageContactDetail[];
}

export interface HomepageAcf {
  title?: string;
  hero?: HomepageHero;
  opening?: HomepageOpening;
  contact?: HomepageContact;
}

export interface WpPage {
  id: number;
  title: { rendered: string };
  content: { rendered: string };
  slug: string;
  acf?: {
    page_type: PageType | string;
    homepage?: HomepageAcf;
    contact_page?: {
      title?: string;
      [key: string]: unknown;
    };
    [key: string]: unknown;
  };
}

const getBaseUrl = () => {
  const url = import.meta.env.PUBLIC_WP_API_URL;
  if (!url) throw new Error("PUBLIC_WP_API_URL is not set");
  return url;
};

export async function fetchPages(perPage = 10): Promise<WpPage[]> {
  const baseUrl = getBaseUrl();
  const res = await fetch(`${baseUrl}/pages?per_page=${perPage}&_embed`);
  if (!res.ok) throw new Error(`WP API error: ${res.status}`);
  const pages: WpPage[] = await res.json();
  return Promise.all(pages.map((p) => normalizePageImages(p)));
}

async function resolveImage(
  value: AcfImage | number | undefined,
  baseUrl: string,
): Promise<AcfImage | undefined> {
  const parsed = parseAcfImage(value);
  if (parsed == null) return undefined;
  if (typeof parsed === "object") return parsed;
  return fetchMediaById(baseUrl, parsed);
}

/** Resolve ACF image fields that come as attachment ID (e.g. 53) from REST to { url, alt }. */
export async function normalizePageImages(page: WpPage): Promise<WpPage> {
  const baseUrl = getBaseUrl();
  const acf = page.acf;
  if (!acf?.homepage) return page;

  const hero = acf.homepage.hero as HomepageHero | undefined;
  if (hero?.image != null) {
    const resolved = await resolveImage(
      hero.image as AcfImage | number,
      baseUrl,
    );
    if (resolved) hero.image = resolved;
  }

  const opening = acf.homepage.opening as HomepageOpening | undefined;
  const columns = opening?.columns;
  if (Array.isArray(columns)) {
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (col?.icon != null) {
        const resolved = await resolveImage(
          col.icon as AcfImage | number,
          baseUrl,
        );
        if (resolved) col.icon = resolved;
      }
    }
  }

  return page;
}

export async function fetchPageBySlug(slug: string): Promise<WpPage | null> {
  const baseUrl = getBaseUrl();
  const res = await fetch(
    `${baseUrl}/pages?slug=${encodeURIComponent(slug)}&_embed`,
  );
  if (!res.ok) throw new Error(`WP API error: ${res.status}`);
  const pages: WpPage[] = await res.json();
  const page = pages[0] ?? null;
  if (page) return normalizePageImages(page);
  return null;
}

export async function fetchPageByType(
  pageType: PageType,
): Promise<WpPage | null> {
  const pages = await fetchPages();
  return pages.find((p) => p.acf?.page_type === pageType) ?? null;
}

// --- ACF Options (e.g. Options page with navigation repeater) ---

export interface NavItem {
  label?: string;
  link?: string;
}

export interface WpAcfOptions {
  navigation?: NavItem[];
  [key: string]: unknown;
}

/** Options page "Logos": repeater with sub_field "logo" (image). */
export interface LogosOptionRow {
  logo?: AcfImage | number;
}

export interface WpLogosOptions {
  logos: AcfImage[];
}

function getRestBaseUrl(): string {
  const apiUrl = (
    import.meta.env.PUBLIC_WP_API_URL as string | undefined
  )?.trim();
  if (!apiUrl) return "";
  const base = apiUrl.replace(/\/+$/, "").replace(/\/wp\/v2\/?$/, "");
  return base.endsWith("/wp-json") ? base : `${base}/wp-json`;
}

export async function fetchAcfOptions(): Promise<WpAcfOptions> {
  const custom = import.meta.env.PUBLIC_WP_OPTIONS_URL as string | undefined;
  const base = getRestBaseUrl();
  const url = custom || (base ? `${base}/headless/v1/navigation` : "");
  if (!url) return {};
  try {
    const res = await fetch(url);
    if (!res.ok) return {};
    const data = await res.json();
    const acf = data.acf ?? data;
    const raw = acf.navigation;
    const navigation = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? (Object.values(raw) as NavItem[])
        : [];
    return { navigation } as WpAcfOptions;
  } catch {
    return {};
  }
}

/** Fetch logos from ACF options page "Logos" (repeater field "logos", sub_field "logo"). */
export async function fetchLogosOptions(): Promise<WpLogosOptions> {
  const custom = import.meta.env.PUBLIC_WP_LOGOS_URL as string | undefined;
  const base = getRestBaseUrl();
  const url = custom || (base ? `${base}/headless/v1/logos` : "");
  if (!url) return { logos: [] };
  try {
    const res = await fetch(url);
    if (!res.ok) return { logos: [] };
    const data = await res.json();
    const acf = data.acf ?? data;
    const raw = acf.logos;
    const rows: LogosOptionRow[] = Array.isArray(raw)
      ? raw
      : raw && typeof raw === "object"
        ? (Object.values(raw) as LogosOptionRow[])
        : [];
    const baseUrl = getBaseUrl();
    const logos: AcfImage[] = [];
    for (const row of rows) {
      const resolved = await resolveImage(row.logo, baseUrl);
      if (resolved?.url) logos.push(resolved);
    }
    return { logos };
  } catch {
    return { logos: [] };
  }
}
