export interface AppInfoConfig {
  appName: string;
  shortName: string;
  versionName: string;
  versionCode: number;
  releaseDate: string;
  repoSlug: string;
  releasesUrl: string;
  showDeveloperCredits: boolean;
  developer: {
    name: string;
    role: string;
  };
}

export const APP_INFO: AppInfoConfig = {
  appName: 'WingScore Online',
  shortName: 'WingScore',
  versionName: '1.0.4',
  versionCode: 5,
  releaseDate: '2026-12-14',
  repoSlug: 'Blitzex/wingscore-online',
  releasesUrl: 'https://github.com/Blitzex/wingscore-online/releases',
  showDeveloperCredits: false,
  developer: {
    name: 'Blitzex',
    role: 'Creador y desarrollador principal',
  },
};
