import { existsSync, readFileSync, statSync } from "@toonforge/file";
import { resolve } from "node:path";

export type PaymentReceiverType = "wechat" | "alipay";

const imageTypes: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const maxImageBytes = 5 * 1024 * 1024;

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

export function getPaymentReceiver(payType: PaymentReceiverType): { payUrl: string; localReceiver: true } | null {
  const directory = resolve(dataDirectory(), "payment");
  for (const [extension, mimeType] of Object.entries(imageTypes)) {
    const path = resolve(directory, payType + extension);
    if (!existsSync(path)) continue;
    const info = statSync(path);
    if (!info.isFile() || info.size < 1 || info.size > maxImageBytes) continue;
    const base64 = readFileSync(path).toString("base64");
    return { payUrl: `data:${mimeType};base64,${base64}`, localReceiver: true };
  }
  return null;
}
