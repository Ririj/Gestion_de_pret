import { ConversationEquipe } from "@/components/conversation-equipe";

export const metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <ConversationEquipe id={(await params).id} retour={["/agent/messages", "Mes conversations"]} />;
}
