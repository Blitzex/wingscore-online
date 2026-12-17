export interface AppInfoConfig {
  appName: string;
  shortName: string;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  repoSlug: string;
  releasesUrl: string;
  latestReleaseUrl: string;
  iosPwaUrl: string;
  showDeveloperCredits: boolean;
  developer: {
    name: string;
    role: string;
  };
}

export const APP_INFO: AppInfoConfig = {
  appName: 'WingScore Online',
  shortName: 'WingScore',
  versionName: '1.0.11',
  versionCode: 12,
  releaseDate: '2026-12-17',
  repoSlug: 'Blitzex/wingscore-online',
  releasesUrl: 'https://github.com/Blitzex/wingscore-online/releases',
  latestReleaseUrl: 'https://github.com/Blitzex/wingscore-online/releases/latest',
  iosPwaUrl: 'https://blitzex.github.io/wingscore-online/',
  showDeveloperCredits: false,
  developer: {
    name: 'Blitzex',
    role: 'Creador y desarrollador principal',
  },
};
