import useGeminiAI from "@/api/useGeminiAI";
import usePayment from "@/Hooks/usePayment"
import {
  Box,
  Card,
  CardMedia,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Grid,
  Dialog,
  DialogTitle,
  Typography,
  IconButton,
  DialogContent,
  DialogActions,
  Button,
  Alert
} from '@mui/material';
import { ChangeEvent, FC, useContext, useState } from "react"
import FormItem from "../TextItem/FormItem";
import RootContext from "@/Contexts/RootContext";
import { ReceiptData } from "@/types/receipt";
import { compressImage } from "@/api/compressImage";

type Props = {
    open: boolean
    onClose: () => void
}

const ReadImageDialog: FC<Props> = ({open, onClose}) => {
    const {SET_ALERT} = useContext(RootContext)
    const {paymentLoad, addReceiptData} = usePayment()
    const {result, scanReceipt, loading, clearResultData, GEMINI_MODEL} = useGeminiAI()
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [base64Data, setBase64Data] = useState<string | null>(null);
    const [mimeType, setMimeType] = useState<string>('');
    const [compressing, setCompressing] = useState<boolean>(false);
    const [data, setData] = useState({
        title: "",
        paymentDate: ""
    })


    // 1. 画像ファイルを読み込み、縮小・圧縮してBase64に変換する処理
    const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const file = files[0];
        setImagePreview(URL.createObjectURL(file));
        setBase64Data(null);

        // 圧縮が終わるまで解析ボタンを押せないようにする
        setCompressing(true);
        try {
            const compressed = await compressImage(file);
            setMimeType(compressed.mimeType);
            setBase64Data(compressed.base64);
        } finally {
            setCompressing(false);
        }
    };

    const handleScanReceipt = () => {
        if (data.title === "") {
            SET_ALERT({open: true, type: "error", message: "タイトルは必須です"})
            return
        } else if (data.paymentDate === "") {
            SET_ALERT({open: true, type: "error", message: "支払い日は必須です"})
            return
        }
        scanReceipt(base64Data, mimeType, data.title, data.paymentDate)
    }

    const handleAddReceiptData = (result: ReceiptData | null) => {
        addReceiptData(result)
        onClose()
    }

    return (
        <Dialog open={open} fullWidth maxWidth="md">
            <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1.5, borderBottom: "1px solid #e2e8f0" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <i className="fa-solid fa-receipt" style={{ color: "#1976d2" }}></i>
                    <Typography component="span" sx={{ fontWeight: "bold", fontSize: 18 }}>レシート画像読み取り</Typography>
                </Box>
                <IconButton onClick={onClose} size="small">
                    <i className="fa-solid fa-delete-left" style={{ color: "#f50" }}></i>
                </IconButton>
            </DialogTitle>
            <DialogContent sx={{ pt: 2.5 }}>
                <Alert sx={{mt: 2}}>AI MODEL：{GEMINI_MODEL}</Alert>
                {/* 操作ツールバー */}
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, my: 2.5, flexWrap: "wrap" }}>
                    <Button
                        component="label"
                        variant="contained"
                        startIcon={<i className="fa-solid fa-folder-open"></i>}
                    >
                        画像を選択
                        <input
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={handleFileChange}
                        />
                    </Button>

                    {imagePreview && (
                        <>
                            <Button
                                variant="contained"
                                color="success"
                                onClick={handleScanReceipt}
                                disabled={loading || compressing || !base64Data}
                                startIcon={(loading || compressing) ? <CircularProgress size={18} color="inherit" /> : undefined}
                            >
                                {loading ? '解析中...' : compressing ? '画像を準備中...' : 'レシートを解析する'}
                            </Button>
                            <Button
                                variant="outlined"
                                color="error"
                                onClick={() => {
                                    setImagePreview(null)
                                    setBase64Data(null)
                                    clearResultData()
                                }}
                                startIcon={<i className="fa-solid fa-trash-can"></i>}
                            >
                                クリア
                            </Button>
                        </>
                    )}
                </Box>

                <Grid container spacing={2.5}>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <FormItem
                            type="text"
                            label="タイトル"
                            icon={<i className="fa-regular fa-file-lines"></i>}
                            value={data.title}
                            onChange={(e) => setData((prev) => ({...prev, title: e.target.value}))}
                        />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                        <FormItem
                            type="date"
                            label="支払い日"
                            icon={<i className="fa-solid fa-calendar-days"></i>}
                            value={data.paymentDate}
                            onChange={(e) => setData((prev) => ({...prev, paymentDate: e.target.value}))}
                        />
                    </Grid>

                    {/* 左側：画像プレビュー */}
                    <Grid size={{ xs: 12, md: 5 }}>
                        <Card variant="outlined" sx={{ height: 440, display: "flex", alignItems: "center", justifyContent: "center", bgcolor: "#f8fafc", overflow: "hidden" }}>
                            {imagePreview ? (
                                <CardMedia
                                    component="img"
                                    image={imagePreview}
                                    alt="レシートプレビュー"
                                    sx={{ maxHeight: 440, width: "100%", objectFit: "contain", p: 1 }}
                                />
                            ) : (
                                <Box sx={{ textAlign: "center", color: "text.secondary", p: 3 }}>
                                    <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: 44, color: "#94a3b8", display: "block", marginBottom: 12 }}></i>
                                    <Typography variant="body2" color="text.secondary">
                                        レシート画像を選択すると<br />ここにプレビューが表示されます
                                    </Typography>
                                </Box>
                            )}
                        </Card>
                    </Grid>

                    {/* 右側：解析結果の構造化表示 */}
                    <Grid size={{ xs: 12, md: 7 }}>
                        {loading && (
                            <Card variant="outlined" sx={{ height: 440, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, bgcolor: "#fafafa" }}>
                                <CircularProgress size={44} />
                                <Typography variant="body2" color="text.secondary">
                                    AIがレシートを解析しています...
                                </Typography>
                            </Card>
                        )}

                        {!loading && !result && (
                            <Card variant="outlined" sx={{ height: 440, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", bgcolor: "#fafafa", p: 3, textAlign: "center" }}>
                                <i className="fa-solid fa-file-invoice-dollar" style={{ fontSize: 44, color: "#cbd5e1", display: "block", marginBottom: 12 }}></i>
                                <Typography variant="body2" color="text.secondary">
                                    画像を選択後、「レシートを解析する」を押すと<br />解析結果がここに表示されます
                                </Typography>
                            </Card>
                        )}

                        {!loading && result && (
                            <Card variant="outlined" sx={{ height: 440, display: "flex", flexDirection: "column", p: 2 }}>
                                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", mb: 1.5, pb: 1.5, borderBottom: "1px solid #e2e8f0" }}>
                                    <Box>
                                        <Typography variant="caption" color="text.secondary">タイトル</Typography>
                                        <Typography variant="subtitle1" sx={{ fontWeight: "bold", lineHeight: 1.2 }}>{result.shopName}</Typography>
                                        <Typography variant="caption" color="text.secondary">日付: {result.date || '未検出'}</Typography>
                                    </Box>
                                    <Box sx={{ textAlign: "left", bgcolor: "#ecfdf5", px: 1.5, py: 0.8, borderRadius: 1.5, border: "1px solid #a7f3d0" }}>
                                        <Typography variant="caption" color="success.dark" sx={{ fontWeight: "bold", display: "block" }}>合計金額（税込）</Typography>
                                        <Typography variant="h6" color="success.dark" sx={{ fontWeight: "bold", lineHeight: 1.2 }}>
                                            ¥{result.totalAmount.toLocaleString()}
                                        </Typography>
                                    </Box>
                                </Box>

                                <Typography variant="caption" sx={{ fontWeight: "bold", mb: 1, color: "text.secondary" }}>
                                    品目一覧（{result.items.length}件）
                                </Typography>

                                <TableContainer component={Paper} variant="outlined" sx={{ flexGrow: 1, overflowY: "auto", maxHeight: 250 }}>
                                    <Table size="small" stickyHeader>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell sx={{ fontWeight: "bold", bgcolor: "#f1f5f9" }}>品名</TableCell>
                                                <TableCell align="right" sx={{ fontWeight: "bold", bgcolor: "#f1f5f9" }}>単価</TableCell>
                                                <TableCell align="right" sx={{ fontWeight: "bold", bgcolor: "#f1f5f9" }}>数量</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {result.items.map((item, index) => (
                                                <TableRow key={index} hover>
                                                    <TableCell component="th" scope="row">{item.name}</TableCell>
                                                    <TableCell align="right">¥{item.price.toLocaleString()}</TableCell>
                                                    <TableCell align="right">{item.quantity ?? 1}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </TableContainer>
                            </Card>
                        )}
                    </Grid>
                </Grid>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5, borderTop: "1px solid #e0e0e0" }}>
                <Button onClick={onClose} color="inherit">
                    閉じる
                </Button>
                {result && (
                    <Button
                        variant="contained"
                        color="primary"
                        onClick={() => handleAddReceiptData(result)}
                        disabled={paymentLoad}
                        startIcon={paymentLoad ? <CircularProgress size={18} color="inherit" /> : undefined}
                    >
                        {paymentLoad ? "登録中..." : "支出データに登録する"}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    )
}

export default ReadImageDialog
