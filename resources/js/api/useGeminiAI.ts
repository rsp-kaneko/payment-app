import RootContext from "@/Contexts/RootContext";
import { ReceiptData } from "@/types/receipt";
import { GoogleGenAI, ApiError, ThinkingLevel, MediaResolution } from "@google/genai";
import { useCallback, useContext, useState } from "react";

// 1回あたりのリクエストのタイムアウト（ms）。リトライ時は試行ごとに適用される
const REQUEST_TIMEOUT_MS = 60_000;
// 使用するAIのモデル名
const GEMINI_MODEL = 'gemini-3.7-flash';

// 開発時のみ、各HTTP試行のステータスと所要時間をコンソールに出す（リトライ発生の確認用）
const loggingFetch: typeof fetch = async (input, init) => {
    const start = performance.now();
    try {
        const res = await fetch(input, init);
        if (import.meta.env.DEV) {
            console.log(`[Gemini] HTTP ${res.status} ${Math.round(performance.now() - start)}ms`);
        }
        return res;
    } catch (e) {
        if (import.meta.env.DEV) {
            console.log(`[Gemini] fetch error after ${Math.round(performance.now() - start)}ms`, e);
        }
        throw e;
    }
};

// クライアントはレンダーごとに作り直さず、モジュールで1つだけ生成する
const ai = new GoogleGenAI({
    apiKey: import.meta.env.VITE_GOOGLE_API_KEY,
    httpOptions: {
        timeout: REQUEST_TIMEOUT_MS,
        fetch: loggingFetch,
        // 503（混雑）などの一時的なエラーは指数バックオフで自動リトライする
        // 1秒 → 2秒と待ってから再送（最大3回まで試行）
        retryOptions: {
            attempts: 3,
            initialDelay: 1,
            maxDelay: 4,
            httpStatusCodes: [500, 502, 503],
        },
    },
});

const useGeminiAI = () => {
    const {SET_ALERT} = useContext(RootContext)
    const [loading, setLoading] = useState<boolean>(false);
    const [result, setResult] = useState<ReceiptData | null>(null);

    // クリア
    const clearResultData = useCallback(() => setResult(null), [])

    // Gemini API を呼び出す処理
    const scanReceipt = useCallback(async (
        base64Data: string | null,
        mimeType: string,
        title: string,
        paymentDate: string
    ) => {
        if (!base64Data) {
            SET_ALERT({open: true, type: "error", message: "レシート画像を選択してください"})
            return;
        }
        setResult(null)
        setLoading(true)

        // Asia/Tokyo の現在日時・日付を取得
        // const nowJST = new Intl.DateTimeFormat('ja-JP', {
        //     timeZone: 'Asia/Tokyo',
        //     year: 'numeric',
        //     month: '2-digit',
        //     day: '2-digit',
        //     hour: '2-digit',
        //     minute: '2-digit',
        //     second: '2-digit',
        //     hour12: false,
        // }).format(new Date());

        const startedAt = performance.now();
        try {
            const response = await ai.models.generateContent({
                model: GEMINI_MODEL,
                contents: [
                    {
                        inlineData: {
                            data: base64Data,
                            mimeType: mimeType,
                        },
                    },
                    'このレシート画像から、合計金額、購入した品目（品名、単価、数量）を抽出し、指定されたJSONフォーマットで出力してください。'
                ],
                config: {
                    thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
                    mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: 'OBJECT',
                        properties: {
                            totalAmount: { type: 'INTEGER', description: '合計金額（税抜き）' },
                            items: {
                                type: 'ARRAY',
                                items: {
                                    type: 'OBJECT',
                                    properties: {
                                        name: { type: 'STRING', description: '品名・商品名' },
                                        price: { type: 'INTEGER', description: '単価または価格' },
                                        quantity: { type: 'INTEGER', description: '数量' }
                                    },
                                    required: ['name', 'price']
                                }
                            }
                        },
                        required: ['totalAmount', 'items']
                    }
                }
            });

            if (import.meta.env.DEV) {
                const u = response.usageMetadata;
                console.log(
                    `[Gemini] 合計 ${Math.round(performance.now() - startedAt)}ms`,
                    `画像KB=${Math.round(base64Data.length * 3 / 4 / 1024)}`,
                    `入力tokens=${u?.promptTokenCount}`,
                    `思考tokens=${u?.thoughtsTokenCount ?? 0}`,
                    `出力tokens=${u?.candidatesTokenCount}`,
                );
            }

            const jsonText = response.text;
            if (!jsonText) {throw new Error('APIから空のレスポンスが返却されました。')}

            // タイトル・支払い日はユーザー入力値を使用（AIの出力には依存しない）
            const parsed: Pick<ReceiptData, 'totalAmount' | 'items'> = JSON.parse(jsonText);
            const parsedData: ReceiptData = {
                ...parsed,
                shopName: title,
                date: paymentDate,
            };
            console.log(parsedData)
            setResult(parsedData);

        } catch (err: any) {
            console.error(err);

            const isQuotaExceeded =
                (err instanceof ApiError && err.status === 429) ||
                err?.status === 429 ||
                err?.response?.status === 429 ||
                /429|resource_exhausted|quota/i.test(err?.message || '');

            const isUnavailable =
                (err instanceof ApiError && err.status === 503) ||
                err?.status === 503 ||
                err?.response?.status === 503

            const isTimeout =
                err?.name === 'TimeoutError' ||
                err?.name === 'AbortError' ||
                err?.status === 504

            if (isQuotaExceeded) {
                SET_ALERT({
                    open: true,
                    type: "warning",
                    message: "APIの利用限度（リクエスト制限）を超過しました。しばらく時間を置いてから再度お試しください"
                });
            } else if (isUnavailable) {
                SET_ALERT({
                    open: true,
                    type: "warning",
                    message: "現在AIサーバーへのアクセスが集中している為、しばらく時間を置いてから再度お試しください"
                });
            } else if (isTimeout) {
                SET_ALERT({
                    open: true,
                    type: "warning",
                    message: "AIの応答がタイムアウトしました。時間を置いて再度お試しください"
                });
            } else {
                SET_ALERT({
                    open: true,
                    type: "warning",
                    message: "正しく読み取れませんでした、再度お試しください"
                });
            }
        } finally {
            setLoading(false);
        }
    }, []);


    return {
        result,
        scanReceipt,
        loading,
        clearResultData,
        GEMINI_MODEL
    }
}

export default useGeminiAI
