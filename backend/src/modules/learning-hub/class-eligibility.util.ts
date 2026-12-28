/**
 * Normalizes a class/grade label so equivalent school formats match strictly
 * without weakening eligibility checks or using unsafe substring matching.
 *
 * Examples:
 *  - "Grade 10"  -> "10"
 *  - "Class 10"  -> "10"
 *  - "Std. 10"   -> "10"
 *  - "10th"      -> "10"
 *  - "10"        -> "10"
 *  - "Grade 1"   -> "1"   (does NOT match "10")
 */
export function normalizeClassLabel(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(grade|class|std\.?|standard|year|yr|level)\s*/i, '')
    .trim();

  const ordinalMatch = cleaned.match(/^(\d{1,2})(st|nd|rd|th)$/);
  if (ordinalMatch) {
    return String(Number(ordinalMatch[1]));
  }

  if (/^\d{1,2}$/.test(cleaned)) {
    return String(Number(cleaned));
  }

  return cleaned;
}

export function isClassEligible(
  studentClass: string | null | undefined,
  targetClasses: string[] | null | undefined,
): boolean {
  if (!targetClasses || targetClasses.length === 0) return true;
  if (!studentClass || !studentClass.trim()) return false;

  const normalizedStudent = normalizeClassLabel(studentClass);
  if (!normalizedStudent) return false;

  return targetClasses.some(
    (entry) => entry.trim().length > 0 && normalizeClassLabel(entry) === normalizedStudent,
  );
}
