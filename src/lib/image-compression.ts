"use client";

/**
 * Client-side canvas image compression to keep uploads fast on mobile networks
 * and strictly below the 5 MB Supabase Storage bucket cap.
 */
export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number; maxSizeBytes?: number } = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.82;
  const maxSizeBytes = options.maxSizeBytes ?? 5 * 1024 * 1024;

  // Skip tiny images (< 300 KB) if already valid MIME
  if (file.size <= 300 * 1024 && ["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const ratio = Math.min(maxDimension / width, maxDimension / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      const targetMime = file.type === "image/png" ? "image/webp" : "image/jpeg";
      canvas.toBlob(
        (blob) => {
          if (!blob || (blob.size >= file.size && file.size <= maxSizeBytes)) {
            resolve(file);
            return;
          }
          const ext = targetMime === "image/webp" ? "webp" : "jpg";
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(new File([blob], `${baseName}.${ext}`, { type: targetMime }));
        },
        targetMime,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
