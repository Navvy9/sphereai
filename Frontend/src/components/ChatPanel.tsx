import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "react-oidc-context";
import { API_BASE_URL } from "../config";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type ChatResponse = {
  answer: string;
  sources: Array<{ documentId: string; fileName: string }>;
  message?: string;
  conversationId?: string;
};

type ConversationSummary = {
  id: string;
  title: string | null;
};

type StoredConversation = {
  messages: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
};

export default function ChatPanel() {
  const auth = useAuth();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string>();

  const suggestions = [
    "Summarize my documents",
    "Find a date or deadline",
    "What details should I know?",
  ];

  useEffect(() => {
    if (!auth.user?.access_token) return;

    const loadLatestConversation = async () => {
      try {
        const listResponse = await fetch(`${API_BASE_URL}/api/chat/conversations`, {
          headers: {
            Authorization: `Bearer ${auth.user?.access_token || ""}`,
            "x-id-token": auth.user?.id_token || "",
          },
        });
        if (!listResponse.ok) return;
        const conversations = (await listResponse.json()) as ConversationSummary[];
        if (!conversations.length) return;

        const latest = conversations[0];
        const conversationResponse = await fetch(
          `${API_BASE_URL}/api/chat/conversations/${latest.id}`,
          {
            headers: {
              Authorization: `Bearer ${auth.user?.access_token || ""}`,
              "x-id-token": auth.user?.id_token || "",
            },
          }
        );
        if (!conversationResponse.ok) return;
        const conversation =
          (await conversationResponse.json()) as StoredConversation;

        setConversationId(latest.id);
        setMessages(
          conversation.messages
            .filter(
              (message) =>
                message.role === "user" || message.role === "assistant"
            )
            .map((message) => ({
              role: message.role,
              content: message.content,
            }))
        );
      } catch {
        // The chat can still create a new conversation if loading fails.
      }
    };

    void loadLatestConversation();
  }, [auth.user?.access_token, auth.user?.id_token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || loading) return;

    setLoading(true);
    setError(null);
    setQuestion("");
    setMessages((current) => [...current, { role: "user", content: text }]);

    try {
      const response = await fetch(`${API_BASE_URL}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.user?.access_token || ""}`,
          "x-id-token": auth.user?.id_token || "",
        },
        body: JSON.stringify({
          question: text,
          history: messages,
          conversationId,
        }),
      });
      const data = (await response.json()) as ChatResponse;
      if (!response.ok) throw new Error(data.message || "Unable to answer");
      if (data.conversationId) {
        setConversationId(data.conversationId);
      }

      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.answer },
      ]);
      setSources((data.sources || []).map((source) => source.fileName));
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Unable to answer"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card chat-card workspace-chat-card">
      <div className="workspace-chat-heading">
        <div>
          <span className="workspace-section-kicker">DOCUMENT ASSISTANT</span>
          <h2>Ask your documents</h2>
        </div>
        <span className="workspace-ai-indicator">
          <span className="workspace-status-dot" /> Ready
        </span>
      </div>
      <div className="chat-messages workspace-chat-messages">
        {messages.length === 0 && (
          <div className="workspace-chat-empty">
            <span className="workspace-chat-symbol" aria-hidden="true">✳</span>
            <h3>What would you like to know?</h3>
            <p>Ask a question and I’ll look across your processed documents for an answer.</p>
            <div className="workspace-suggestions">
              {suggestions.map((suggestion) => (
                <button
                  type="button"
                  key={suggestion}
                  onClick={() => setQuestion(suggestion)}
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`chat-message ${message.role}`}>
            <strong>{message.role === "user" ? "You" : "SphereAI"}</strong>
            <p>{message.content}</p>
          </div>
        ))}
        {loading && <p className="chat-loading">Searching documents...</p>}
      </div>
      {sources.length > 0 && (
        <p className="chat-sources"><strong>Sources</strong> {sources.join(", ")}</p>
      )}
      {error && <p className="dashboard-error">{error}</p>}
      <form className="chat-form" onSubmit={submit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="What is my Aadhaar number?"
          aria-label="Question"
        />
        <button className="workspace-send-button" type="submit" disabled={loading || !question.trim()}>
          {loading ? "Thinking…" : "Ask"} <span aria-hidden="true">↗</span>
        </button>
      </form>
      <p className="workspace-chat-footnote">Answers are based on your documents. Check the cited sources for important details.</p>
    </div>
  );
}
