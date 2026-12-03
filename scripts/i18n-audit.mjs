#!/usr/bin/env node
/**
 * Auditoría base de i18n.
 *
 * Uso:
 *   npm run i18n:audit          # reporte, exit 0 (baseline)
 *   npm run i18n:audit:strict   # falla si encuentra hallazgos
 *
 * Detecta:
 *  - diferencias de claves/placeholders entre es, en y pt;
 *  - texto JSX con señales de español que no pasa por t();
 *  - props visibles con literales en español;
 *  - imports directos de navegación sin locale.
 *
 * Es una heurística: no reemplaza la revisión humana ni traduce contenido de
 * usuarios. La allowlist deja afuera datos, URLs, clases y logs.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const STRICT = process.argv.includes("--strict");
const SCAN_DIRS = ["app", "components"];
const MESSAGES = ["es", "en", "pt"];
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "coverage"]);
const SPANISH = /[áéíóúüñ¿¡]|\b(el|la|los|las|un|una|unos|unas|de|del|que|para|con|sin|por|tus|tu|sorteo|sorteos|número|números|pago|pagos|premio|premios|organizador|organizadores|cuenta|perfil|ayuda|seguridad|comprar|vender|cargar|guardar|error|ganador|ganadores|participar|reservar|confirmar|dirección|teléfono|nombre|correo|contraseña)\b/i;
const CODE_NOISE =
  /\b(?:useState|useRef|useEffect|useMemo|useCallback|const|let|return|function|import|export|=>|interface|type|as const)\b|\bnull\b|\bundefined\b/;
const ALLOW = [
  /^GADU(\s+SORTEOS)?$/i,
  /^SHA-256$/i,
  /^(ES|EN|PT|PDF|CSV|KYC|DNI|ID|URL|API|RPC|SQL|HTTP|HTTPS)$/i,
  /^(WhatsApp|Instagram|Email|Google|Vercel|Supabase|Next\.js)$/i,
  /^[\d\s.,:;%$#@/\\|+*×–—·()\-]+$/,
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(tsx|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function flatten(value, prefix = "", out = {}) {
  for (const [key, child] of Object.entries(value)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      flatten(child, next, out);
    } else {
      out[next] = String(child);
    }
  }
  return out;
}

/** Placeholders de primer nivel; ignora los textos internos de plural/select. */
function placeholders(value) {
  const found = [];
  let depth = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === "{") {
      depth += 1;
      if (depth === 1) {
        const match = /^\{([a-zA-Z0-9_]+)/.exec(value.slice(index));
        if (match) found.push(match[1]);
      }
    } else if (value[index] === "}") {
      depth = Math.max(0, depth - 1);
    }
  }
  return found.sort();
}

function usable(text) {
  const value = text.replace(/\s+/g, " ").trim();
  if (value.length < 3) return false;
  if (ALLOW.some((re) => re.test(value))) return false;
  return SPANISH.test(value);
}

function lineOf(source, index) {
  return source.slice(0, index).split("\n").length;
}

const catalog = {};
for (const locale of MESSAGES) {
  catalog[locale] = flatten(
    JSON.parse(fs.readFileSync(path.join(ROOT, `messages/${locale}.json`), "utf8")),
  );
}

const referenceKeys = Object.keys(catalog.es).sort();
const catalogIssues = [];
for (const locale of ["en", "pt"]) {
  const keys = new Set(Object.keys(catalog[locale]));
  const missing = referenceKeys.filter((key) => !keys.has(key));
  const extra = [...keys].filter((key) => !(key in catalog.es));
  if (missing.length) catalogIssues.push(`${locale}: faltan ${missing.length} claves`);
  if (extra.length) catalogIssues.push(`${locale}: sobran ${extra.length} claves`);
  for (const key of referenceKeys) {
    if (!(key in catalog[locale])) continue;
    const a = placeholders(catalog.es[key]).join("|");
    const b = placeholders(catalog[locale][key]).join("|");
    if (a !== b) catalogIssues.push(`${locale}:${key}: placeholders ${a} != ${b}`);
  }
}

const jsxFindings = [];
const propFindings = [];
const navigationFindings = [];
const files = SCAN_DIRS.flatMap((dir) => walk(path.join(ROOT, dir)));

for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const rel = path.relative(ROOT, file);
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\n]*/g, " ");

  for (const match of withoutComments.matchAll(/>([^<>{}]+)</g)) {
    const text = match[1];
    if (CODE_NOISE.test(text)) continue;
    if (!usable(text)) continue;
    jsxFindings.push({
      file: rel,
      line: lineOf(withoutComments, match.index ?? 0),
      text: text.replace(/\s+/g, " ").trim().slice(0, 140),
    });
  }

  for (const match of withoutComments.matchAll(
    /\b(?:title|label|placeholder|aria-label|description|alt|emptyTitle|emptyDescription|cta)\s*=\s*["']([^"']+)["']/g,
  )) {
    const text = match[1];
    if (!usable(text)) continue;
    propFindings.push({
      file: rel,
      line: lineOf(withoutComments, match.index ?? 0),
      text: text.slice(0, 140),
    });
  }

  if (/from\s+["']next\/link["']/.test(source)) {
    navigationFindings.push({ file: rel, import: "next/link" });
  }
  if (
    /import\s*\{[^}]*\b(?:useRouter|redirect)\b[^}]*\}\s*from\s*["']next\/navigation["']/.test(
      source,
    )
  ) {
    navigationFindings.push({ file: rel, import: "next/navigation (useRouter/redirect)" });
  }
}

function uniqueByFile(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = `${item.file}:${item.line}:${item.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const jsx = uniqueByFile(jsxFindings);
const props = uniqueByFile(propFindings);
const total = catalogIssues.length + jsx.length + props.length;

console.log("i18n:audit — reporte base\n");
console.log(`Catálogo: ${referenceKeys.length} claves en ${MESSAGES.join(", ")}`);
if (catalogIssues.length) {
  console.log(`Catálogo: ${catalogIssues.length} diferencia(s)`);
  for (const issue of catalogIssues.slice(0, 12)) console.log(`  - ${issue}`);
} else {
  console.log("Catálogo: claves y placeholders en paridad.");
}

console.log(`\nTexto JSX con señales de español: ${jsx.length}`);
for (const item of jsx.slice(0, 20)) {
  console.log(`  - ${item.file}:${item.line}  ${JSON.stringify(item.text)}`);
}
if (jsx.length > 20) console.log(`  … ${jsx.length - 20} más`);

console.log(`\nProps visibles con literales en español: ${props.length}`);
for (const item of props.slice(0, 20)) {
  console.log(`  - ${item.file}:${item.line}  ${JSON.stringify(item.text)}`);
}
if (props.length > 20) console.log(`  … ${props.length - 20} más`);

console.log(`\nImports de navegación sin locale: ${navigationFindings.length}`);
for (const item of navigationFindings.slice(0, 20)) {
  console.log(`  - ${item.file}  (${item.import})`);
}
if (navigationFindings.length > 20) {
  console.log(`  … ${navigationFindings.length - 20} más`);
}

console.log(
  `\nTotal de hallazgos: ${total} (texto JSX ${jsx.length}, props ${props.length}, catálogo ${catalogIssues.length}).`,
);
console.log(
  STRICT
    ? "Modo strict: se falla si hay cualquier hallazgo."
    : "Modo reporte: no falla. Usá i18n:audit:strict en CI.",
);

if (STRICT && total > 0) process.exitCode = 1;
