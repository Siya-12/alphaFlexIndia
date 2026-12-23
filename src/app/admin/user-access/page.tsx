import { getAdminUser } from "@/lib/auth/admin";
import UserAccessManager from "./UserAccessManager";

export const metadata = {
  title: "User Access | Admin",
};

export default async function AdminUserAccessPage() {
  const admin = await getAdminUser();

  if (!admin) {
    return null;
  }

  return <UserAccessManager />;
}
