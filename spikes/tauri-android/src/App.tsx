import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

interface Fact {
  id: string;
  kind: string;
  body: string;
}

function App() {
  const [body, setBody] = useState("");
  const [facts, setFacts] = useState<Fact[]>([]);

  async function refreshFacts() {
    const items = await invoke<Fact[]>("list_facts");
    setFacts(items);
  }

  useEffect(() => {
    refreshFacts();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return;
    await invoke<string>("add_fact", { body: trimmed });
    setBody("");
    await refreshFacts();
  }

  return (
    <main>
      <form onSubmit={handleAdd}>
        <input
          type="text"
          dir="auto"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a fact..."
        />
        <button type="submit">Add</button>
      </form>
      <ul>
        {facts.map((fact) => (
          <li key={fact.id}>
            <code>{fact.id}</code>: {fact.body}
          </li>
        ))}
      </ul>
    </main>
  );
}

export default App;
