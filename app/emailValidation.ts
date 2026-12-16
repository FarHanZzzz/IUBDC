export type GmailCheck =
  | { ok: true; email: string }
  | { ok: false; error: string };

export const GMAIL_INPUT_PATTERN =
  "[A-Za-z0-9._+-]+@([Gg][Mm][Aa][Ii][Ll]\\.[Cc][Oo][Mm]|[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.([Ee][Dd][Uu](\\.[A-Za-z]{2})?|[Aa][Cc]\\.[A-Za-z]{2}))";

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

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function isEduDomain(domain: string): boolean {
  if (!domain || domain.length > 253) return false;
  const labels = domain.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL_RE.test(l))) {
    return false;
  }
  const last = labels[labels.length - 1];
  const secondLast = labels[labels.length - 2];
  // Matches institution.edu, dept.institution.edu
  if (last === "edu") return labels.length >= 2;
  // Matches institution.edu.bd, student.iub.edu.bd, bracu.ac.bd, ox.ac.uk, etc.
  if (
    labels.length >= 3 &&
    (secondLast === "edu" || secondLast === "ac") &&
    /^[a-z]{2}$/.test(last)
  ) {
    return true;
  }
  return false;
}

export function validateGmail(v: unknown): GmailCheck {
  const raw = String(v ?? "").trim();
  if (!raw)
    return { ok: false, error: "Enter a Gmail or .edu email address." };
  if (/\s/.test(raw))
    return { ok: false, error: "Email address cannot contain spaces." };
  if (raw.length > 120)
    return {
      ok: false,
      error: "Email address must be 120 characters or fewer.",
    };

  const normalized = raw.toLowerCase();
  const atParts = normalized.split("@");
  if (atParts.length !== 2 || !atParts[0] || !atParts[1]) {
    return {
      ok: false,
      error:
        "Enter a complete email address (e.g. name@gmail.com or 2331430@iub.edu.bd).",
    };
  }

  const [local, domain] = atParts;
  if (DOMAIN_TYPOS.has(domain)) {
    return {
      ok: false,
      error: `Did you mean @gmail.com? Check the spelling (got @${domain}).`,
    };
  }

  const isGmail = domain === "gmail.com";
  const isEdu = !isGmail && isEduDomain(domain);
  if (!isGmail && !isEdu) {
    return {
      ok: false,
      error:
        "Use a valid @gmail.com or institutional .edu email (e.g. name@gmail.com or 2331430@iub.edu.bd).",
    };
  }

  const plusParts = local.split("+");
  if (plusParts.length > 2) {
    return {
      ok: false,
      error: "Email address can contain at most one '+' alias.",
    };
  }

  const base = plusParts[0];
  if (!base) {
    return { ok: false, error: `Enter your email username before @${domain}.` };
  }

  if (isGmail) {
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
  } else {
    if (!/^[a-z0-9._-]+$/.test(base)) {
      return {
        ok: false,
        error:
          "Email username contains invalid characters. Use letters, numbers, '.', '_' or '-' only.",
      };
    }
    if (base.startsWith(".") || base.endsWith(".")) {
      return {
        ok: false,
        error: "Email username cannot start or end with a period (.).",
      };
    }
    if (base.includes("..")) {
      return {
        ok: false,
        error: "Email username cannot contain consecutive periods (..).",
      };
    }
    if (base.length < 1 || base.length > 64) {
      return {
        ok: false,
        error: "Email username must be 1–64 characters.",
      };
    }
  }

  if (plusParts.length === 2) {
    const tag = plusParts[1];
    if (!tag || !/^[a-z0-9._-]{1,32}$/.test(tag)) {
      return { ok: false, error: "Check the '+' alias in your email address." };
    }
  }

  return { ok: true, email: `${local}@${domain}` };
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
  if (!second.ok) return "Confirm your email address: " + second.error;
  if (first.email !== second.email) {
    return "Email addresses do not match. Check both fields carefully.";
  }
  return "";
}
