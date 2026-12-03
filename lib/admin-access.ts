/**
 * Normaliza el destino al que debe volver el usuario después de enrolar o
 * verificar el segundo factor.
 *
 * `x-pathname` lo escribe el middleware con la ruta real de la request; nunca
 * se acepta una ruta externa ni un path que no pertenezca al panel.
 */
export function resolveAdminNextPath(
  requestPath: string | null | undefined,
  fallback: string,
): string {
  if (
    requestPath &&
    /^\/(?:(?:es|en|pt)\/)?admin(?:\/|$)/.test(requestPath)
  ) {
    return requestPath;
  }
  return fallback;
}
