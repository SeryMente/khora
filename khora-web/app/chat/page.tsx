import NativeChat from "./NativeChat";
export const dynamic = "force-dynamic";
export default function ChatPage() {
  return <main aria-label="Chat" className="w-full overflow-hidden" style={{height:"calc(100dvh - 6rem - env(safe-area-inset-bottom))",background:"var(--khora-absolute)"}}><NativeChat/></main>;
}