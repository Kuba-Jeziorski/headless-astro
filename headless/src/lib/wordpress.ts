export type PageType = "Homepage" | "Contact page";

export interface WpPage {
  id: number;
  title: { rendered: string };
  content: { rendered: string };
  slug: string;
  acf?: {
    page_type: PageType | string;
    // For Homepage
    homepage?: {
      title?: string;
      [key: string]: unknown;
    };
    // For Contact page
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
  return res.json();
}

export async function fetchPageBySlug(slug: string): Promise<WpPage | null> {
  const baseUrl = getBaseUrl();
  const res = await fetch(
    `${baseUrl}/pages?slug=${encodeURIComponent(slug)}&_embed`,
  );
  if (!res.ok) throw new Error(`WP API error: ${res.status}`);
  const pages: WpPage[] = await res.json();
  return pages[0] ?? null;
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
