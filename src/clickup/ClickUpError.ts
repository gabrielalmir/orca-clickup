export class ClickUpError extends Error {
  constructor(readonly status: number, message: string, readonly retryAt = 0) {
    super(message)
  }
}

export function apiError(httpStatus: number, headers: Headers): ClickUpError {
  switch (httpStatus) {
    case 401: return new ClickUpError(401, 'Token inválido ou revogado. Confira o token pessoal do perfil.')
    case 403: return new ClickUpError(403, 'O ClickUp negou acesso a este recurso.')
    case 404: return new ClickUpError(404, 'O recurso não está disponível no ClickUp.')
    case 429: {
      const timestamp = Number(headers.get('X-RateLimit-Reset'))
      const retryAt = timestamp * 1000 > Date.now() ? timestamp * 1000 : Date.now() + 60_000
      return new ClickUpError(429, 'Limite de requisições do ClickUp. Tente após ' +
        new Date(retryAt).toLocaleTimeString('pt-BR') + '.', retryAt)
    }
    default: return new ClickUpError(httpStatus, 'O ClickUp retornou HTTP ' + httpStatus + '.')
  }
}
