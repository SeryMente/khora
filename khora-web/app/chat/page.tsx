import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// The original Open WebUI deployment owns authentication and session storage.
// Do not forward any Khora credentials, request parameters or chat bodies.
export default function ChatPage() {
  redirect("https://groq-chat-mvp.onrender.com/");
}
