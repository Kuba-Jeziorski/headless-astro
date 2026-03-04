import type HomepageContent from "../components/HomepageContent.astro";
import type ContactContent from "../components/ContactContent.astro";

export type PageTypeComponent = typeof HomepageContent | typeof ContactContent;
