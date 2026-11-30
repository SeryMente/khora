export const dynamic = "force-dynamic";

export default function ChatPage() {
  return (
    <main
      aria-label="Chat"
      className="w-full overflow-hidden"
      style={{
        height: "calc(100dvh - 6rem - env(safe-area-inset-bottom))",
        background: "var(--khora-absolute)",
      }}
    >
      <h1 className="sr-only">Chat</h1>
      <iframe
        src="/chat/frame"
        title="Chat Khora"
        className="block h-full w-full border-0"
        allow="clipboard-read; clipboard-write"
        referrerPolicy="same-origin"
      />
    </main>
  );
}
