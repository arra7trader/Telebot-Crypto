const TELEGRAM_API_BASE = "https://api.telegram.org/bot";

function getBotToken() {
  return process.env.TELEGRAM_BOT_TOKEN || "";
}

export function isTelegramConfigured() {
  return Boolean(getBotToken());
}

export async function sendTelegramMessage(
  chatId: string,
  text: string,
  options?: { replyMarkup?: Record<string, unknown>; parseMode?: "HTML" | "Markdown" }
) {
  const token = getBotToken();
  if (!token) {
    return { ok: false, error: "Telegram bot token is not configured." };
  }

  const response = await fetch(`${TELEGRAM_API_BASE}${token}/sendMessage`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: options?.parseMode || "HTML",
      disable_web_page_preview: true,
      reply_markup: options?.replyMarkup
    })
  });

  const data = await response.json();
  return data.ok ? { ok: true, messageId: data.result?.message_id as number | undefined } : { ok: false, error: data.description as string };
}

export async function answerCallbackQuery(callbackQueryId: string, text?: string) {
  const token = getBotToken();
  if (!token) return false;

  const response = await fetch(`${TELEGRAM_API_BASE}${token}/answerCallbackQuery`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text,
      show_alert: false
    })
  });
  const data = await response.json();
  return Boolean(data.ok);
}
