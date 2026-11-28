export function id(value: string): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) throw new Error('Identificador inválido.')
  return encodeURIComponent(value)
}
