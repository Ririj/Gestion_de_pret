import { MesNotifications } from "@/components/notifications";
import { exiger } from "@/modules/auth/session";

export const metadata = { title: "Mes notifications" };
export default async function Page() { return <MesNotifications userId={(await exiger("espace.admin")).user.id} />; }
