/**
 * Gemini API 送信用に画像を縮小・JPEG 圧縮する。
 * スマホ写真（数MB〜十数MB）をそのまま Base64 で送ると、アップロードと
 * モデル側の処理が遅くなり、503 / タイムアウトの原因にもなるため。
 *
 * デコードできない形式（ブラウザ非対応の HEIC 等）は元ファイルをそのまま返す。
 */
export type CompressedImage = {
    base64: string;
    mimeType: string;
};

const MAX_EDGE = 1600;   // 長辺の最大ピクセル数（レシートの文字が読める程度）
const QUALITY = 0.85;

const readAsBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            if (typeof reader.result === 'string') {
                // "data:image/jpeg;base64,/9j/..." から Base64 部分のみ切り出す
                resolve(reader.result.split(',')[1]);
            } else {
                reject(new Error('画像の読み込みに失敗しました'));
            }
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

export const compressImage = async (file: File): Promise<CompressedImage> => {
    try {
        const bitmap = await createImageBitmap(file);
        const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
        const width = Math.round(bitmap.width * scale);
        const height = Math.round(bitmap.height * scale);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('canvas context unavailable');
        // 透過 PNG が黒くならないよう白で塗りつぶしてから描画
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', QUALITY)
        );
        if (!blob) throw new Error('toBlob failed');

        // 圧縮後の方が大きい場合は元ファイルを使う
        if (blob.size >= file.size) {
            return { base64: await readAsBase64(file), mimeType: file.type };
        }
        return { base64: await readAsBase64(blob), mimeType: 'image/jpeg' };
    } catch (e) {
        console.warn('画像圧縮をスキップしました', e);
        return { base64: await readAsBase64(file), mimeType: file.type };
    }
};
