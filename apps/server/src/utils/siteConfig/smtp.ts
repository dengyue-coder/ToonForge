import { connect as netConnect } from "node:net";
import { connect as tlsConnect, type TLSSocket } from "node:tls";
import type { Socket } from "node:net";

export type SmtpMailInput = {
  host: string;
  port: number;
  user: string;
  pass: string;
  to: string;
  subject: string;
  text: string;
};

function encodeBase64Header(value: string) {
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function sanitizeHeader(value: string) {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function createLineReader(socket: Socket | TLSSocket) {
  let buffer = "";
  let closed = false;
  let failure: Error | null = null;
  const waiters: Array<{ resolve: (value: string) => void; reject: (err: Error) => void }> = [];
  const lines: string[] = [];

  function flush() {
    while (waiters.length && lines.length) {
      waiters.shift()!.resolve(lines.shift()!);
    }
    if ((closed || failure) && waiters.length) {
      const err = failure ?? new Error("SMTP 连接已提前断开");
      while (waiters.length) waiters.shift()!.reject(err);
    }
  }

  socket.on("data", chunk => {
    buffer += chunk.toString("utf8");
    let index = buffer.indexOf("\n");
    while (index !== -1) {
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      lines.push(line);
      index = buffer.indexOf("\n");
    }
    flush();
  });
  socket.on("error", err => {
    failure = err instanceof Error ? err : new Error(String(err));
    flush();
  });
  socket.on("close", () => {
    closed = true;
    flush();
  });

  async function nextLine(): Promise<string> {
    if (lines.length) return lines.shift()!;
    if (failure) throw failure;
    if (closed) throw new Error("SMTP 连接已关闭");
    return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
  }

  async function readResponse(): Promise<{ code: number; message: string }> {
    const collected: string[] = [];
    let code = 0;
    while (true) {
      const line = await nextLine();
      collected.push(line);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match) continue;
      code = Number(match[1]);
      if (match[2] === " ") return { code, message: collected.join("\n") };
    }
  }

  return { readResponse };
}

export async function sendSmtpMail(input: SmtpMailInput): Promise<void> {
  const host = sanitizeHeader(input.host);
  const port = input.port;
  const user = sanitizeHeader(input.user);
  const to = sanitizeHeader(input.to);
  if (!host || !user || !input.pass || !to) throw new Error("邮箱 SMTP 配置不完整");

  const useImplicitTls = port === 465;
  let socket: Socket | TLSSocket = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("连接 SMTP 服务器超时")), 12000);
    const sock = useImplicitTls
      ? tlsConnect({ host, port, servername: host, rejectUnauthorized: true }, () => { clearTimeout(timer); resolve(sock); })
      : netConnect({ host, port }, () => { clearTimeout(timer); resolve(sock); });
    sock.once("error", err => { clearTimeout(timer); reject(err); });
  });

  socket.setTimeout(15000, () => socket.destroy(new Error("SMTP 通信超时")));

  try {
    let reader = createLineReader(socket);
    const expect = async (allowed: number[]) => {
      const res = await reader.readResponse();
      if (!allowed.includes(res.code)) {
        throw new Error(`SMTP 响应异常 (${res.code}): ${res.message.slice(0, 200)}`);
      }
      return res;
    };
    const send = (cmd: string) => new Promise<void>((resolve, reject) => {
      socket.write(`${cmd}\r\n`, err => (err ? reject(err) : resolve()));
    });

    await expect([220]);
    await send("EHLO toonforge.local");
    const ehlo = await expect([250]);

    if (!useImplicitTls && ehlo.message.toUpperCase().includes("STARTTLS")) {
      await send("STARTTLS");
      await expect([220]);
      socket = await new Promise<TLSSocket>((resolve, reject) => {
        const upgraded = tlsConnect({ socket, servername: host, rejectUnauthorized: true }, () => resolve(upgraded));
        upgraded.once("error", reject);
      });
      socket.setTimeout(15000, () => socket.destroy(new Error("SMTP TLS 通信超时")));
      reader = createLineReader(socket);
      await send("EHLO toonforge.local");
      await expect([250]);
    }

    await send("AUTH LOGIN");
    await expect([334]);
    await send(Buffer.from(user, "utf8").toString("base64"));
    await expect([334]);
    await send(Buffer.from(input.pass, "utf8").toString("base64"));
    await expect([235]);

    await send(`MAIL FROM:<${user}>`);
    await expect([250]);
    await send(`RCPT TO:<${to}>`);
    await expect([250, 251]);
    await send("DATA");
    await expect([354]);

    const bodyBase64 = Buffer.from(input.text, "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
    const message = [
      `From: ${encodeBase64Header("ToonForge 充值提醒")} <${user}>`,
      `To: <${to}>`,
      `Subject: ${encodeBase64Header(sanitizeHeader(input.subject))}`,
      `Date: ${new Date().toUTCString()}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      bodyBase64,
      ".",
    ].join("\r\n");

    await send(message);
    await expect([250]);
    await send("QUIT").catch(() => {});
  } finally {
    socket.destroy();
  }
}
