export const MARKETS: Record<string, string> = {
  'united states': 'US', usa: 'US', 'united kingdom': 'GB', britain: 'GB', poland: 'PL', germany: 'DE',
  france: 'FR', italy: 'IT', spain: 'ES', ireland: 'IE', netherlands: 'NL', czechia: 'CZ', brazil: 'BR',
  mexico: 'MX', canada: 'CA', japan: 'JP', 'south korea': 'KR', korea: 'KR', australia: 'AU', serbia: 'RS',
};

const MARKET_CODES = new Set(Object.values(MARKETS));

export const LANGUAGES: Record<string, string> = {
  polish: 'pl-PL', german: 'de-DE', french: 'fr-FR', italian: 'it-IT', spanish: 'es-ES', castilian: 'es-ES',
  latam: 'es-419', portuguese: 'pt-BR', english: 'en-US', dutch: 'nl-NL', czech: 'cs-CZ', japanese: 'ja-JP',
  korean: 'ko-KR', serbian: 'sr-RS',
};

export const unique = <T>(items: T[]) => [...new Set(items)];

export function findMarkets(text: string): string[] {
  const names = Object.entries(MARKETS)
    .filter(([name]) => new RegExp(`\\b${name}\\b`, 'i').test(text))
    .map(([, code]) => code);
  const codes = (text.match(/\b[A-Z]{2}\b/g) ?? [])
    .map((c) => (c === 'UK' ? 'GB' : c))
    .filter((c) => MARKET_CODES.has(c));
  return unique([...codes, ...names]);
}
