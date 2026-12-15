export type GmailCheck =
  | { ok: true; email: string }
  | { ok: false; error: string };

export const GMAIL_INPUT_PATTERN =
  "[A-Za-z0-9.+]+@[Gg][Mm][Aa][Ii][Ll]\\.[Cc][Oo][Mm]";

const DOMAIN_TYPOS = new Set([
  "gamil.com",
  "gmial.com",
  "gnail.com",
  "gmaill.com",
  "gmai.com",
  "gmali.com",
  "gmil.com",
  "gimail.com",
  "gmail.co",
  "gmail.con",
  "gmail.cm",
  "gmail.om",
  "gmail.cmo",
  "gmail.com.bd",
  "googlemail.com",
]);

export function validateGmail(v: unknown): GmailCheck {
  const raw = String(v ?? "").trim();
  if (!raw) return { ok: false, error: "Enter a Gmail address." };
  if (/\s/.test(raw))
    return { ok: false, error: "Gmail address cannot contain spaces." };
  if (raw.length > 120)
    return { ok: false, error: "Gmail address must be 120 characters or fewer." };

  const normalized = raw.toLowerCase();
  const atParts = normalized.split("@");
  if (atParts.length !== 2 || !atParts[0] || !atParts[1]) {
    return {
      ok: false,
      error: "Enter a complete Gmail address (for example, name@gmail.com).",
    };
  }

  const [local, domain] = atParts;
  if (DOMAIN_TYPOS.has(domain)) {
    return {
      ok: false,
      error: `Did you mean @gmail.com? Check the spelling (got @${domain}).`,
    };
  }
  if (domain !== "gmail.com") {
    return {
      ok: false,
      error: "Use a valid @gmail.com address (for example, name@gmail.com).",
    };
  }

  const plusParts = local.split("+");
  if (plusParts.length > 2) {
    return {
      ok: false,
      error: "Gmail address can contain at most one '+' alias.",
    };
  }

  const base = plusParts[0];
  if (!base) {
    return { ok: false, error: "Enter your Gmail username before @gmail.com." };
  }
  if (/[_-]/.test(base)) {
    return {
      ok: false,
      error:
        "Gmail usernames only allow letters (a-z), numbers (0-9), and periods (.) — underscores and hyphens are not allowed.",
    };
  }
  if (!/^[a-z0-9.]+$/.test(base)) {
    return {
      ok: false,
      error:
        "Gmail username contains invalid characters. Use letters, numbers, and periods (.) only.",
    };
  }
  if (base.startsWith(".") || base.endsWith(".")) {
    return {
      ok: false,
      error: "Gmail username cannot start or end with a period (.).",
    };
  }
  if (base.includes("..")) {
    return {
      ok: false,
      error: "Gmail username cannot contain consecutive periods (..).",
    };
  }
  const lettersDigits = base.replace(/\./g, "");
  if (lettersDigits.length < 3 || base.length > 64) {
    return {
      ok: false,
      error: "Gmail username must contain 3–64 letters or numbers.",
    };
  }

  if (plusParts.length === 2) {
    const tag = plusParts[1];
    if (!tag || !/^[a-z0-9._-]{1,32}$/.test(tag)) {
      return { ok: false, error: "Check the '+' alias in your Gmail address." };
    }
  }

  return { ok: true, email: `${local}@gmail.com` };
}

export function parseGmail(v: unknown): string {
  const res = validateGmail(v);
  return res.ok ? res.email : "";
}

export function checkGmailPair(
  email: unknown,
  confirm: unknown,
): string {
  const first = validateGmail(email);
  if (!first.ok) return first.error;
  const second = validateGmail(confirm);
  if (!second.ok) return "Confirm your Gmail address: " + second.error;
  if (first.email !== second.email) {
    return "Gmail addresses do not match. Check both fields carefully.";
  }
  return "";
}
