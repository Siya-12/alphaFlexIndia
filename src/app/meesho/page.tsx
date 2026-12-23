import MeeshoClient from "./MeeshoClient";
import {
  NOT_ELIGIBLE_MESSAGE,
  isCurrentUserEligibleForBrand,
} from "@/lib/auth/brand-access";

export const dynamic = "force-dynamic";

export default async function MeeshoPage() {
  const eligible = await isCurrentUserEligibleForBrand("MEESHO");

  if (!eligible) {
    return (
      <main className="min-h-[60vh] bg-white flex items-center justify-center px-6 py-16">
        <p className="text-base font-medium text-[#0E1B4D]">
          {NOT_ELIGIBLE_MESSAGE}
        </p>
      </main>
    );
  }

  return <MeeshoClient />;
}
