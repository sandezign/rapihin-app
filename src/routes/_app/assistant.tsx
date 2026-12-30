import { createFileRoute } from "@tanstack/react-router";
import { SendHorizontal, Sparkles } from "lucide-react";
import type { FormEvent } from "react";
import { useEffect, useId, useRef, useState } from "react";
import type { AddReply } from "@/components/assistant/replies";
import { ReplyView } from "@/components/assistant/replies";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import { useI18n } from "@/i18n/provider";
import type { AssistantReply } from "@/lib/assistant/reply";
import { askAssistant } from "@/server/assistant/functions";

const MESSAGE_MAX = 300;
const EXAMPLES = [
  "assistant.example1",
  "assistant.example2",
  "assistant.example3",
  "assistant.example4",
] as const;

type Turn =
  | { id: string; who: "me"; text: string }
  | { id: string; who: "bot"; reply: AssistantReply }
  | { id: string; who: "bot"; failed: true };

/**
 * AI-01. The conversation lives only on this screen: nothing typed here is
 * stored, so personal notes never end up in a shared log.
 */
const AssistantPage = () => {
  const { t } = useI18n();
  const inputId = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns.length) {
      end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    }
  }, [turns.length]);

  const addReply: AddReply = (reply) =>
    setTurns((current) => [
      ...current,
      { id: crypto.randomUUID(), who: "bot", reply },
    ]);

  const ask = async (message: string) => {
    const trimmed = message.trim().slice(0, MESSAGE_MAX);
    if (!trimmed || pending) {
      return;
    }
    setText("");
    setPending(true);
    setTurns((current) => [
      ...current,
      { id: crypto.randomUUID(), who: "me", text: trimmed },
    ]);
    try {
      const result = await askAssistant({ data: { message: trimmed } });
      if (result.ok) {
        addReply(result.data);
      } else {
        throw new Error(result.code);
      }
    } catch {
      setTurns((current) => [
        ...current,
        { id: crypto.randomUUID(), who: "bot", failed: true },
      ]);
    } finally {
      setPending(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    ask(text);
  };

  return (
    <div className="assistant-page">
      <header className="section-header">
        <h1>{t("assistant.title")}</h1>
        <SimulatedBadge />
      </header>
      <p className="secondary small">{t("assistant.body")}</p>
      <section
        aria-label={t("assistant.conversation")}
        aria-live="polite"
        className="conversation"
      >
        {turns.length ? null : (
          <div className="card empty enter">
            <span className="tile">
              <Sparkles aria-hidden size={28} />
            </span>
            <h2>{t("assistant.hello")}</h2>
            <p className="secondary">{t("assistant.try")}</p>
            <div className="chips">
              {EXAMPLES.map((key) => (
                <button
                  className="chip press"
                  key={key}
                  onClick={() => ask(t(key))}
                  type="button"
                >
                  {t(key)}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn) => {
          if (turn.who === "me") {
            return (
              <p className="bubble me enter" key={turn.id}>
                {turn.text}
              </p>
            );
          }
          return (
            <div className="bot-turn enter" key={turn.id}>
              {"failed" in turn ? (
                <p className="note error" role="alert">
                  {t("assistant.failed")}
                </p>
              ) : (
                <ReplyView addReply={addReply} reply={turn.reply} />
              )}
            </div>
          );
        })}
        {pending ? (
          <p className="bubble bot thinking" role="status">
            {t("assistant.thinking")}
          </p>
        ) : null}
        <div ref={end} />
      </section>
      <form className="composer" onSubmit={submit}>
        <label className="visually-hidden" htmlFor={inputId}>
          {t("assistant.inputLabel")}
        </label>
        <input
          autoComplete="off"
          enterKeyHint="send"
          id={inputId}
          maxLength={MESSAGE_MAX}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("assistant.placeholder")}
          value={text}
        />
        <button
          aria-label={t("assistant.send")}
          className="send press"
          disabled={pending || !text.trim()}
          type="submit"
        >
          <SendHorizontal aria-hidden size={20} />
        </button>
      </form>
    </div>
  );
};

/** AI-01 to AI-05, simulated */
export const Route = createFileRoute("/_app/assistant")({
  component: AssistantPage,
});
