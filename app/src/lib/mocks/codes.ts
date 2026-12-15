/** An OPEN code compared as the backend compares it: any case, with or without hyphens. */
export const looseCode = (code: string): string => code.toUpperCase().replaceAll('-', '');
