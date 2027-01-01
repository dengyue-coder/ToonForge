import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeAtomicSync } from "@toonforge/file";
import { resolve } from "node:path";

export type PaymentReceiverType = "wechat" | "alipay";

const imageTypes: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

const mimeToExtension: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
};

const maxImageBytes = 5 * 1024 * 1024;

function dataDirectory() {
  return process.env.TOONFLOW_DATA_DIR ? resolve(process.env.TOONFLOW_DATA_DIR) : resolve(process.cwd(), "data");
}

function paymentDirectory() {
  return resolve(dataDirectory(), "payment");
}

export function getPaymentReceiver(payType: PaymentReceiverType): { payUrl: string; localReceiver: true } | null {
  const directory = paymentDirectory();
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

export function getPaymentReceiverStatus(): { wechat: boolean; alipay: boolean } {
  return {
    wechat: getPaymentReceiver("wechat") !== null,
    alipay: getPaymentReceiver("alipay") !== null,
  };
}

export function savePaymentReceiver(payType: PaymentReceiverType, dataUrl: string) {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) throw Object.assign(new Error("收款码图片格式须为 PNG、JPG 或 WEBP"), { status: 400 });
  const mimeType = match[1]!;
  const extension = mimeToExtension[mimeType];
  if (!extension) throw Object.assign(new Error("不支持的图片格式"), { status: 400 });
  const buffer = Buffer.from(match[2]!, "base64");
  if (buffer.length < 16 || buffer.length > maxImageBytes) {
    throw Object.assign(new Error("收款码图片大小须在 16 字节到 5MB 之间"), { status: 400 });
  }
  const directory = paymentDirectory();
  mkdirSync(directory, { recursive: true });
  for (const ext of Object.keys(imageTypes)) {
    const oldPath = resolve(directory, payType + ext);
    if (ext !== extension && existsSync(oldPath)) rmSync(oldPath, { force: true });
  }
  writeAtomicSync(resolve(directory, payType + extension), buffer);
  return { payType, saved: true };
}

function proofsDirectory() {
  return resolve(paymentDirectory(), "proofs");
}

function validOrderId(orderId: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) {
    throw Object.assign(new Error("订单标识无效"), { status: 400 });
  }
}

export function saveOrderProof(orderId: string, dataUrl: string) {
  validOrderId(orderId);
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) throw Object.assign(new Error("付款截图格式须为 PNG、JPG 或 WEBP"), { status: 400 });
  const extension = mimeToExtension[match[1]!];
  if (!extension) throw Object.assign(new Error("不支持的图片格式"), { status: 400 });
  const buffer = Buffer.from(match[2]!, "base64");
  if (buffer.length < 16 || buffer.length > maxImageBytes) {
    throw Object.assign(new Error("付款截图大小须在 16 字节到 5MB 之间"), { status: 400 });
  }
  const directory = proofsDirectory();
  mkdirSync(directory, { recursive: true });
  for (const ext of Object.keys(imageTypes)) {
    const oldPath = resolve(directory, orderId + ext);
    if (ext !== extension && existsSync(oldPath)) rmSync(oldPath, { force: true });
  }
  writeAtomicSync(resolve(directory, orderId + extension), buffer);
}

export function getOrderProof(orderId: string): string {
  validOrderId(orderId);
  const directory = proofsDirectory();
  for (const [extension, mimeType] of Object.entries(imageTypes)) {
    const path = resolve(directory, orderId + extension);
    if (!existsSync(path)) continue;
    const info = statSync(path);
    if (!info.isFile() || info.size < 1 || info.size > maxImageBytes) continue;
    return `data:${mimeType};base64,${readFileSync(path).toString("base64")}`;
  }
  return "";
}
