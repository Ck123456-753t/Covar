export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

export function normalizePhone(countryCode = "+254", phoneNumber = "") {
  const normalizedCountry = String(countryCode || "+254").trim();
  if (!/^\+[1-9]\d{0,3}$/.test(normalizedCountry)) {
    return null;
  }

  let digits = String(phoneNumber || "").replace(/[\s().-]/g, "");
  if (digits.startsWith("+")) {
    if (!/^\+[1-9]\d{7,14}$/.test(digits)) return null;
    return digits;
  }
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^\d{7,14}$/.test(digits)) return null;

  const phone = `${normalizedCountry}${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

export function normalizeName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}