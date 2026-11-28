import { useState } from "react";
import type { FormEvent } from "react";
import { useAuth } from "react-oidc-context";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function ChatPanel() {
  const auth = useAuth();
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || loading) return;

    setLoading(true);
    setError(null);
    setQuestion("");
    setMessages((current) => [...current, { role: "user", content: text }]);

    try {
      const response = await fetch("http://localhost:5001/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.user?.access_token || ""}`,
          "x-id-token": auth.user?.id_token || "",
        },
        body: JSON.stringify({
          question: text,
          history: messages,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to answer");

      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.answer },
      ]);
      setSources((data.sources || []).map((source: any) => source.fileName));
    } catch (requestError: any) {
      setError(requestError?.message || "Unable to answer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card chat-card">
      <div className="card-header">
        <h2>Ask your documents</h2>
        <span className="status-pill">RAG</span>
      </div>
      <div className="chat-messages">
        {messages.length === 0 && (
          <p className="card-text">
            Ask about Aadhaar numbers, invoices, policies, notes, or other information in your uploaded documents.
          </p>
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
        <p className="chat-sources">Sources: {sources.join(", ")}</p>
      )}
      {error && <p className="dashboard-error">{error}</p>}
      <form className="chat-form" onSubmit={submit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="What is my Aadhaar number?"
          aria-label="Question"
        />
        <button className="btn" type="submit" disabled={loading}>
          Ask
        </button>
      </form>
    </div>
  );
}
