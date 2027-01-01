import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  ChevronRight,
  Heart,
  Package,
  Plus,
  Search,
  SendHorizontal,
} from "lucide-react";
import type { FormEvent } from "react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { ActionCard } from "@/components/assistant/action-card";
import { AiLabel } from "@/components/assistant/ai-label";
import type { RapiMood } from "@/components/assistant/rapi";
import { Rapi } from "@/components/assistant/rapi";
import { SimulatedBadge } from "@/components/assistant/simulated-badge";
import { ItemList } from "@/components/items/item-list";
import { Thumb } from "@/components/items/thumb";
import { buttonClass, IconButton } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/translate";
import type { ChatReply, ChatTurn } from "@/lib/assistant";
import { CHAT_TURNS_MAX, QUESTION_MAX } from "@/lib/assistant";
import { takeQuestion } from "@/lib/pending-question";
import { can } from "@/lib/roles";
import { unwrap } from "@/lib/unwrap";
import { useAsk } from "@/lib/use-ask";
import { askAssistant } from "@/server/assistant/functions";
import { fetchItems } from "@/server/items/functions";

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

const MET_KEY = "rapihin.metRapi";
const UNPLACED_SHOWN = 3;

const metListeners = new Set<() => void>();
const subscribeMet = (listener: () => void) => {
  metListeners.add(listener);
  return () => metListeners.delete(listener);
};
let metNow = false;
const hasMet = () => {
  try {
    return metNow || localStorage.getItem(MET_KEY) === "1";
  } catch {
    return metNow;
  }
};
const meet = () => {
  metNow = true;
  try {
    localStorage.setItem(MET_KEY, "1");
  } catch {
    // Rapi then introduces itself again next time.
  }
  for (const listener of metListeners) {
    listener();
  }
};

/** The first visit on a device: who Rapi is, and that nothing changes alone. */
const Meeting = () => {
  const { t } = useI18n();
  const { assistant } = useRouteContext({ from: "__root__" });
  return (
    <section className="meet enter">
      <p className="say">{t("rapi.say")}</p>
      <Rapi mood="hi" size={172} />
      <h1>{t("rapi.meetTitle")}</h1>
      <p className="secondary">{t("rapi.meetBody")}</p>
      {assistant === "sample" ? <SimulatedBadge /> : null}
      <button className={buttonClass()} onClick={meet} type="button">
        {t("rapi.meet")}
      </button>
    </section>
  );
};

/** What needs attention first: items that still have no place. */
const Unplaced = () => {
  const { t } = useI18n();
  const unplaced = Route.useLoaderData();
  if (!unplaced.total) {
    return null;
  }
  return (
    <section className="stack">
      <p className="chat-text bubble">
        {t("rapi.unplaced", { count: unplaced.total })}
      </p>
      <ul className="card list">
        {unplaced.items.map((item) => (
          <li key={item.id}>
            <Link
              className="row press"
              params={{ itemId: item.id }}
              to="/items/$itemId"
            >
              <Thumb drawingSize={28} item={item} />
              <span className="row-text">
                <span className="row-title">{item.name}</span>
                <span className="secondary small">{t("rapi.choosePlace")}</span>
              </span>
              <ChevronRight aria-hidden size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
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
  const { assistant, workspace } = useRouteContext({ from: "__root__" });
  const met = useSyncExternalStore<boolean | null>(
    subscribeMet,
    hasMet,
    () => null
  );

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

  // A question typed in the search pill is sent once, on arrival.
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    const question = takeQuestion();
    if (question) {
      meet();
      sendRef.current(question);
    }
  }, []);

  const last = messages.at(-1);
  let mood: RapiMood = "";
  if (pending) {
    mood = "think";
  } else if (error) {
    mood = "lost";
  } else if (text) {
    mood = "listen";
  } else if (
    last?.role === "assistant" &&
    (last.reply.items.length || last.reply.action)
  ) {
    mood = "found";
  }

  if (met === null) {
    return null;
  }
  if (!(met || messages.length)) {
    return <Meeting />;
  }
  const canAdd = workspace ? can(workspace.role, "inventory.edit") : false;

  return (
    <>
      <header className="rapi-header">
        <Rapi mood={mood} size={48} />
        <div>
          <h1>Rapi</h1>
          <span className="small">
            {t(
              assistant === "sample" ? "assistant.simulated" : "assistant.badge"
            )}
          </span>
        </div>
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
          <Unplaced />
          <h2 className="secondary small">{t("rapi.or")}</h2>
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
        <span aria-hidden className="chat-rapi">
          <Rapi size={28} />
        </span>
        <label className="visually-hidden" htmlFor={inputId}>
          {t("assistant.inputLabel")}
        </label>
        <input
          autoComplete="off"
          enterKeyHint="send"
          id={inputId}
          maxLength={QUESTION_MAX}
          onChange={(event) => setText(event.target.value)}
          placeholder={t("rapi.ask")}
          type="text"
          value={text}
        />
        {text.trim() || !canAdd ? (
          <IconButton
            aria-label={t("assistant.send")}
            disabled={pending || !text.trim()}
            type="submit"
          >
            <SendHorizontal aria-hidden size={20} />
          </IconButton>
        ) : (
          <Link
            aria-label={t("item.add")}
            className="icon-button camera press"
            to="/items/new"
          >
            <Plus aria-hidden size={20} />
          </Link>
        )}
      </form>
      <p className="secondary small">{t("assistant.private")}</p>
    </>
  );
};

export const Route = createFileRoute("/_app/assistant")({
  loader: async () =>
    unwrap(
      await fetchItems({
        data: {
          limit: UNPLACED_SHOWN,
          owner: "all",
          placeId: "none",
          query: "",
        },
      })
    ),
  component: Chat,
});
