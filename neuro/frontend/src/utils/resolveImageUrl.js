/**
 * Generated images are served by the authenticated endpoint
 *   GET /fmri/{prediction_id}/images/{original|heatmap|overlay}/{sagittal|coronal|axial}
 * and are loaded through <AuthImage /> (see components/AuthImage.jsx), which attaches the bearer token.
 *
 * This helper remains for refs that are already absolute URLs (e.g. a future S3/GCS backend).
 */
export function resolveImageUrl(ref) {
  if (!ref) return null;
  if (ref.startsWith("http://") || ref.startsWith("https://")) return ref;
  return null; // local refs are loaded via AuthImage + the authenticated endpoint
}
