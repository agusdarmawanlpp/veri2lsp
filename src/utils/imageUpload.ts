export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  approxBytes: number;
}

const DEFAULT_MAX_BYTES = 135000;

export const compressImageFileToDataUrl = (
  file: File,
  options?: {
    maxDimension?: number;
    maxLength?: number;
  }
): Promise<CompressedImageResult> => {
  const maxDimension = options?.maxDimension ?? 360;
  const maxLength = options?.maxLength ?? DEFAULT_MAX_BYTES;

  if (!file.type.startsWith('image/')) {
    return Promise.reject(
      new Error('Format file harus berupa gambar (.jpg, .jpeg, .png, atau .webp).')
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar yang dipilih.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar rusak atau tidak dapat diproses.'));
      img.onload = () => {
        let targetWidth = img.naturalWidth || maxDimension;
        let targetHeight = img.naturalHeight || maxDimension;

        if (targetWidth > maxDimension || targetHeight > maxDimension) {
          const ratio = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
          targetWidth = Math.max(1, Math.round(targetWidth * ratio));
          targetHeight = Math.max(1, Math.round(targetHeight * ratio));
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas browser tidak mendukung pemrosesan gambar.'));
          return;
        }

        let currentWidth = targetWidth;
        let currentHeight = targetHeight;
        let resultDataUrl = '';

        for (let scaleAttempt = 0; scaleAttempt < 3; scaleAttempt++) {
          canvas.width = currentWidth;
          canvas.height = currentHeight;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, currentWidth, currentHeight);
          ctx.drawImage(img, 0, 0, currentWidth, currentHeight);

          const qualities = [0.82, 0.7, 0.56, 0.42];
          for (const q of qualities) {
            const candidate = canvas.toDataURL('image/jpeg', q);
            resultDataUrl = candidate;
            if (candidate.length <= maxLength) {
              resolve({
                dataUrl: candidate,
                width: currentWidth,
                height: currentHeight,
                approxBytes: Math.round((candidate.length * 3) / 4)
              });
              return;
            }
          }

          currentWidth = Math.max(80, Math.round(currentWidth * 0.72));
          currentHeight = Math.max(80, Math.round(currentHeight * 0.72));
        }

        if (resultDataUrl && resultDataUrl.length <= maxLength) {
          resolve({
            dataUrl: resultDataUrl,
            width: currentWidth,
            height: currentHeight,
            approxBytes: Math.round((resultDataUrl.length * 3) / 4)
          });
          return;
        }

        reject(
          new Error(
            'Ukuran foto masih terlalu besar setelah kompresi. Gunakan gambar dengan resolusi lebih kecil.'
          )
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
};
