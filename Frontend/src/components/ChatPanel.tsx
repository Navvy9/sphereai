import { useCallback, useEffect, useState } from "react";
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
  updatedAt?: string;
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
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);

  const suggestions = [
    "Summarize my documents",
    "Find a date or deadline",
    "What details should I know?",
  ];

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${auth.user?.access_token || ""}`,
      "x-id-token": auth.user?.id_token || "",
    }),
    [auth.user?.access_token, auth.user?.id_token]
  );

  const openConversation = useCallback(async (id: string) => {
    try {
      const conversationResponse = await fetch(
        `${API_BASE_URL}/api/chat/conversations/${id}`,
        { headers: authHeaders() }
      );
      if (!conversationResponse.ok) return;
      const conversation =
        (await conversationResponse.json()) as StoredConversation;

      setConversationId(id);
      setSources([]);
      setError(null);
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
      setError("Unable to open this conversation.");
    }
  }, [authHeaders]);

  const loadConversationHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const listResponse = await fetch(`${API_BASE_URL}/api/chat/conversations`, {
        headers: authHeaders(),
      });
      if (!listResponse.ok) return [];
      const conversationList =
        (await listResponse.json()) as ConversationSummary[];
      setConversations(conversationList);
      return conversationList;
    } catch {
      // The chat can still create a new conversation if loading fails.
      return [];
    } finally {
      setLoadingHistory(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    if (!auth.user?.access_token) return;
    let cancelled = false;

    const load = async () => {
      setLoadingHistory(true);
      try {
        const listResponse = await fetch(`${API_BASE_URL}/api/chat/conversations`, {
          headers: authHeaders(),
        });
        if (!listResponse.ok) return;
        const conversationList =
          (await listResponse.json()) as ConversationSummary[];
        if (!cancelled) setConversations(conversationList);
      } catch {
        // History is optional; the active chat can still create a new conversation.
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [auth.user?.access_token, authHeaders]);

  const startNewChat = () => {
    setConversationId(undefined);
    setMessages([]);
    setSources([]);
    setError(null);
    setQuestion("");
  };

  const deleteConversation = async (id: string) => {
    if (!window.confirm("Delete this chat conversation?")) return;

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/chat/conversations/${id}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      if (!response.ok) {
        throw new Error("Unable to delete conversation");
      }

      setConversations((current) =>
        current.filter((conversation) => conversation.id !== id)
      );

      if (conversationId === id) {
        startNewChat();
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to delete conversation"
      );
    }
  };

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
      await loadConversationHistory();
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
      <aside className="workspace-chat-history">
        <button className="workspace-new-chat" type="button" onClick={startNewChat}>
          <span className="workspace-new-chat-icon" aria-hidden="true">+</span>
          <span>New chat</span>
        </button>

        <div className="workspace-history-search">
          <span aria-hidden="true">⌕</span>
          <input
            value={historySearch}
            onChange={(event) => setHistorySearch(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
          />
        </div>

        <div className="workspace-history-heading">
          <span>Recent</span>
          <span>{conversations.length}</span>
        </div>

        <div className="workspace-history-list">
          {loadingHistory && <p className="workspace-history-empty">Loading conversations...</p>}
          {!loadingHistory &&
            conversations
              .filter((conversation) =>
                (conversation.title || "Untitled chat")
                  .toLowerCase()
                  .includes(historySearch.toLowerCase())
              )
              .map((conversation) => (
                <div
                  key={conversation.id}
                  className={`workspace-history-item ${
                    conversationId === conversation.id ? "active" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="workspace-history-open"
                    onClick={() => void openConversation(conversation.id)}
                  >
                    <span className="workspace-history-dot" aria-hidden="true" />
                    <span className="workspace-history-copy">
                      <strong>{conversation.title || "Untitled chat"}</strong>
                      <small>
                        {conversation.updatedAt
                          ? new Date(conversation.updatedAt).toLocaleDateString(undefined, {
                              month: "short",
                              day: "numeric",
                            })
                          : "Saved chat"}
                      </small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="workspace-history-delete"
                    aria-label={`Delete ${conversation.title || "chat"}`}
                    title="Delete chat"
                    onClick={() => void deleteConversation(conversation.id)}
                  >
                    ×
                  </button>
                </div>
              ))}
          {!loadingHistory &&
            conversations.length === 0 &&
            <p className="workspace-history-empty">No saved chats yet</p>}
        </div>
      </aside>

      <section className="workspace-chat-main">
        <div className="workspace-chat-heading">
          <div>
            <span className="workspace-section-kicker">DOCUMENT ASSISTANT</span>
            <h2>{conversationId ? "Ask your documents" : "New document chat"}</h2>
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
      </section>
    </div>
  );
}
