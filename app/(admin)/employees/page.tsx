import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listEmployees } from "@/lib/business/employees";
import { EmployeesClient } from "@/components/EmployeesClient";

export default async function EmployeesPage() {
  const session = await getServerSession(authOptions);
  const employees = await listEmployees();
  return <EmployeesClient initialEmployees={employees} currentEmployeeNo={session?.user.employeeNo ?? ""} />;
}
