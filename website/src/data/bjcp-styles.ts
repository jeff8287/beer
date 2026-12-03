// BJCP 2021 Style Guidelines vital statistics for the beer styles brewed here, keyed by the recipe style.
// Source: BJCP 2021 Style Guidelines (https://www.bjcp.org/bjcp-style-guidelines/), one page per style below.
// Styles missing from this table, such as Pumpkin Ale (30B Autumn Seasonal Beer has no fixed ranges),
// rice wine and mead, show their stats without range bars.

export type StatKey = 'og' | 'fg' | 'abv' | 'ibu' | 'srm';

export interface BjcpStyle {
  code: string;
  name: string;
  url: string;
  // Low and high end of each vital statistic. ABV in percent.
  ranges: Record<StatKey, [number, number]>;
}

export const bjcpStyles: Record<string, BjcpStyle> = {
  'New England IPA': {
    code: '21C',
    name: 'Hazy IPA',
    url: 'https://www.bjcp.org/style/2021/21/21C/hazy-ipa/',
    ranges: { og: [1.06, 1.085], fg: [1.01, 1.015], abv: [6, 9], ibu: [25, 60], srm: [3, 7] },
  },
  'American IPA': {
    code: '21A',
    name: 'American IPA',
    url: 'https://www.bjcp.org/style/2021/21/21A/american-ipa/',
    ranges: { og: [1.056, 1.07], fg: [1.008, 1.014], abv: [5.5, 7.5], ibu: [40, 70], srm: [6, 14] },
  },
  'American Pale Ale': {
    code: '18B',
    name: 'American Pale Ale',
    url: 'https://www.bjcp.org/style/2021/18/18B/american-pale-ale/',
    ranges: { og: [1.045, 1.06], fg: [1.01, 1.015], abv: [4.5, 6.2], ibu: [30, 50], srm: [5, 10] },
  },
  'Weizen': {
    code: '10A',
    name: 'Weissbier',
    url: 'https://www.bjcp.org/style/2021/10/10A/weissbier/',
    ranges: { og: [1.044, 1.053], fg: [1.008, 1.014], abv: [4.3, 5.6], ibu: [8, 15], srm: [2, 6] },
  },
  'English Dark Mild': {
    code: '13A',
    name: 'Dark Mild',
    url: 'https://www.bjcp.org/style/2021/13/13A/dark-mild/',
    ranges: { og: [1.03, 1.038], fg: [1.008, 1.013], abv: [3, 3.8], ibu: [10, 25], srm: [14, 25] },
  },
  'Belgian Quadrupel': {
    code: '26D',
    name: 'Belgian Dark Strong Ale',
    url: 'https://www.bjcp.org/style/2021/26/26D/belgian-dark-strong-ale/',
    ranges: { og: [1.075, 1.11], fg: [1.01, 1.024], abv: [8, 12], ibu: [20, 35], srm: [12, 22] },
  },
  // BJCP 2021 has no Oatmeal Porter style; oatmeal porters are entered as American Porter.
  'Oatmeal Porter': {
    code: '20A',
    name: 'American Porter',
    url: 'https://www.bjcp.org/style/2021/20/20A/american-porter/',
    ranges: { og: [1.05, 1.07], fg: [1.012, 1.018], abv: [4.8, 6.5], ibu: [25, 50], srm: [22, 40] },
  },
  'Imperial Stout': {
    code: '20C',
    name: 'Imperial Stout',
    url: 'https://www.bjcp.org/style/2021/20/20C/imperial-stout/',
    ranges: { og: [1.075, 1.115], fg: [1.018, 1.03], abv: [8, 12], ibu: [50, 90], srm: [30, 40] },
  },
  'Cream Ale': {
    code: '1C',
    name: 'Cream Ale',
    url: 'https://www.bjcp.org/style/2021/1/1C/cream-ale/',
    ranges: { og: [1.042, 1.055], fg: [1.006, 1.012], abv: [4.2, 5.6], ibu: [8, 20], srm: [2, 5] },
  },
};
