import { MesNotifications } from "@/components/notifications";
import { clientCourant } from "@/modules/auth/client";

export const metadata = { title: "Notifications" };
export default async function Page() { return <MesNotifications userId={(await clientCourant()).user.id} />; }
