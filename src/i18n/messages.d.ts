import messages from "../../messages/en.json";

/**
 * Tipado global de los mensajes.
 *
 * El catálogo inglés es la forma canónica de claves. La augmentación estricta
 * de `AppConfig` para next-intl 4 queda para cuando las claves dinámicas
 * existentes (`status.${...}`, `ranges.${...}`, etc.) se conviertan a mapas
 * tipados; hoy rompería el typecheck de páginas ya traducidas.
 */
type Messages = typeof messages;

declare global {
  interface IntlMessages extends Messages {}
}
