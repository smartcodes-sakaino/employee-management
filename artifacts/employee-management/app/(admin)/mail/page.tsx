import { getCurrentMonth } from "@/lib/business/acceptance";
import { getMailQueue } from "@/lib/business/mailQueue";
import { MailClient } from "@/components/MailClient";

export default async function MailPage() {
  const month = await getCurrentMonth();
  return <MailClient month={month} initialQueue={await getMailQueue(month)} />;
}
