import { createFileRoute, Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  Camera,
  ChevronRight,
  Heart,
  Package,
  Search,
  SendHorizontal,
} from "lucide-react";
import type { FormEvent } from "react";
import { useId, useRef, useState } from "react";
import { ActionCard } from "@/components/assistant/action-card";
import { AiLabel } from "@/components/assistant/ai-label";
import { ItemList } from "@/components/items/item-list";
import { IconButton } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ChatReply, ChatTurn } from "@/lib/assistant";
import { CHAT_TURNS_MAX, QUESTION_MAX } from "@/lib/assistant";
import { useAsk } from "@/lib/use-ask";
import { askAssistant } from "@/server/assistant/functions";

type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; reply: ChatReply; role: "assistant" };

const EXAMPLES: { Icon: LucideIcon; example: MessageKey }[] = [
  { Icon: Search, example: "assistant.example.find" },
  { Icon: Heart, example: "assistant.example.next" },
  { Icon: Package, example: "assistant.example.count" },
];

/** The most recent turns, starting with one of the person's. */
const turnsOf = (messages: Message[]): ChatTurn[] => {
  const turns = messages
    .map((message) =>
      message.role === "user"
        ? { role: "user" as const, text: message.text }
        : { role: "assistant" as const, text: message.reply.text }
    )
    .slice(-CHAT_TURNS_MAX);
  const start = turns.findIndex((turn) => turn.role === "user");
  return start === -1 ? [] : turns.slice(start);
};

const AssistantMessage = ({ reply }: { reply: ChatReply }) => {
  const { t } = useI18n();
  return (
    <div className="chat-message assistant stack tight">
      <AiLabel />
      <p className="chat-text bubble">{reply.text}</p>
      {reply.partial ? (
        <p className="secondary small">{t("assistant.partial")}</p>
      ) : null}
      {reply.items.length ? <ItemList items={reply.items} /> : null}
      {reply.action ? <ActionCard action={reply.action} /> : null}
    </div>
  );
};

/** AI-01 and AI-03, with prepared steps (AI-05). Chats live only on this page. */
const Chat = () => {
  const { locale, t } = useI18n();
  const inputId = useId();
  const { ask, error, pending } = useAsk();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);

  const send = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || pending) {
      return;
    }
    const asked: Message[] = [
      ...messages,
      { id: crypto.randomUUID(), role: "user", text: trimmed },
    ];
    setMessages(asked);
    setText("");
    const reply = await ask(() =>
      askAssistant({ data: { locale, turns: turnsOf(asked) } })
    );
    if (reply) {
      setMessages([
        ...asked,
        { id: crypto.randomUUID(), role: "assistant", reply },
      ]);
    }
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    send(text);
  };

  return (
    <>
      <header className="section-header">
        <h1>{t("nav.assistant")}</h1>
        {messages.length ? (
          <button
            className="text-link plain press"
            disabled={pending}
            onClick={() => setMessages([])}
            type="button"
          >
            {t("assistant.newChat")}
          </button>
        ) : null}
      </header>
      {messages.length ? null : (
        <section className="stack enter">
          <p className="hello">{t("assistant.hello")}</p>
          <p className="secondary">{t("assistant.intro")}</p>
          <h2 className="secondary small">{t("assistant.try")}</h2>
          <ul className="card list">
            {EXAMPLES.map(({ example, Icon }) => (
              <li key={example}>
                <button
                  className="row press"
                  onClick={() => send(t(example))}
                  type="button"
                >
                  <span className="tile">
                    <Icon aria-hidden size={20} />
                  </span>
                  <span className="row-text row-title">{t(example)}</span>
                  <ChevronRight aria-hidden size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div aria-live="polite" className="chat stack">
        {messages.map((message) =>
          message.role === "user" ? (
            <div className="chat-message user" key={message.id}>
              <span className="visually-hidden">{t("assistant.you")}: </span>
              <p className="chat-text">{message.text}</p>
            </div>
          ) : (
            <AssistantMessage key={message.id} reply={message.reply} />
          )
        )}
        {pending ? (
          <p className="thinking" role="status">
            <span aria-hidden />
            <span aria-hidden />
            <span aria-hidden />
            <span className="visually-hidden">{t("assistant.thinking")}</span>
          </p>
        ) : null}
        {error ? (
          <p className="note error" role="alert">
            {t(error)}
          </p>
        ) : null}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={submit}>
        <Link
          aria-label={t("item.add")}
          className="icon-button camera press"
          to="/items/new"
        >
          <Camera aria-hidden size={20} />
        </Link>
        <label className="visually-hidden" htmlFor={inputId}>
          {t("assistant.inputLabel")}
        </label>
        <input
          autoComplete="off"
          id={inputId}
          maxLength={QUESTION_MAX}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("assistant.placeholder")}
          type="text"
          value={text}
        />
        <IconButton
          aria-label={t("assistant.send")}
          disabled={pending || !text.trim()}
          type="submit"
        >
          <SendHorizontal aria-hidden size={20} />
        </IconButton>
      </form>
      <p className="secondary small">{t("assistant.private")}</p>
    </>
  );
};

export const Route = createFileRoute("/_app/assistant")({
  component: Chat,
});
