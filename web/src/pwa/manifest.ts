/** Pure web-app manifest rendering used by the Vite plugin and tests. */

export interface PwaManifestConfig {
  name: string;
  shortName: string;
  description: string;
  lang: string;
  dir: string;
  startUrl: string;
  scope: string;
  display: string;
  orientation: string;
  categories: readonly string[];
  preferRelatedApplications: boolean;
  icons: readonly {
    src: string;
    sizes: string;
    type: string;
    purpose: string;
  }[];
}

export interface ManifestColors {
  themeColor: string;
  backgroundColor: string;
}

export function renderManifest(
  config: PwaManifestConfig,
  colors: ManifestColors,
): string {
  return `${JSON.stringify(
    {
      name: config.name,
      short_name: config.shortName,
      description: config.description,
      lang: config.lang,
      dir: config.dir,
      start_url: config.startUrl,
      scope: config.scope,
      display: config.display,
      orientation: config.orientation,
      background_color: colors.backgroundColor,
      theme_color: colors.themeColor,
      prefer_related_applications: config.preferRelatedApplications,
      categories: config.categories,
      icons: config.icons,
    },
    null,
    2,
  )}\n`;
}
