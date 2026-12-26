const MAX_FILE_BYTES = 5 * 1024 * 1024;
const TARGET_SIZE = 256;

export function resizeAvatarFileToDataUrl(file: File): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/')) {
      resolve({ ok: false, error: 'Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP).' });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      resolve({ ok: false, error: 'Ảnh vượt quá 5MB. Vui lòng chọn ảnh nhỏ hơn.' });
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => resolve({ ok: false, error: 'Không thể đọc tệp ảnh.' });
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        resolve({ ok: false, error: 'Dữ liệu ảnh không hợp lệ.' });
        return;
      }

      const img = new Image();
      img.onerror = () => resolve({ ok: false, error: 'Không thể giải mã hình ảnh.' });
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = TARGET_SIZE;
          canvas.height = TARGET_SIZE;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ ok: false, error: 'Trình duyệt không hỗ trợ xử lý ảnh.' });
            return;
          }

          // Center-crop square so avatars stay crisp in rounded tiles
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, (img.width - minSide) / 2);
          const sy = Math.max(0, (img.height - minSide) / 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, TARGET_SIZE, TARGET_SIZE);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, TARGET_SIZE, TARGET_SIZE);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          resolve({ ok: true, dataUrl });
        } catch {
          resolve({ ok: false, error: 'Không thể nén hình ảnh đại diện.' });
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
